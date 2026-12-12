package backup

import (
	"archive/tar"
	"archive/zip"
	"bytes"
	"compress/gzip"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/config"
)

type testRow struct {
	ID   uint `gorm:"primaryKey"`
	Name string
}

func (testRow) TableName() string { return "test_rows" }

func openTestDB(t *testing.T, dataDir string) (*gorm.DB, string) {
	t.Helper()
	if err := os.MkdirAll(dataDir, 0o755); err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(dataDir, "tide.db")
	db, err := gorm.Open(sqlite.Open(path), &gorm.Config{})
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	if err := db.AutoMigrate(&testRow{}); err != nil {
		t.Fatal(err)
	}
	if err := db.Create(&testRow{Name: "alpha"}).Error; err != nil {
		t.Fatal(err)
	}
	return db, path
}

func TestCreateListZip(t *testing.T) {
	root := t.TempDir()
	dataDir := filepath.Join(root, "data")
	db, _ := openTestDB(t, dataDir)

	uploads := filepath.Join(dataDir, "uploads")
	if err := os.MkdirAll(filepath.Join(uploads, ".thumbs"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(uploads, "a.txt"), []byte("hello"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(uploads, ".thumbs", "skip.jpg"), []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}

	m, err := Create(db, dataDir, "9.9.9")
	if err != nil {
		t.Fatalf("create backup: %v", err)
	}
	if !namePattern.MatchString(m.Name) {
		t.Fatalf("unexpected backup name %q", m.Name)
	}
	if m.Version != "9.9.9" || m.Database.SHA256 == "" || m.Database.Size == 0 {
		t.Fatalf("manifest incomplete: %+v", m)
	}
	if !m.UploadsIncluded || m.UploadFiles != 1 {
		t.Fatalf("uploads should contain exactly one file, got included=%v files=%d", m.UploadsIncluded, m.UploadFiles)
	}

	items, err := List(dataDir)
	if err != nil || len(items) != 1 {
		t.Fatalf("list: %v %+v", err, items)
	}
	if items[0].Name != m.Name || items[0].Size != m.Database.Size+m.Uploads.Size {
		t.Fatalf("unexpected list entry %+v", items[0])
	}

	// 上传包必须排除 .thumbs。
	f, err := os.Open(filepath.Join(Root(dataDir), m.Name, "uploads.tar.gz"))
	if err != nil {
		t.Fatal(err)
	}
	gz, err := gzip.NewReader(f)
	if err != nil {
		t.Fatal(err)
	}
	tr := tar.NewReader(gz)
	var names []string
	for {
		hdr, err := tr.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			t.Fatal(err)
		}
		names = append(names, hdr.Name)
	}
	_ = f.Close()
	joined := strings.Join(names, ",")
	if !strings.Contains(joined, "uploads/a.txt") || strings.Contains(joined, ".thumbs") {
		t.Fatalf("unexpected tar entries: %v", names)
	}

	// 下载包应可正常解压并读到 manifest 与数据库。
	dir, err := Resolve(dataDir, m.Name)
	if err != nil {
		t.Fatal(err)
	}
	var buf bytes.Buffer
	if err := ArchiveZip(dir, &buf); err != nil {
		t.Fatalf("zip: %v", err)
	}
	zr, err := zip.NewReader(bytes.NewReader(buf.Bytes()), int64(buf.Len()))
	if err != nil {
		t.Fatalf("read zip: %v", err)
	}
	found := map[string]bool{}
	for _, zf := range zr.File {
		found[zf.Name] = true
		if zf.Name == "manifest.json" {
			rc, err := zf.Open()
			if err != nil {
				t.Fatal(err)
			}
			raw, _ := io.ReadAll(rc)
			_ = rc.Close()
			if !strings.Contains(string(raw), m.Name) {
				t.Fatalf("manifest in zip does not match: %s", raw)
			}
		}
	}
	for _, want := range []string{"manifest.json", "tide.db", "uploads.tar.gz"} {
		if !found[want] {
			t.Fatalf("zip missing %s: %v", want, found)
		}
	}
}

func TestResolveRejectsTraversal(t *testing.T) {
	root := t.TempDir()
	dataDir := filepath.Join(root, "data")
	if err := os.MkdirAll(Root(dataDir), 0o755); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"../data", "tide-20260101-000000/../../x", ".tmp-1", "tide-x", "", "a/b"} {
		if _, err := Resolve(dataDir, name); err == nil {
			t.Fatalf("name %q should be rejected", name)
		}
	}
}

