package api

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

type contextKey string

const (
	sessionCookie            = "tide_sess"
	sessionTTL               = 30 * 24 * time.Hour
	ctxUserKey    contextKey = "tide.user"
)

var (
	usernameRe = regexp.MustCompile(`^[\p{Han}A-Za-z0-9_-]{2,24}$`)
	emailRe    = regexp.MustCompile(`^[^@\s]+@[^@\s]+\.[^@\s]+$`)
	qqRe       = regexp.MustCompile(`^[1-9][0-9]{4,11}$`)
)

type userContext struct {
	s     *Server
	token string
	once  sync.Once
	user  *store.User
	sess  *store.Session
}

func (c *userContext) resolve() {
	c.once.Do(func() {
		db := c.s.DB()
		if db == nil || c.token == "" {
			return
		}
		var sess store.Session
		if err := db.First(&sess, "token = ?", c.token).Error; err != nil {
			return
		}
		if !sess.ExpiresAt.After(time.Now()) {
			return
		}
		var u store.User
		if err := db.Joins("Group").First(&u, sess.UserID).Error; err != nil {
			return
		}
		if u.Status != "active" || sess.AuthVersion != u.AuthVersion {
			return
		}
		u.Hydrate()
		c.user = &u
		c.sess = &sess
	})
}

func (c *userContext) currentUser() *store.User {
	c.resolve()
	return c.user
}

func (c *userContext) currentSession() *store.Session {
	c.resolve()
	return c.sess
}

func currentUser(r *http.Request) *store.User {
	switch v := r.Context().Value(ctxUserKey).(type) {
	case *store.User:
		return v
	case *userContext:
		return v.currentUser()
	default:
		return nil
	}
}

func currentSession(r *http.Request) *store.Session {
	if c, ok := r.Context().Value(ctxUserKey).(*userContext); ok {
		return c.currentSession()
	}
	return nil
}

