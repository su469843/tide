package api

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/hk0/tide/internal/plugin/jsengine"
	"github.com/hk0/tide/internal/store"
)

func pluginTestAdmin(t *testing.T) (*Server, string) {
	t.Helper()
	server, db, _ := newTestServer(t)
	server.pluginDir = t.TempDir()
	var group store.UserGroup
	if err := db.Where("slug = ?", "admin").First(&group).Error; err != nil {
		t.Fatalf("admin group: %v", err)
	}
	admin := store.User{
		Username: "pluginadmin", Email: "pluginadmin@example.test", Nickname: "Admin",
		PasswordHash: "x", Role: "admin", GroupID: group.ID, Status: "active",
		CreatedAt: time.Now(), LastSeenAt: time.Now(),
	}
	if err := db.Create(&admin).Error; err != nil {
		t.Fatalf("create admin: %v", err)
	}
	session, err := server.createSession(httptest.NewRecorder(), httptest.NewRequest(http.MethodPost, "/api/auth/login", nil), admin.ID, admin.AuthVersion)
	if err != nil {
		t.Fatalf("session: %v", err)
	}
	return server, session.Token
}

func pluginZip(t *testing.T, version string, perms ...string) []byte {
	t.Helper()
	manifest := map[string]any{
		"id": "tide_runtime", "name": "运行时插件", "version": version,
		"apiVersion": 1, "entry": "main.js", "permissions": perms,
	}
	raw, err := json.Marshal(manifest)
	if err != nil {
		t.Fatal(err)
	}
	buf := &bytes.Buffer{}
	zw := zip.NewWriter(buf)
	w, _ := zw.Create("manifest.json")
	_, _ = w.Write(raw)
	s, _ := zw.Create("main.js")
	_, _ = s.Write([]byte("function handle(){ return {status:200, body:'{}'} }"))
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func pluginUpload(t *testing.T, fields map[string]string, data []byte) (*bytes.Buffer, string) {
	t.Helper()
	buf := &bytes.Buffer{}
	mw := multipart.NewWriter(buf)
	for key, value := range fields {
		if err := mw.WriteField(key, value); err != nil {
			t.Fatal(err)
		}
	}
	fw, err := mw.CreateFormFile("file", "plugin.zip")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := fw.Write(data); err != nil {
		t.Fatal(err)
	}
	if err := mw.Close(); err != nil {
		t.Fatal(err)
	}
	return buf, mw.FormDataContentType()
}

func pluginRequest(t *testing.T, server *Server, token, method, path string, body io.Reader, contentType string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, path, body)
	req.AddCookie(&http.Cookie{Name: sessionCookie, Value: token})
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	rec := httptest.NewRecorder()
	server.Router().ServeHTTP(rec, req)
	return rec
}

func pluginJSON(t *testing.T, rec *httptest.ResponseRecorder) map[string]any {
	t.Helper()
	var payload map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatalf("decode %s: %v", rec.Body.String(), err)
	}
	return payload
}

func TestRuntimePluginInspectDoesNotWrite(t *testing.T) {
	server, token := pluginTestAdmin(t)
	data := pluginZip(t, "1.0.0", "user.read")
	body, contentType := pluginUpload(t, nil, data)
	rec := pluginRequest(t, server, token, http.MethodPost, "/api/admin/plugins/runtime/inspect", body, contentType)
	if rec.Code != http.StatusOK {
		t.Fatalf("inspect status = %d body=%s", rec.Code, rec.Body.String())
	}
	dataObj := pluginJSON(t, rec)["data"].(map[string]any)
	if dataObj["sha256"] != jsengine.SHA256Hex(data) {
		t.Fatalf("sha mismatch: %v", dataObj["sha256"])
	}
	entries, err := os.ReadDir(server.pluginDir)
	if err != nil {
		t.Fatalf("read plugin dir: %v", err)
	}
	if len(entries) != 0 {
		t.Fatalf("inspect wrote %d entries", len(entries))
	}
}

func TestRuntimePluginInstallRequiresPermissionConfirmationAndSha(t *testing.T) {
	server, token := pluginTestAdmin(t)
	data := pluginZip(t, "1.0.0", "user.read")

	body, contentType := pluginUpload(t, nil, data)
	rec := pluginRequest(t, server, token, http.MethodPost, "/api/admin/plugins/runtime", body, contentType)
	if rec.Code != http.StatusConflict {
		t.Fatalf("unconfirmed install status = %d body=%s", rec.Code, rec.Body.String())
	}
	payload := pluginJSON(t, rec)
	perms, _ := payload["permissions"].([]any)
	if len(perms) != 1 || perms[0] != "user.read" {
		t.Fatalf("permissions = %v", payload["permissions"])
	}

	body, contentType = pluginUpload(t, map[string]string{"expectedSha256": "deadbeef", "acceptPermissions": "true"}, data)
	rec = pluginRequest(t, server, token, http.MethodPost, "/api/admin/plugins/runtime", body, contentType)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("sha mismatch status = %d body=%s", rec.Code, rec.Body.String())
	}
}

func TestRuntimePluginUpgradeBackupAndRollback(t *testing.T) {
	server, token := pluginTestAdmin(t)
	data := pluginZip(t, "1.0.0", "user.read")
	sha := jsengine.SHA256Hex(data)

	body, contentType := pluginUpload(t, map[string]string{"acceptPermissions": "true", "expectedSha256": sha}, data)
	rec := pluginRequest(t, server, token, http.MethodPost, "/api/admin/plugins/runtime", body, contentType)
	if rec.Code != http.StatusOK {
		t.Fatalf("install status = %d body=%s", rec.Code, rec.Body.String())
	}

	body, contentType = pluginUpload(t, map[string]string{"acceptPermissions": "true"}, pluginZip(t, "2.0.0", "user.read"))
	rec = pluginRequest(t, server, token, http.MethodPost, "/api/admin/plugins/runtime", body, contentType)
	if rec.Code != http.StatusOK {
		t.Fatalf("upgrade status = %d body=%s", rec.Code, rec.Body.String())
	}

	rec = pluginRequest(t, server, token, http.MethodGet, "/api/admin/plugins/runtime/tide_runtime/backups", nil, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("backups status = %d body=%s", rec.Code, rec.Body.String())
	}
	items, _ := pluginJSON(t, rec)["data"].(map[string]any)["items"].([]any)
	if len(items) != 1 {
		t.Fatalf("backup count = %d", len(items))
	}

	body = bytes.NewBufferString(`{}`)
	rec = pluginRequest(t, server, token, http.MethodPost, "/api/admin/plugins/runtime/tide_runtime/rollback", body, "application/json")
	if rec.Code != http.StatusOK {
		t.Fatalf("rollback status = %d body=%s", rec.Code, rec.Body.String())
	}
	manifest := pluginJSON(t, rec)["data"].(map[string]any)["manifest"].(map[string]any)
	if manifest["version"] != "1.0.0" {
		t.Fatalf("rolled back version = %v", manifest["version"])
	}
	if got := server.plugins.Enabled("tide_runtime"); !got {
		t.Fatal("plugin should be enabled after rollback")
	}

	var actions []string
	if err := server.DB().Model(&store.AuditLog{}).Where("action LIKE ?", "plugin.%").Order("id").Pluck("action", &actions).Error; err != nil {
		t.Fatalf("audit query: %v", err)
	}
	want := []string{"plugin.install", "plugin.upgrade", "plugin.rollback"}
	if fmt.Sprint(actions) != fmt.Sprint(want) {
		t.Fatalf("audit actions = %v, want %v", actions, want)
	}
}
