package store

import (
	"path/filepath"
	"testing"

	"github.com/hk0/tide/internal/config"
)

// 列表页按 deleted + last_post_at 排序，索引缺失时会退化成全表扫描。
func TestTopicsFeedIndexExists(t *testing.T) {
	db, err := Open(config.DBConfig{Driver: "sqlite", DSN: filepath.Join(t.TempDir(), "feed-index.db")})
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	if err := Migrate(db); err != nil {
		t.Fatalf("migrate: %v", err)
	}
	var names []string
	if err := db.Raw("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='topics'").Scan(&names).Error; err != nil {
		t.Fatalf("read indexes: %v", err)
	}
	for _, name := range names {
		if name == "idx_topics_feed" {
			return
		}
	}
	t.Fatalf("missing idx_topics_feed, got %v", names)
}