func TestRestoreApplyPending(t *testing.T) {
	root := t.TempDir()
	dataDir := filepath.Join(root, "data")
	db, dbPath := openTestDB(t, dataDir)

	m, err := Create(db, dataDir, "test")
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	// 备份之后再写入一行，恢复后应当消失。
	if err := db.Create(&testRow{Name: "beta"}).Error; err != nil {
		t.Fatal(err)
	}

	pending, err := Restore(dataDir, m.Name)
	if err != nil {
		t.Fatalf("restore: %v", err)
	}
	if pending.Source != m.Name {
		t.Fatalf("unexpected pending: %+v", pending)
	}
	if got, _ := ReadPending(dataDir); got == nil || got.Source != m.Name {
		t.Fatalf("pending marker not written: %+v", got)
	}

	// 关闭连接，模拟进程退出后重启。
	sqlDB, _ := db.DB()
	_ = sqlDB.Close()

	if err := ApplyPending(config.DBConfig{Driver: "sqlite", DSN: dbPath}, dataDir); err != nil {
		t.Fatalf("apply pending: %v", err)
	}
	if got, _ := ReadPending(dataDir); got != nil {
		t.Fatalf("pending marker should be cleared, got %+v", got)
	}
	previous, _ := filepath.Glob(filepath.Join(RestoreDir(dataDir), "previous-*.db"))
	if len(previous) != 1 {
		t.Fatalf("current db should be archived, got %v", previous)
	}

	reopened, err := gorm.Open(sqlite.Open(dbPath), &gorm.Config{})
	if err != nil {
		t.Fatalf("reopen: %v", err)
	}
	defer func() {
		if s, err := reopened.DB(); err == nil {
			_ = s.Close()
		}
	}()
	var count int64
	reopened.Model(&testRow{}).Count(&count)
	if count != 1 {
		t.Fatalf("restored db should have 1 row, got %d", count)
	}
}

func TestApplyPendingNonSQLiteKeepsMarker(t *testing.T) {
	root := t.TempDir()
	dataDir := filepath.Join(root, "data")
	db, _ := openTestDB(t, dataDir)
	m, err := Create(db, dataDir, "test")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := Restore(dataDir, m.Name); err != nil {
		t.Fatal(err)
	}
	if err := ApplyPending(config.DBConfig{Driver: "mysql", DSN: "user@/db"}, dataDir); err == nil {
		t.Fatal("non-sqlite driver should be rejected")
	}
	if got, _ := ReadPending(dataDir); got == nil {
		t.Fatal("pending marker should be kept for non-sqlite driver")
	}
}

func TestPruneKeepsNewest(t *testing.T) {
	root := t.TempDir()
	for i := 0; i < 13; i++ {
		name := "tide-20260101-0000" + string(rune('0'+i/10)) + string(rune('0'+i%10))
		if err := os.MkdirAll(filepath.Join(root, name), 0o755); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.MkdirAll(filepath.Join(root, ".tmp-writing"), 0o755); err != nil {
		t.Fatal(err)
	}
	prune(root, 10)
	dirents, err := os.ReadDir(root)
	if err != nil {
		t.Fatal(err)
	}
	count := 0
	for _, de := range dirents {
		if de.IsDir() && namePattern.MatchString(de.Name()) {
			count++
		}
	}
	if count != 10 {
		t.Fatalf("expected 10 backups, got %d", count)
	}
	if _, err := os.Stat(filepath.Join(root, ".tmp-writing")); err != nil {
		t.Fatal("temporary dir must not be pruned")
	}
}