func randomToken() string {
	b := make([]byte, 32)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func (s *Server) loadUser(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if s.DB() == nil {
			next.ServeHTTP(w, r)
			return
		}
		if c, err := r.Cookie(sessionCookie); err == nil && c.Value != "" {
			uc := &userContext{s: s, token: c.Value}
			r = r.WithContext(context.WithValue(r.Context(), ctxUserKey, uc))
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) requireUser(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if currentUser(r) == nil {
			fail(w, http.StatusUnauthorized, "请先登录")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) requireAdminAccess(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		u := currentUser(r)
		if u == nil {
			fail(w, http.StatusUnauthorized, "请先登录")
			return
		}
		if !u.HasPermission(store.PermAdminAccess) {
			fail(w, http.StatusForbidden, "需要管理权限")
			return
		}
		w.Header().Set("Cache-Control", "private, no-store")
		next.ServeHTTP(w, r)
	})
}

func (s *Server) requirePermission(perm string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			u := currentUser(r)
			if u == nil {
				fail(w, http.StatusUnauthorized, "请先登录")
				return
			}
			if !u.HasPermission(perm) {
				fail(w, http.StatusForbidden, "缺少所需权限")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func (s *Server) createSession(w http.ResponseWriter, r *http.Request, userID uint, authVersion uint) (*store.Session, error) {
	ua := r.UserAgent()
	if len(ua) > 255 {
		ua = ua[:255]
	}
	sess := store.Session{
		Token:       randomToken(),
		UserID:      userID,
		AuthVersion: authVersion,
		ExpiresAt:   time.Now().Add(sessionTTL),
		IP:          r.RemoteAddr,
		UserAgent:   ua,
	}
	if err := s.DB().Create(&sess).Error; err != nil {
		return nil, err
	}
	secure := r.TLS != nil || r.Header.Get("X-Forwarded-Proto") == "https"
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookie,
		Value:    sess.Token,
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		Secure:   secure,
		MaxAge:   int(sessionTTL.Seconds()),
	})
	return &sess, nil
}

type registerReq struct {
	Username     string `json:"username"`
	Nickname     string `json:"nickname"`
	Email        string `json:"email"`
	Password     string `json:"password"`
	QQ           string `json:"qq"`
	CaptchaToken string `json:"captchaToken"`
}

func (s *Server) register(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	if db == nil {
		fail(w, http.StatusServiceUnavailable, "站点尚未安装")
		return
	}
	if store.GetSetting(db, "site.registration_open", "true") == "false" {
		fail(w, http.StatusForbidden, "当前已关闭注册")
		return
	}
	var req registerReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if !s.requireCaptchaToken(w, r, "register", req.CaptchaToken) {
		return
	}
	req.Username = trim(req.Username)
	req.Email = strings.ToLower(trim(req.Email))
	if blocked := s.blockedEmailDomain(req.Email); blocked != "" {
		fail(w, http.StatusForbidden, "该邮箱域名已被管理员限制注册")
		return
	}
	if !usernameRe.MatchString(req.Username) {
		fail(w, http.StatusBadRequest, "用户名需为 2-24 位中英文、数字、下划线或短横线")
		return
	}
	req.Nickname = trim(req.Nickname)
	if len([]rune(req.Nickname)) > 32 {
		fail(w, http.StatusBadRequest, "昵称不能超过 32 字")
		return
	}
	if !emailRe.MatchString(req.Email) {
		fail(w, http.StatusBadRequest, "邮箱格式不正确")
		return
	}
	req.Email = strings.ToLower(req.Email)
	if len(req.Password) < 8 {
		fail(w, http.StatusBadRequest, "密码至少 8 位")
		return
	}
	req.QQ = strings.TrimSpace(req.QQ)
	if req.QQ != "" && !qqRe.MatchString(req.QQ) {
		fail(w, http.StatusBadRequest, "QQ 号格式不正确")
		return
	}
	var exists int64
	db.Model(&store.User{}).Where("username = ?", req.Username).Count(&exists)
	if exists > 0 {
		fail(w, http.StatusConflict, "用户名已被占用")
		return
	}
	db.Model(&store.User{}).Where("email = ?", req.Email).Count(&exists)
	if exists > 0 {
		fail(w, http.StatusConflict, "邮箱已被注册")
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		fail(w, http.StatusInternalServerError, "注册失败")
		return
	}
	role := "member"
	var total int64
	db.Model(&store.User{}).Count(&total)
	var group store.UserGroup
	if total == 0 {
		role = "admin"
		db.Where("slug = ?", "admin").First(&group)
	} else {
		if db.Where("is_default = ?", true).Order("position asc").First(&group).Error != nil {
			db.Where("slug = ?", "member").First(&group)
		}
	}
	now := time.Now()
	mode := store.GetSetting(db, "site.avatar_mode", "cartoon")
	custom := store.GetSetting(db, "site.avatar_custom", "")
	avatar := resolveAvatar(mode, req.Email, req.QQ, custom, req.Email+req.Username)
	user := store.User{
		Username:      req.Username,
		Nickname:      req.Nickname,
		Email:         req.Email,
		QQ:            req.QQ,
		PasswordHash:  string(hash),
		Role:          role,
		GroupID:       group.ID,
		Avatar:        avatar,
		Bio:           "",
		Status:        "active",
		EmailVerified: true,
		AuthVersion:   1,
		CreatedAt:     now,
		LastSeenAt:    now,
	}
	verifyRequired := readEmailAuthSettings(db).RegistrationVerification
	var verifyToken string
	if err := db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&user).Error; err != nil {
			return err
		}
		if user.Nickname == "" {
			user.Nickname = "用户" + strconv.Itoa(int(user.ID))
			if err := tx.Model(&user).Update("nickname", user.Nickname).Error; err != nil {
				return err
			}
		}
		if verifyRequired {
			if err := tx.Model(&user).Update("email_verified", false).Error; err != nil {
				return err
			}
			user.EmailVerified = false
			var err error
			verifyToken, err = issueEmailToken(tx, user.ID, emailTokenVerification, now)
			return err
		}
		return nil
	}); err != nil {
		fail(w, http.StatusInternalServerError, "注册失败")
		return
	}
	s.emitPlugin(r.Context(), plugin.HookUserRegistered, plugin.UserRegisteredPayload{
		UserID: user.ID, Username: user.Username, Nickname: user.Nickname,
	}, nil)
	if verifyRequired {
		s.sendVerificationMail(r, user, verifyToken)
		ok(w, map[string]any{"verificationRequired": true})
		return
	}
	if _, err := s.createSession(w, r, user.ID, user.AuthVersion); err != nil {
		fail(w, http.StatusInternalServerError, "登录状态创建失败")
		return
	}
	if group.ID != 0 {
		user.Group = &group
	}
	user.Hydrate()
	s.sendWelcomeMail(r, user)
	ok(w, user)
}

