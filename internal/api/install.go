package api

import (
	"errors"
	"fmt"
	"net/http"
	"path/filepath"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/config"
	"github.com/hk0/tide/internal/store"
)

type dbReq struct {
	Driver   string `json:"driver"`
	Host     string `json:"host"`
	Port     string `json:"port"`
	Database string `json:"database"`
	Username string `json:"username"`
	Password string `json:"password"`
	Path     string `json:"path"`
}

type installReq struct {
	dbReq
	Site struct {
		Name    string `json:"name"`
		Tagline string `json:"tagline"`
	} `json:"site"`
	Admin struct {
		Username string `json:"username"`
		Email    string `json:"email"`
		Password string `json:"password"`
	} `json:"admin"`
}

var (
	errAlreadyInstalled = errors.New("站点已安装")
	errInvalidInstall   = errors.New("安装参数错误")
)

func (s *Server) installed() bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.cfg.Installed && s.db != nil
}

func (s *Server) installStatus(w http.ResponseWriter, r *http.Request) {
	ok(w, map[string]any{"installed": s.installed()})
}

func normalizeDB(req *dbReq) error {
	req.Driver = strings.ToLower(trim(req.Driver))
	if req.Driver == "" {
		req.Driver = "sqlite"
	}
	switch req.Driver {
	case "sqlite":
		if req.Path == "" {
			req.Path = filepath.Join("data", "tide.db")
		}
	case "mysql":
		if req.Port == "" {
			req.Port = "3306"
		}
	case "postgres":
		if req.Port == "" {
			req.Port = "5432"
		}
	default:
		return fmt.Errorf("不支持的数据库类型: %s", req.Driver)
	}
	if req.Driver != "sqlite" {
		if trim(req.Host) == "" || trim(req.Database) == "" || trim(req.Username) == "" {
			return fmt.Errorf("请填写数据库主机、库名和用户名")
		}
	}
	return nil
}

func normalizeInstall(req *installReq) error {
	invalid := func(err error) error { return fmt.Errorf("%w: %v", errInvalidInstall, err) }
	if err := normalizeDB(&req.dbReq); err != nil {
		return invalid(err)
	}
	req.Site.Name = trim(req.Site.Name)
	if req.Site.Name == "" {
		req.Site.Name = "潮汐社区"
	}
	req.Admin.Username = trim(req.Admin.Username)
	req.Admin.Email = strings.ToLower(trim(req.Admin.Email))
	if req.Admin.Username == "" {
		req.Admin.Username = "admin"
	}
	if !usernameRe.MatchString(req.Admin.Username) {
		return invalid(errors.New("管理员用户名格式不正确"))
	}
	if !emailRe.MatchString(req.Admin.Email) {
		return invalid(errors.New("管理员邮箱格式不正确"))
	}
	if len(req.Admin.Password) < 8 {
		return invalid(errors.New("管理员密码至少 8 位"))
	}
	return nil
}

func (req *dbReq) dsn() string {
	return store.BuildDSN(req.Driver, req.Host, req.Port, req.Database, req.Username, req.Password, req.Path)
}

func (s *Server) installTest(w http.ResponseWriter, r *http.Request) {
	if s.installed() {
		fail(w, http.StatusConflict, "站点已安装")
		return
	}
	var req dbReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if err := normalizeDB(&req); err != nil {
		fail(w, http.StatusBadRequest, err.Error())
		return
	}
	db, err := store.Open(config.DBConfig{Driver: req.Driver, DSN: req.dsn()})
	if err != nil {
		fail(w, http.StatusBadRequest, "连接失败，请检查数据库地址、端口、库名和凭据")
		return
	}
	var one int
	if err := db.Raw("SELECT 1").Scan(&one).Error; err != nil {
		fail(w, http.StatusBadRequest, "数据库已连接，但查询测试失败，请检查账号权限")
		return
	}
	if sqlDB, err := db.DB(); err == nil {
		_ = sqlDB.Close()
	}
	ok(w, map[string]any{"connected": true})
}

func (s *Server) installRun(w http.ResponseWriter, r *http.Request) {
	if s.installed() {
		fail(w, http.StatusConflict, errAlreadyInstalled.Error())
		return
	}
	var req installReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if err := s.performInstall(&req); err != nil {
		switch {
		case errors.Is(err, errAlreadyInstalled):
			fail(w, http.StatusConflict, errAlreadyInstalled.Error())
		case errors.Is(err, errInvalidInstall):
			fail(w, http.StatusBadRequest, strings.TrimPrefix(err.Error(), errInvalidInstall.Error()+": "))
		default:
			fail(w, http.StatusInternalServerError, "安装失败，请检查数据库、目录权限和磁盘空间后重试")
		}
		return
	}
	ok(w, map[string]any{"installed": true, "site": s.cfg.SiteName})
}

