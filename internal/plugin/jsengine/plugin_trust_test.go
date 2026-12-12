package jsengine

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/hk0/tide/internal/plugin"
)

func buildManifestZip(t *testing.T, manifest Manifest, script string) []byte {
	t.Helper()
	raw, err := json.Marshal(manifest)
	if err != nil {
		t.Fatalf("marshal manifest: %v", err)
	}
	buf := &bytes.Buffer{}
	zw := zip.NewWriter(buf)
	w, err := zw.Create("manifest.json")
	if err != nil {
		t.Fatalf("zip manifest: %v", err)
	}
	if _, err := w.Write(raw); err != nil {
		t.Fatalf("write manifest: %v", err)
	}
	s, err := zw.Create("main.js")
	if err != nil {
		t.Fatalf("zip script: %v", err)
	}
	if _, err := s.Write([]byte(script)); err != nil {
		t.Fatalf("write script: %v", err)
	}
	if err := zw.Close(); err != nil {
		t.Fatalf("zip close: %v", err)
	}
	return buf.Bytes()
}

func buildManifestZipRaw(t *testing.T, manifest, script string) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for name, content := range map[string]string{"manifest.json": manifest, "main.js": script} {
		w, err := zw.Create(name)
		if err != nil {
			t.Fatalf("create zip entry: %v", err)
		}
		if _, err := w.Write([]byte(content)); err != nil {
			t.Fatalf("write zip entry: %v", err)
		}
	}
	if err := zw.Close(); err != nil {
		t.Fatalf("close zip: %v", err)
	}
	return buf.Bytes()
}

func testManifest(id, version string, perms ...string) Manifest {
	return Manifest{ID: id, Name: "测试插件", Version: version, Entry: "main.js", Permissions: perms}
}

func TestInspectZipReportsManifestAndWarnings(t *testing.T) {
	data := buildManifestZip(t, testManifest("tide_inspect", "1.2.3", "user.read", "weird.perm"), "var v=1")
	result, err := InspectZip(data)
	if err != nil {
		t.Fatalf("inspect: %v", err)
	}
	if result.SHA256 != SHA256Hex(data) || len(result.SHA256) != 64 {
		t.Fatalf("sha = %q", result.SHA256)
	}
	if result.Manifest.ID != "tide_inspect" || result.Manifest.Version != "1.2.3" {
		t.Fatalf("unexpected result: %+v", result)
	}
	if len(result.Manifest.Permissions) != 2 {
		t.Fatalf("permissions = %v", result.Manifest.Permissions)
	}
	found := false
	for _, warning := range result.Warnings {
		if strings.Contains(warning, "weird.perm") {
			found = true
		}
	}
	if !found {
		t.Fatalf("unknown permission warning missing: %v", result.Warnings)
	}
}

func TestInspectZipIgnoresVersionFields(t *testing.T) {
	raw := `{"id":"tide_future","name":"未来插件","version":"1.0.0","apiVersion":999}`
	result, err := InspectZip(buildManifestZipRaw(t, raw, "var v=1"))
	if err != nil {
		t.Fatalf("inspect should ignore apiVersion: %v", err)
	}
	if result.Manifest.ID != "tide_future" {
		t.Fatalf("unexpected manifest: %+v", result.Manifest)
	}
	if len(result.Warnings) != 0 {
		t.Fatalf("apiVersion should not warn now: %v", result.Warnings)
	}
}

func TestInstallCreatesBackupsAndKeepsThree(t *testing.T) {
	root := t.TempDir()
	id := "tide_backup"
	for i := 1; i <= 5; i++ {
		version := "1.0." + string(rune('0'+i))
		if _, err := InstallZip(root, buildManifestZip(t, testManifest(id, version), "var v="+string(rune('0'+i)))); err != nil {
			t.Fatalf("install v%d: %v", i, err)
		}
	}
	backups, err := ListBackups(root, id)
	if err != nil {
		t.Fatalf("list backups: %v", err)
	}
	if len(backups) != 3 {
		t.Fatalf("backup count = %d, want 3", len(backups))
	}
	for _, backup := range backups {
		if backup.Version == "1.0.1" {
			t.Fatalf("oldest backup should be pruned: %+v", backups)
		}
	}
	if backups[0].Version != "1.0.4" {
		t.Fatalf("newest backup = %s, want 1.0.4", backups[0].Version)
	}
}

