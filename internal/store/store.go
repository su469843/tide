package store

import (
	"fmt"
	"os"
	"path/filepath"

	"github.com/glebarez/sqlite"
	"gorm.io/driver/mysql"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/hk0/tide/internal/config"
)

func Open(c config.DBConfig) (*gorm.DB, error) {
	gcfg := &gorm.Config{Logger: logger.Default.LogMode(logger.Warn)}
	switch c.Driver {
	case "sqlite":
		if dir := filepath.Dir(c.DSN); dir != "" && dir != "." {
			if err := os.MkdirAll(dir, 0o755); err != nil {
				return nil, err
			}
		}
		return gorm.Open(sqlite.Open(c.DSN), gcfg)
	case "mysql":
		return gorm.Open(mysql.Open(c.DSN), gcfg)
	case "postgres":
		return gorm.Open(postgres.Open(c.DSN), gcfg)
	default:
		return nil, fmt.Errorf("不支持的数据库类型: %s", c.Driver)
	}
}

func BuildDSN(driver, host, port, database, username, password, path string) string {
	switch driver {
	case "mysql":
		return fmt.Sprintf("%s:%s@tcp(%s:%s)/%s?charset=utf8mb4&parseTime=True&loc=Local",
			username, password, host, port, database)
	case "postgres":
		return fmt.Sprintf("host=%s port=%s user=%s password=%s dbname=%s sslmode=disable TimeZone=Asia/Shanghai",
			host, port, username, password, database)
	default:
		if path == "" {
			path = filepath.Join("data", "tide.db")
		}
		return path
	}
}

func Migrate(db *gorm.DB) error {
	return db.AutoMigrate(
		&User{}, &Session{}, &Category{}, &Topic{}, &Post{}, &Reaction{}, &Setting{},
		&Tag{}, &Bookmark{}, &Notification{}, &Report{}, &AuditLog{},
		&EmojiPack{}, &EmojiItem{},
	)
}

func Seed(db *gorm.DB, siteName string) error {
	var count int64
	db.Model(&Category{}).Count(&count)
	if count == 0 {
		cats := []Category{
			{Slug: "announce", Name: "公告", Description: "站点公告与重要通知", Color: "sky", Position: 1},
			{Slug: "general", Name: "综合讨论", Description: "天南海北，畅所欲言", Color: "violet", Position: 2},
			{Slug: "tech", Name: "技术", Description: "编程、产品与工程实践", Color: "emerald", Position: 3},
			{Slug: "feedback", Name: "反馈", Description: "建议、问题与改进", Color: "amber", Position: 4},
		}
		if err := db.Create(&cats).Error; err != nil {
			return err
		}
	}
	SetSetting(db, "site.name", siteName)
	SetSettingDefault(db, "site.tagline", "让每一次讨论都泛起涟漪")
	SetSettingDefault(db, "site.registration_open", "true")
	SetSettingDefault(db, "site.domain", "")
	return SeedEmoji(db)
}

func GetSetting(db *gorm.DB, key, def string) string {
	var s Setting
	if err := db.First(&s, "key = ?", key).Error; err != nil {
		return def
	}
	return s.Value
}

func SetSetting(db *gorm.DB, key, value string) {
	db.Save(&Setting{Key: key, Value: value})
}

func SetSettingDefault(db *gorm.DB, key, value string) {
	var s Setting
	if err := db.First(&s, "key = ?", key).Error; err != nil {
		db.Create(&Setting{Key: key, Value: value})
	}
}

func SeedEmoji(db *gorm.DB) error {
	packs := []EmojiPack{
		{Slug: "paopao", Name: "泡泡", Position: 1, Enabled: true},
		{Slug: "aru", Name: "阿鲁", Position: 2, Enabled: true},
	}
	bySlug := map[string]EmojiPack{}
	for _, p := range packs {
		var cur EmojiPack
		if err := db.First(&cur, "slug = ?", p.Slug).Error; err != nil {
			if err := db.Create(&p).Error; err != nil {
				return err
			}
			cur = p
		}
		bySlug[p.Slug] = cur
	}
	for i, it := range EmojiSeedItems {
		pack, found := bySlug[it.Pack]
		if !found {
			continue
		}
		var count int64
		db.Model(&EmojiItem{}).Where("code = ?", it.Code).Count(&count)
		if count > 0 {
			continue
		}
		if err := db.Create(&EmojiItem{PackID: pack.ID, Code: it.Code, Name: it.Name, Src: it.Src, Position: i, Enabled: true}).Error; err != nil {
			return err
		}
	}
	return nil
}
