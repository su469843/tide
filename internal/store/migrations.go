package store

import (
	"fmt"
	"time"

	"gorm.io/gorm"
)

// SchemaMigration 记录已经执行过的迁移，避免升级时重复跑同一段数据迁移。
// 表名固定为 schema_migrations，版本号按字典序递增（0001、0002…）。
type SchemaMigration struct {
	Version   string    `gorm:"primaryKey;size:32" json:"version"`
	Name      string    `gorm:"size:160;not null" json:"name"`
	AppliedAt time.Time `json:"appliedAt"`
}

func (SchemaMigration) TableName() string { return "schema_migrations" }

// migration 是一次不可回退的数据/结构迁移。
// 新改动只追加，不修改已发布条目；需要回滚时用备份恢复，而不是反向迁移。
type migration struct {
	version string
	name    string
	up      func(*gorm.DB) error
}

// migrations 按版本号顺序执行。AutoMigrate 负责第一手的建表与加列，
// 这里只放 AutoMigrate 表达不了的收尾：回填、修正、拆分或删除旧列。
func migrations() []migration {
	return []migration{
		{
			version: "0001",
			name:    "topic_pin_scope_backfill",
			up: func(db *gorm.DB) error {
				if err := db.Table("topics").
					Where("pinned = ? AND (pin_scope IS NULL OR pin_scope = ? OR pin_scope = ?)", true, "", PinNone).
					Update("pin_scope", PinGlobal).Error; err != nil {
					return err
				}
				return db.Table("topics").
					Where("pin_scope IS NULL OR pin_scope = ?", "").
					Update("pin_scope", PinNone).Error
			},
		},
	}
}

// runMigrations 执行尚未应用的迁移，并把版本号写入 schema_migrations。
// 每个版本在独立事务里「先迁移、再登记」，失败不会留下半应用的记录。
func runMigrations(db *gorm.DB, list []migration) error {
	if err := db.AutoMigrate(&SchemaMigration{}); err != nil {
		return err
	}
	seen := make(map[string]bool, len(list))
	rows := make([]SchemaMigration, 0, len(list))
	if err := db.Find(&rows).Error; err != nil {
		return err
	}
	applied := make(map[string]bool, len(rows))
	for _, row := range rows {
		applied[row.Version] = true
	}
	for _, m := range list {
		if m.version == "" || m.name == "" || m.up == nil {
			return fmt.Errorf("迁移条目无效: version=%q name=%q", m.version, m.name)
		}
		if seen[m.version] {
			return fmt.Errorf("迁移版本重复: %s", m.version)
		}
		seen[m.version] = true
		if applied[m.version] {
			continue
		}
		version := m.version
		name := m.name
		up := m.up
		err := db.Transaction(func(tx *gorm.DB) error {
			if err := up(tx); err != nil {
				return err
			}
			return tx.Create(&SchemaMigration{Version: version, Name: name, AppliedAt: time.Now()}).Error
		})
		if err != nil {
			return fmt.Errorf("迁移 %s_%s 失败: %w", version, name, err)
		}
	}
	return nil
}

// AppliedMigrations 返回已应用的版本号，供升级后自检与后台展示。
func AppliedMigrations(db *gorm.DB) ([]SchemaMigration, error) {
	if !db.Migrator().HasTable("schema_migrations") {
		return nil, nil
	}
	var rows []SchemaMigration
	err := db.Order("version asc").Find(&rows).Error
	return rows, err
}