func TestRollbackRestoresPreviousVersion(t *testing.T) {
	root := t.TempDir()
	id := "tide_rollback"
	if _, err := InstallZip(root, buildManifestZip(t, testManifest(id, "1.0.0"), "var v=1")); err != nil {
		t.Fatalf("install v1: %v", err)
	}
	if _, err := InstallZip(root, buildManifestZip(t, testManifest(id, "2.0.0"), "var v=2")); err != nil {
		t.Fatalf("install v2: %v", err)
	}
	if _, err := Rollback(root, id, ""); err != nil {
		t.Fatalf("rollback: %v", err)
	}
	src, err := os.ReadFile(filepath.Join(root, id, "main.js"))
	if err != nil {
		t.Fatalf("read restored script: %v", err)
	}
	if string(src) != "var v=1" {
		t.Fatalf("restored script = %q, want v1", src)
	}
	m, err := LoadManifest(filepath.Join(root, id, "manifest.json"))
	if err != nil {
		t.Fatalf("load manifest: %v", err)
	}
	if m.Version != "1.0.0" {
		t.Fatalf("restored version = %s", m.Version)
	}
	backups, _ := ListBackups(root, id)
	if len(backups) != 1 {
		t.Fatalf("rollback should keep the backup, got %d", len(backups))
	}
}

func TestRollbackRejectsUnknownBackup(t *testing.T) {
	root := t.TempDir()
	id := "tide_rollbackbad"
	if _, err := InstallZip(root, buildManifestZip(t, testManifest(id, "1.0.0"), "var v=1")); err != nil {
		t.Fatalf("install: %v", err)
	}
	if _, err := InstallZip(root, buildManifestZip(t, testManifest(id, "2.0.0"), "var v=2")); err != nil {
		t.Fatalf("install: %v", err)
	}
	if _, err := Rollback(root, id, "../escape"); err == nil {
		t.Fatal("expected unsafe backup name to be rejected")
	}
}

func TestRouteLogsAreBoundedAndCaptureErrors(t *testing.T) {
	ResetLogs("tide_logs")
	dir := t.TempDir()
	manifest := testManifest("tide_logs", "1.0.0")
	raw, _ := json.Marshal(manifest)
	if err := os.WriteFile(filepath.Join(dir, "manifest.json"), raw, 0o644); err != nil {
		t.Fatal(err)
	}
	script := `function handle(req){ if(req.path === "/boom"){ throw new Error("boom") } return {status:200, body:"{}"} }`
	if err := os.WriteFile(filepath.Join(dir, "main.js"), []byte(script), 0o644); err != nil {
		t.Fatal(err)
	}
	p, err := LoadDir(dir)
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	for i := 0; i < maxLogsPerPlugin+10; i++ {
		path := "/ok"
		if i == maxLogsPerPlugin+9 {
			path = "/boom"
		}
		req := httptest.NewRequest("GET", path, nil)
		p.serveHTTP(httptest.NewRecorder(), req, &plugin.Context{})
	}
	items := RecentLogs("tide_logs", 0)
	if len(items) != maxLogsPerPlugin {
		t.Fatalf("log count = %d, want %d", len(items), maxLogsPerPlugin)
	}
	if items[0].Error == "" || items[0].Status != 500 {
		t.Fatalf("newest log = %+v, want failure", items[0])
	}
	if items[0].Kind != "route" || items[0].DurationMs < 0 {
		t.Fatalf("unexpected log shape: %+v", items[0])
	}
}
