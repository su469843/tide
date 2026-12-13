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
