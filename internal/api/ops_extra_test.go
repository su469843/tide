package api

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/hk0/tide/internal/backup"
	"github.com/hk0/tide/internal/config"
	"github.com/hk0/tide/internal/store"
)

func TestAdminMailLogsPagingAndFilter(t *testing.T) {
	server, db, _ := newTestServer(t)
	now := time.Now()
	rows := []store.MailLog{
		{To: "a@example.com", Kind: "notify", Subject: "回复了你", Status: "sent", CreatedAt: now.Add(-2 * time.Hour)},
		{To: "b@example.com", Kind: "verify", Subject: "验证邮箱", Status: "failed", Error: "connection refused", CreatedAt: now.Add(-time.Hour)},
		{To: "c@example.com", Kind: "test", Subject: "测试邮件", Status: "sent", CreatedAt: now},
	}
	for i := range rows {
		if err := db.Create(&rows[i]).Error; err != nil {
			t.Fatal(err)
		}
	}

	req := httptest.NewRequest("GET", "/api/admin/mail-logs?status=failed&page=1&size=10", nil)
	w := httptest.NewRecorder()
	server.adminMailLogs(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d body=%s", w.Code, w.Body)
	}
	var body struct {
		Data struct {
			Items []store.MailLog `json:"items"`
			Total int64           `json:"total"`
			Stats struct {
				Sent   int64 `json:"sent"`
				Failed int64 `json:"failed"`
				Today  int64 `json:"today"`
			} `json:"stats"`
		} `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Data.Total != 1 || len(body.Data.Items) != 1 || body.Data.Items[0].Status != "failed" {
		t.Fatalf("unexpected filtered result: %+v", body.Data)
	}
	if body.Data.Stats.Sent != 2 || body.Data.Stats.Failed != 1 || body.Data.Stats.Today != 3 {
		t.Fatalf("unexpected stats: %+v", body.Data.Stats)
	}
}

func TestRecordMailLogTruncatesError(t *testing.T) {
	server, db, _ := newTestServer(t)
	long := ""
	for i := 0; i < 700; i++ {
		long += "错"
	}
	server.recordMailLog(7, []string{"x@example.com"}, "notify", "主题", fmt.Errorf("%s", long))
	var rec store.MailLog
	if err := db.First(&rec).Error; err != nil {
		t.Fatal(err)
	}
	if rec.Status != "failed" || len([]rune(rec.Error)) != 500 {
		t.Fatalf("error should be truncated to 500 runes, got status=%s len=%d", rec.Status, len([]rune(rec.Error)))
	}
	if rec.UserID == nil || *rec.UserID != 7 {
		t.Fatalf("user id should be recorded: %+v", rec.UserID)
	}
}

func newBackupTestServer(t *testing.T) (*Server, *gorm.DB, string) {
	t.Helper()
	dataDir := t.TempDir()
	dsn := filepath.Join(dataDir, "tide.db")
	db, err := gorm.Open(sqlite.Open(dsn), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	if err := store.Migrate(db); err != nil {
		t.Fatalf("migrate: %v", err)
	}
	server := New(config.Default(), db)
	server.dataDir = dataDir
	return server, db, dataDir
}

func adminRequest(method, target string, params map[string]string) *http.Request {
	req := httptest.NewRequest(method, target, nil)
	rctx := chi.NewRouteContext()
	for k, v := range params {
		rctx.URLParams.Add(k, v)
	}
	admin := &store.User{ID: 999, Role: "admin"}
	ctx := context.WithValue(req.Context(), chi.RouteCtxKey, rctx)
	ctx = context.WithValue(ctx, ctxUserKey, admin)
	return req.WithContext(ctx)
}

func TestAdminBackupLifecycle(t *testing.T) {
	server, db, dataDir := newBackupTestServer(t)
	if err := os.MkdirAll(filepath.Join(dataDir, "uploads"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dataDir, "uploads", "pic.png"), []byte("png"), 0o644); err != nil {
		t.Fatal(err)
	}

	// 创建
	w := httptest.NewRecorder()
	server.adminCreateBackup(w, adminRequest("POST", "/api/admin/backups", nil))
	if w.Code != http.StatusOK {
		t.Fatalf("create failed: %d %s", w.Code, w.Body)
	}
	var created struct {
		Data backup.Manifest `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	name := created.Data.Name
	if name == "" {
		t.Fatal("manifest name empty")
	}

	// 列表
	w = httptest.NewRecorder()
	server.adminListBackups(w, adminRequest("GET", "/api/admin/backups", nil))
	if w.Code != http.StatusOK {
		t.Fatalf("list failed: %d %s", w.Code, w.Body)
	}
	var listed struct {
		Data struct {
			Items []backup.Entry `json:"items"`
		} `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &listed); err != nil {
		t.Fatal(err)
	}
	if len(listed.Data.Items) != 1 || listed.Data.Items[0].Name != name {
		t.Fatalf("unexpected list: %+v", listed.Data.Items)
	}

	// 下载 zip
	w = httptest.NewRecorder()
	server.adminDownloadBackup(w, adminRequest("GET", "/api/admin/backups/"+name+"/download", map[string]string{"name": name}))
	if w.Code != http.StatusOK || w.Header().Get("Content-Type") != "application/zip" {
		t.Fatalf("download failed: %d %s", w.Code, w.Header().Get("Content-Type"))
	}
	zr, err := zip.NewReader(bytes.NewReader(w.Body.Bytes()), int64(w.Body.Len()))
	if err != nil {
		t.Fatalf("zip unreadable: %v", err)
	}
	got := map[string]bool{}
	for _, f := range zr.File {
		got[f.Name] = true
		if f.Name == "uploads.tar.gz" {
			rc, err := f.Open()
			if err != nil {
				t.Fatal(err)
			}
			if _, err := io.ReadAll(rc); err != nil {
				t.Fatal(err)
			}
			_ = rc.Close()
		}
	}
	if !got["manifest.json"] || !got["tide.db"] {
		t.Fatalf("zip missing expected files: %v", got)
	}

	// 非法名称
	w = httptest.NewRecorder()
	server.adminDownloadBackup(w, adminRequest("GET", "/api/admin/backups/../download", map[string]string{"name": "../x"}))
	if w.Code != http.StatusBadRequest {
		t.Fatalf("traversal name should be rejected, got %d", w.Code)
	}

	// 恢复（重启生效）
	w = httptest.NewRecorder()
	server.adminRestoreBackup(w, adminRequest("POST", "/api/admin/backups/"+name+"/restore", map[string]string{"name": name}))
	if w.Code != http.StatusOK {
		t.Fatalf("restore failed: %d %s", w.Code, w.Body)
	}
	var restored struct {
		Data struct {
			RestartRequired bool           `json:"restartRequired"`
			Pending         backup.Pending `json:"pending"`
		} `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &restored); err != nil {
		t.Fatal(err)
	}
	if !restored.Data.RestartRequired || restored.Data.Pending.Source != name {
		t.Fatalf("unexpected restore response: %+v", restored.Data)
	}
	if pending, _ := backup.ReadPending(dataDir); pending == nil {
		t.Fatal("pending marker should exist")
	}

	// 删除
	w = httptest.NewRecorder()
	server.adminDeleteBackup(w, adminRequest("DELETE", "/api/admin/backups/"+name, map[string]string{"name": name}))
	if w.Code != http.StatusOK {
		t.Fatalf("delete failed: %d %s", w.Code, w.Body)
	}
	if _, err := os.Stat(filepath.Join(backup.Root(dataDir), name)); !os.IsNotExist(err) {
		t.Fatalf("backup dir should be removed: %v", err)
	}
	_ = db
}

func TestAdminCreateBackupRejectsUnsupported(t *testing.T) {
	server, _, _ := newTestServer(t)
	// newTestServer 使用 sqlite 内存库，这里直接构造非 sqlite 的 Dialector 太麻烦；
	// 改为验证 nil 数据库会返回 400，覆盖 unsupported 分支。
	server.db = nil
	w := httptest.NewRecorder()
	server.adminCreateBackup(w, adminRequest("POST", "/api/admin/backups", nil))
	if w.Code != http.StatusBadRequest {
		t.Fatalf("nil db should be rejected, got %d", w.Code)
	}
}
