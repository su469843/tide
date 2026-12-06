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
func CleanupExpiredSessions(db *gorm.DB) (int64, error) {
	res := db.Where("expires_at < ?", time.Now()).Delete(&store.Session{})
	return res.RowsAffected, res.Error
}

// CleanupExpiredEmailTokens 清理已过期或已使用超过 7 天的邮箱令牌。
func CleanupExpiredEmailTokens(db *gorm.DB) (int64, error) {
	res := db.Where("expires_at < ? OR (used_at IS NOT NULL AND used_at < ?)",
		time.Now(), time.Now().AddDate(0, 0, -7)).Delete(&store.EmailToken{})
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
