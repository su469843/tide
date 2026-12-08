package jsengine

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	plug "github.com/hk0/tide/internal/plugin"
)

const compatScript = `function handle(req) {
  return {
    status: 200,
    body: JSON.stringify({
      ok: true,
      data: {
        api: tide.apiVersion,
        host: tide.hostVersion,
        declared: tide.compat.apiVersion,
        current: tide.compat.current,
        deprecated: tide.compat.deprecated,
        supports1: tide.supports(1),
        supports2: tide.supports(2)
      }
    })
  };
}`

func buildZip(t *testing.T, manifest string) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for name, content := range map[string]string{"manifest.json": manifest, "main.js": compatScript} {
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

func TestManifestAPIVersionDefaultsToLegacy(t *testing.T) {
	m, err := ParseManifest([]byte(`{"id":"tide_legacy","name":"旧插件","version":"1.0.0"}`))
	if err != nil {
		t.Fatalf("parse legacy manifest: %v", err)
	}
	if m.APIVersion != plug.MinPluginAPIVersion {
		t.Fatalf("legacy manifest apiVersion = %d, want %d", m.APIVersion, plug.MinPluginAPIVersion)
	}
}

func TestManifestAPIVersionTooNew(t *testing.T) {
	_, err := ParseManifest([]byte(`{"id":"tide_future","name":"未来插件","version":"1.0.0","apiVersion":999}`))
	if err == nil || !strings.Contains(err.Error(), "更高") {
		t.Fatalf("expected version error, got %v", err)
	}
}

func TestInstallZipRejectsUnsupportedAPIVersion(t *testing.T) {
	root := t.TempDir()
	_, err := InstallZip(root, buildZip(t, `{"id":"tide_future","name":"未来插件","version":"1.0.0","apiVersion":999}`))
	if err == nil || !strings.Contains(err.Error(), "更高") {
		t.Fatalf("expected version error, got %v", err)
	}
	if entries, _ := os.ReadDir(root); len(entries) != 0 {
		t.Fatalf("rejected package should not write files, got %d entries", len(entries))
	}
}

func TestInstallZipAcceptsLegacyPackage(t *testing.T) {
	root := t.TempDir()
	p, err := InstallZip(root, buildZip(t, `{"id":"tide_legacy","name":"旧插件","version":"1.0.0"}`))
	if err != nil {
		t.Fatalf("install legacy package: %v", err)
	}
	if p.Manifest().APIVersion != plug.MinPluginAPIVersion {
		t.Fatalf("installed legacy apiVersion = %d", p.Manifest().APIVersion)
	}
	if _, err := os.Stat(filepath.Join(root, "tide_legacy", "manifest.json")); err != nil {
		t.Fatalf("manifest not persisted: %v", err)
	}
}

func TestHostExposesCompatContract(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "manifest.json"), []byte(`{"id":"tide_compat","name":"兼容","version":"1.0.0"}`), 0o644); err != nil {
		t.Fatalf("write manifest: %v", err)
	}
	if err := os.WriteFile(filepath.Join(dir, "main.js"), []byte(compatScript), 0o644); err != nil {
		t.Fatalf("write script: %v", err)
	}
	p, err := LoadDir(dir)
	if err != nil {
		t.Fatalf("load plugin: %v", err)
	}
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/compat", nil)
	p.Build().Routes(&plug.Context{AppVersion: "9.9.9"}).ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body = %s", rec.Code, rec.Body.String())
	}
	var out struct {
		Data map[string]any `json:"data"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if out.Data["api"].(float64) != plug.PluginAPIVersion {
		t.Fatalf("api = %v", out.Data["api"])
	}
	if out.Data["host"] != "9.9.9" {
		t.Fatalf("host = %v", out.Data["host"])
	}
	if out.Data["supports1"] != true || out.Data["supports2"] != true {
		t.Fatalf("supports flags = %v/%v", out.Data["supports1"], out.Data["supports2"])
	}
	if out.Data["deprecated"] != true {
		t.Fatalf("min-version manifest should be flagged deprecated once host advances")
	}
}