type loginReq struct {
	Identity     string `json:"identity"`
	Password     string `json:"password"`
	CaptchaToken string `json:"captchaToken"`
}

func (s *Server) login(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	if db == nil {
		fail(w, http.StatusServiceUnavailable, "站点尚未安装")
		return
	}
	var req loginReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if !s.requireCaptchaToken(w, r, "login", req.CaptchaToken) {
		return
	}
	identity := trim(req.Identity)
	var user store.User
	err := db.Preload("Group").First(&user, "username = ? OR email = ?", identity, strings.ToLower(identity)).Error
	if err != nil {
		fail(w, http.StatusUnauthorized, "账号或密码错误")
		return
	}
	if user.Status != "active" {
		fail(w, http.StatusForbidden, "该账号已被禁用")
		return
	}
	if readEmailAuthSettings(db).RegistrationVerification && !user.EmailVerified {
		fail(w, http.StatusForbidden, "请先验证邮箱后再登录")
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)) != nil {
		if !verifyLegacyMD5(user.PasswordHash, req.Password) {
			fail(w, http.StatusUnauthorized, "账号或密码错误")
			return
		}
		if hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost); err == nil {
			db.Model(&user).Update("password_hash", string(hash))
		}
	}
	db.Model(&user).Update("last_seen_at", time.Now())
	tf, err := s.loadTwoFactor(user.ID)
	if err != nil {
		fail(w, http.StatusInternalServerError, "登录失败")
		return
	}
	if tf != nil && tf.Enabled {
		challenge, err := s.issueTwoFactorChallenge(&user)
		if err != nil {
			fail(w, http.StatusInternalServerError, "登录失败")
			return
		}
		ok(w, map[string]any{
			"twoFactorRequired": true,
			"challenge":         challenge,
			"expiresIn":         int(twoFactorChallengeTTL.Seconds()),
		})
		return
	}
	s.finishLogin(w, r, &user)
}

// finishLogin 在身份校验（含两步验证）通过后创建会话并返回登录结果。
func (s *Server) finishLogin(w http.ResponseWriter, r *http.Request, user *store.User) {
	db := s.DB()
	sess, err := s.createSession(w, r, user.ID, user.AuthVersion)
	if err != nil {
		fail(w, http.StatusInternalServerError, "登录失败")
		return
	}
	user.Hydrate()
	out := loginResult{User: *user}
	if cfg := readInteractionSettings(db); cfg.Enabled && cfg.Mode == "auto" {
		if res, err := s.settleSessionCheckin(sess, user.ID, cfg); err == nil && res != nil {
			out.AutoCheckin = res
			if balance, ok := res["balance"].(int); ok {
				out.Points = balance
			}
		}
	}
	ok(w, out)
}

type loginResult struct {
	store.User
	AutoCheckin map[string]any `json:"autoCheckin,omitempty"`
}

func (s *Server) logout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie(sessionCookie); err == nil {
		if db := s.DB(); db != nil {
			db.Delete(&store.Session{}, "token = ?", c.Value)
		}
	}
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookie,
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   -1,
	})
	ok(w, map[string]any{"loggedOut": true})
}

