// Package jobs 提供站点后台定时任务：过期会话/令牌清理、软删除保留、
// 审计日志归档。任务幂等，可手动触发（RunOnce）用于测试。
package jobs

import (
	"context"
	"log"
	"strconv"
	"strings"
	"time"

	"gorm.io/gorm"

	"github.com/hk0/tide/internal/store"
)

// RetentionDays 控制软删除内容的保留天数，0 表示永久保留。
func RetentionDays(db *gorm.DB) int {
	return settingInt(db, "data.retention_days", 0)
}

// AuditRetentionDays 控制审计日志保留天数，默认 365 天。
func AuditRetentionDays(db *gorm.DB) int {
	return settingInt(db, "data.audit_retention_days", 365)
}

func settingInt(db *gorm.DB, key string, def int) int {
	v := strings.TrimSpace(store.GetSetting(db, key, ""))
	if v == "" {
		return def
	}
	n, err := strconv.Atoi(v)
	if err != nil || n < 0 {
		return def
	}
	return n
}

// CleanupExpiredSessions 删除过期会话，返回删除条数。
//
// SQLite 把 time.Time 按 RFC3339 文本存放，历史数据里 +08:00 与 UTC 混存。
// 直接写 expires_at < ? 是按文本（墙面时间）比较，同一时刻的两种写法会差
// 8 小时，导致早删未过期会话或漏删真过期会话。这里按驱动分别处理：
// SQLite 用 datetime() 把两侧都归一到 UTC 再比较；MySQL/PG 的时间列本身
// 带时区语义且可走索引，继续用参数化时间比较。
func CleanupExpiredSessions(db *gorm.DB) (int64, error) {
	if db == nil {
		return 0, nil
	}
	now := time.Now()
	query := db
	if isSQLite(db) {
		// datetime() 接受 "YYYY-MM-DD HH:MM:SS" 与带 +HH:MM / Z 后缀的写法，
		// 统一换算成 UTC；无法解析的行返回 NULL，不会被误删。
		query = db.Where("datetime(expires_at) < datetime(?)", now.UTC().Format("2006-01-02 15:04:05"))
	} else {
		query = db.Where("expires_at < ?", now)
	}
	res := query.Delete(&store.Session{})
	return res.RowsAffected, res.Error
}

// isSQLite 报告当前连接是否使用 SQLite 驱动。SQLite 的时间比较需要额外
// 归一化，其他驱动沿用原生时间类型即可。
func isSQLite(db *gorm.DB) bool {
	return db != nil && db.Dialector != nil && db.Dialector.Name() == "sqlite"
}

// CleanupExpiredEmailTokens 清理已过期或已使用超过 7 天的邮箱令牌。
func CleanupExpiredEmailTokens(db *gorm.DB) (int64, error) {
	if db == nil {
		return 0, nil
	}
	now := time.Now()
	usedBefore := now.AddDate(0, 0, -7)
	query := db
	if isSQLite(db) {
		// 与会话清理同理：历史数据混存 +08:00 与 UTC，必须先归一化。
		query = db.Where(
			"datetime(expires_at) < datetime(?) OR (used_at IS NOT NULL AND datetime(used_at) < datetime(?))",
			now.UTC().Format("2006-01-02 15:04:05"), usedBefore.UTC().Format("2006-01-02 15:04:05"))
	} else {
		query = db.Where("expires_at < ? OR (used_at IS NOT NULL AND used_at < ?)", now, usedBefore)
	}
	res := query.Delete(&store.EmailToken{})
	return res.RowsAffected, res.Error
}

// PurgeSoftDeleted 永久删除保留期外的软删除主题与回复。
// 保留天数为 0 时跳过（默认不自动物理删除）。
func PurgeSoftDeleted(db *gorm.DB, days int) (topics, posts int64, err error) {
	if days <= 0 {
		return 0, 0, nil
	}
	cutoff := time.Now().AddDate(0, 0, -days)
	res := db.Where("deleted = ? AND updated_at < ?", true, cutoff).Delete(&store.Post{})
	posts = res.RowsAffected
	if res.Error != nil {
		return topics, posts, res.Error
	}
	res = db.Where("deleted = ? AND updated_at < ?", true, cutoff).Delete(&store.Topic{})
	return res.RowsAffected, posts, res.Error
}

// PruneAuditLogs 清理保留期外的审计日志。
func PruneAuditLogs(db *gorm.DB, days int) (int64, error) {
	if days <= 0 {
		return 0, nil
	}
	res := db.Where("created_at < ?", time.Now().AddDate(0, 0, -days)).Delete(&store.AuditLog{})
	return res.RowsAffected, res.Error
}

// RunOnce 执行全部清理任务。db 为空时直接返回。
func RunOnce(db *gorm.DB) {
	if db == nil {
		return
	}
	if n, err := CleanupExpiredSessions(db); err == nil && n > 0 {
		log.Printf("jobs: 清理过期会话 %d 条", n)
	}
	if n, err := CleanupExpiredEmailTokens(db); err == nil && n > 0 {
		log.Printf("jobs: 清理过期邮箱令牌 %d 条", n)
	}
	if t, p, err := PurgeSoftDeleted(db, RetentionDays(db)); err == nil && (t > 0 || p > 0) {
		log.Printf("jobs: 物理清理软删除主题 %d 条、回复 %d 条", t, p)
	}
	if n, err := PruneAuditLogs(db, AuditRetentionDays(db)); err == nil && n > 0 {
		log.Printf("jobs: 清理过期审计日志 %d 条", n)
	}
}

// Start 每小时执行一次清理，启动 2 分钟后先跑一轮。
// ctx 取消时退出，便于优雅关停。
func Start(ctx context.Context, db *gorm.DB) {
	if db == nil {
		return
	}
	go func() {
		timer := time.NewTimer(2 * time.Minute)
		defer timer.Stop()
		ticker := time.NewTicker(time.Hour)
		defer ticker.Stop()
		select {
		case <-ctx.Done():
			return
		case <-timer.C:
			RunOnce(db)
		}
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				RunOnce(db)
			}
		}
	}()
}