func (s *Server) performInstall(req *installReq) error {
	s.installMu.Lock()
	defer s.installMu.Unlock()
	if s.installed() {
		return errAlreadyInstalled
	}
	if err := normalizeInstall(req); err != nil {
		return err
	}
	dsn := req.dbReq.dsn()
	db, err := store.Open(config.DBConfig{Driver: req.Driver, DSN: dsn})
	if err != nil {
		return fmt.Errorf("数据库连接失败: %w", err)
	}
	if err := store.Migrate(db); err != nil {
		return fmt.Errorf("数据表初始化失败: %w", err)
	}
	EnsureFTS(db)
	if err := store.Seed(db, req.Site.Name); err != nil {
		return fmt.Errorf("初始数据写入失败: %w", err)
	}
	store.SetSetting(db, "site.tagline", trim(req.Site.Tagline))

	var admin store.User
	var total int64
	db.Model(&store.User{}).Count(&total)
	if total == 0 {
		hash, err := bcrypt.GenerateFromPassword([]byte(req.Admin.Password), bcrypt.DefaultCost)
		if err != nil {
			return err
		}
		now := time.Now()
		var adminGroup store.UserGroup
		db.Where("slug = ?", "admin").First(&adminGroup)
		admin = store.User{
			Username:     req.Admin.Username,
			Email:        req.Admin.Email,
			PasswordHash: string(hash),
			Avatar:       cartoonAvatar(req.Admin.Username + req.Admin.Email),
			Role:         "admin",
			GroupID:      adminGroup.ID,
			Status:       "active",
			CreatedAt:    now,
			LastSeenAt:   now,
		}
		if err := db.Create(&admin).Error; err != nil {
			return fmt.Errorf("管理员创建失败: %w", err)
		}
		s.createWelcomeTopic(db, &admin)
	}

	nextCfg := *s.cfg
	nextCfg.Installed = true
	nextCfg.SiteName = req.Site.Name
	nextCfg.Tagline = trim(req.Site.Tagline)
	if nextCfg.Tagline == "" {
		nextCfg.Tagline = "让每一次讨论都泛起涟漪"
	}
	nextCfg.DB = config.DBConfig{Driver: req.Driver, DSN: dsn}
	if err := nextCfg.Save(); err != nil {
		return fmt.Errorf("配置文件写入失败: %w", err)
	}

	s.mu.Lock()
	*s.cfg = nextCfg
	s.db = db
	s.mu.Unlock()
	s.initCache()
	s.refreshEmoji()
	return nil
}

func (s *Server) createWelcomeTopic(db *gorm.DB, admin *store.User) {
	var count int64
	db.Model(&store.Topic{}).Count(&count)
	if count > 0 {
		return
	}
	var cat store.Category
	if err := db.First(&cat, "slug = ?", "announce").Error; err != nil {
		return
	}
	body := "这里是潮汐社区的第一条主题。\n\n你可以在这里发帖、回复、点赞，参与讨论。\n\n- 支持 Markdown 语法\n- 适配手机与电脑\n- 欢迎在「反馈」版块提出建议"
	now := time.Now()
	topic := store.Topic{
		CategoryID:     cat.ID,
		UserID:         admin.ID,
		Title:          "欢迎来到潮汐社区",
		RawBody:        body,
		BodyHTML:       s.renderBody(body),
		LastPostAt:     now,
		LastPostUserID: admin.ID,
		CreatedAt:      now,
		UpdatedAt:      now,
	}
	if err := db.Create(&topic).Error; err != nil {
		return
	}
	db.Model(&store.Category{}).Where("id = ?", cat.ID).UpdateColumn("topic_count", cat.TopicCount+1)
	db.Model(&store.User{}).Where("id = ?", admin.ID).UpdateColumn("topic_count", admin.TopicCount+1)
}

// AutoInstall is used for unattended (demo / container) provisioning.
func (s *Server) AutoInstall(siteName, tagline, adminUser, adminEmail, adminPass string) error {
	if s.installed() {
		return nil
	}
	req := &installReq{}
	req.Driver = "sqlite"
	req.Path = filepath.Join("data", "tide.db")
	req.Site.Name = siteName
	req.Site.Tagline = tagline
	req.Admin.Username = adminUser
	req.Admin.Email = adminEmail
	req.Admin.Password = adminPass
	if err := s.performInstall(req); errors.Is(err, errAlreadyInstalled) {
		return nil
	} else {
		return err
	}
}