func (s *Server) me(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	if u == nil {
		ok(w, nil)
		return
	}
	out := loginResult{User: *u}
	if sess := currentSession(r); sess != nil {
		cfg := readInteractionSettings(s.DB())
		if res, err := s.settleSessionCheckin(sess, u.ID, cfg); err == nil && res != nil {
			out.AutoCheckin = res
			if balance, ok := res["balance"].(int); ok {
				out.Points = balance
			}
		}
	}
	ok(w, out)
}

type profileReq struct {
	Nickname    string `json:"nickname"`
	Bio         string `json:"bio"`
	Avatar      string `json:"avatar"`
	EmailNotify *bool  `json:"emailNotify"`
}

func (s *Server) updateProfile(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	var req profileReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	req.Nickname = trim(req.Nickname)
	if len([]rune(req.Nickname)) > 32 {
		fail(w, http.StatusBadRequest, "昵称不能超过 32 字")
		return
	}
	req.Bio = trim(req.Bio)
	if len([]rune(req.Bio)) > 200 {
		fail(w, http.StatusBadRequest, "签名不能超过 200 字")
		return
	}
	avatar := trim(req.Avatar)
	if avatar != "" && !validAvatarURL(avatar) {
		fail(w, http.StatusBadRequest, "头像地址需为 http(s) 链接或站内上传文件")
		return
	}
	updates := map[string]any{"nickname": req.Nickname, "bio": req.Bio, "avatar": avatar}
	if req.EmailNotify != nil {
		if *req.EmailNotify && !u.EmailVerified {
			fail(w, http.StatusBadRequest, "请先验证邮箱再开启邮件提醒")
			return
		}
		updates["email_notify"] = *req.EmailNotify
		u.EmailNotify = *req.EmailNotify
	}
	s.DB().Model(u).Updates(updates)
	u.Nickname = req.Nickname
	u.Bio = req.Bio
	u.Avatar = avatar
	ok(w, u)
}

type emailNotifyReq struct {
	Enabled bool `json:"enabled"`
}

// updateEmailNotify 单独保存邮件提醒开关，避免和昵称、签名等资料一起全量提交。
func (s *Server) updateEmailNotify(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	var req emailNotifyReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if req.Enabled && !u.EmailVerified {
		fail(w, http.StatusBadRequest, "请先验证邮箱再开启邮件提醒")
		return
	}
	if err := s.DB().Model(u).Update("email_notify", req.Enabled).Error; err != nil {
		fail(w, http.StatusInternalServerError, "保存失败，请稍后再试")
		return
	}
	u.EmailNotify = req.Enabled
	ok(w, map[string]any{"emailNotify": req.Enabled})
}

type passwordReq struct {
	OldPassword string `json:"oldPassword"`
	NewPassword string `json:"newPassword"`
}

func (s *Server) changePassword(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	var req passwordReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(u.PasswordHash), []byte(req.OldPassword)) != nil {
		fail(w, http.StatusBadRequest, "原密码不正确")
		return
	}
	if len(req.NewPassword) < 8 {
		fail(w, http.StatusBadRequest, "新密码至少 8 位")
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(req.NewPassword), bcrypt.DefaultCost)
	if err != nil {
		fail(w, http.StatusInternalServerError, "修改失败")
		return
	}
	// 提升认证版本使旧会话立即失效，同时保留当前设备登录。
	newVersion := u.AuthVersion + 1
	db := s.DB()
	if err := db.Model(u).Updates(map[string]any{"password_hash": string(hash), "auth_version": newVersion}).Error; err != nil {
		fail(w, http.StatusInternalServerError, "修改失败")
		return
	}
	if sess := currentSession(r); sess != nil {
		db.Model(&store.Session{}).Where("token = ?", sess.Token).Update("auth_version", newVersion)
		db.Where("user_id = ? AND token <> ?", u.ID, sess.Token).Delete(&store.Session{})
	} else {
		db.Where("user_id = ?", u.ID).Delete(&store.Session{})
	}
	ok(w, map[string]any{"changed": true})
}

func topicIDParam(r *http.Request) (uint, bool) {
	id, err := strconvUint(chi.URLParam(r, "id"))
	return id, err
}
