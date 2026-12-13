package jobs

import (
	"fmt"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/hk0/tide/internal/store"
)

var dbCounter int

func newDB(t *testing.T) *gorm.DB {
	t.Helper()
	dbCounter++
	db, err := gorm.Open(sqlite.Open(fmt.Sprintf("file:%s_%d?mode=memory&cache=shared", t.Name(), dbCounter)), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := store.Migrate(db); err != nil {
		t.Fatal(err)
	}
	return db
}

func TestCleanupExpiredSessions(t *testing.T) {
	db := newDB(t)
	db.Create(&store.Session{Token: "expired", UserID: 1, ExpiresAt: time.Now().Add(-time.Hour)})
	db.Create(&store.Session{Token: "valid", UserID: 1, ExpiresAt: time.Now().Add(time.Hour)})
	n, err := CleanupExpiredSessions(db)
	if err != nil || n != 1 {
		t.Fatalf("expected 1 removed, got %d err=%v", n, err)
	}
	var s store.Session
	if err := db.First(&s, "token = ?", "valid").Error; err != nil {
		t.Fatal("valid session should survive")
	}
}

func TestCleanupExpiredSessionsMixedTimeZones(t *testing.T) {
	db := newDB(t)
	shanghai := time.FixedZone("UTC+8", 8*60*60)
	now := time.Now()
	// 直接写文本，模拟历史数据里 +08:00 与 UTC 混存的情况。
	rows := []struct {
		token   string
		expires string
	}{
		{"expired-utc", now.Add(-2 * time.Hour).UTC().Format(time.RFC3339Nano)},
		{"expired-shanghai", now.Add(-2 * time.Hour).In(shanghai).Format(time.RFC3339Nano)},
		{"valid-utc", now.Add(2 * time.Hour).UTC().Format(time.RFC3339Nano)},
		{"valid-shanghai", now.Add(2 * time.Hour).In(shanghai).Format(time.RFC3339Nano)},
	}
	for _, row := range rows {
		if err := db.Exec(
			"INSERT INTO sessions (token, user_id, auth_version, expires_at, created_at) VALUES (?, 1, 1, ?, ?)",
			row.token, row.expires, now.UTC().Format(time.RFC3339Nano),
		).Error; err != nil {
			t.Fatal(err)
		}
	}

	n, err := CleanupExpiredSessions(db)
	if err != nil {
		t.Fatal(err)
	}
	if n != 2 {
		t.Fatalf("expected only the 2 truly expired sessions removed, got %d", n)
	}
	var tokens []string
	if err := db.Model(&store.Session{}).Pluck("token", &tokens).Error; err != nil {
		t.Fatal(err)
	}
	remaining := map[string]bool{}
	for _, token := range tokens {
		remaining[token] = true
	}
	for _, token := range []string{"valid-utc", "valid-shanghai"} {
		if !remaining[token] {
			t.Fatalf("valid session %q was removed: %v", token, tokens)
		}
	}
	for _, token := range []string{"expired-utc", "expired-shanghai"} {
		if remaining[token] {
			t.Fatalf("expired session %q survived: %v", token, tokens)
		}
	}
}

func TestPurgeSoftDeletedRespectsRetention(t *testing.T) {
	db := newDB(t)
	old := time.Now().AddDate(0, 0, -40)
	db.Create(&store.Topic{Title: "old", Deleted: true, UpdatedAt: old})
	db.Create(&store.Topic{Title: "recent", Deleted: true, UpdatedAt: time.Now()})
	db.Create(&store.Topic{Title: "live", Deleted: false, UpdatedAt: old})
	tm, _, err := PurgeSoftDeleted(db, 30)
	if err != nil {
		t.Fatal(err)
	}
	if tm != 1 {
		t.Fatalf("expected 1 purged topic, got %d", tm)
	}
	var left int64
	db.Model(&store.Topic{}).Count(&left)
	if left != 2 {
		t.Fatalf("expected 2 topics left, got %d", left)
	}
	// 保留天数为 0 时不清理
	n, _, err := PurgeSoftDeleted(db, 0)
	if err != nil || n != 0 {
		t.Fatalf("retention=0 should skip, got %d err=%v", n, err)
	}
}

func TestPruneAuditLogs(t *testing.T) {
	db := newDB(t)
	old := time.Now().AddDate(0, 0, -400)
	db.Create(&store.AuditLog{ActorID: store.PtrUint(1), Action: "x", CreatedAt: old})
	db.Create(&store.AuditLog{ActorID: store.PtrUint(1), Action: "y", CreatedAt: time.Now()})
	n, err := PruneAuditLogs(db, 365)
	if err != nil || n != 1 {
		t.Fatalf("expected 1 pruned, got %d err=%v", n, err)
	}
}

func TestRetentionSettings(t *testing.T) {
	db := newDB(t)
	store.SetSetting(db, "data.retention_days", "45")
	if got := RetentionDays(db); got != 45 {
		t.Fatalf("expected 45, got %d", got)
	}
	store.SetSetting(db, "data.audit_retention_days", "90")
	if got := AuditRetentionDays(db); got != 90 {
		t.Fatalf("expected 90, got %d", got)
	}
	if got := AuditRetentionDays(newDB(t)); got != 365 {
		t.Fatalf("expected default 365, got %d", got)
	}
}
