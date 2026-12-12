package jsengine

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	plug "github.com/hk0/tide/internal/plugin"
)

// 单一契约：清单里残留的 apiVersion 既不参与校验，也不影响加载。
func TestManifestIgnoresAPIVersion(t *testing.T) {
	m, err := ParseManifest([]byte(`{"id":"tide_legacy","name":"旧插件","version":"1.0.0","apiVersion":999}`))
	if err != nil {
		t.Fatalf("parse manifest: %v", err)
	}
	if m.ID != "tide_legacy" || m.Version != "1.0.0" {
		t.Fatalf("unexpected manifest: %+v", m)
	}
}

func TestInstallZipAcceptsAnyAPIVersionField(t *testing.T) {
	root := t.TempDir()
	p, err := InstallZip(root, buildManifestZipRaw(t, `{"id":"tide_legacy","name":"旧插件","version":"1.0.0","apiVersion":999}`, "var v=1"))
	if err != nil {
		t.Fatalf("install package: %v", err)
	}
	if p.Manifest().ID != "tide_legacy" {
		t.Fatalf("manifest id = %q", p.Manifest().ID)
	}
	if _, err := os.Stat(filepath.Join(root, "tide_legacy", "manifest.json")); err != nil {
		t.Fatalf("manifest not persisted: %v", err)
	}
}

func TestHostExposesOnlyHostVersion(t *testing.T) {
	dir := t.TempDir()
	script := `function handle(req) {
  return {
    status: 200,
    body: JSON.stringify({
      ok: true,
      data: {
        host: tide.hostVersion,
        api: typeof tide.apiVersion,
        compat: typeof tide.compat,
        supports: typeof tide.supports
      }
    })
  };
}`
	if err := os.WriteFile(filepath.Join(dir, "manifest.json"), []byte(`{"id":"tide_host","name":"宿主","version":"1.0.0"}`), 0o644); err != nil {
		t.Fatalf("write manifest: %v", err)
	}
	if err := os.WriteFile(filepath.Join(dir, "main.js"), []byte(script), 0o644); err != nil {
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
	if out.Data["host"] != "9.9.9" {
		t.Fatalf("host = %v", out.Data["host"])
	}
	for _, key := range []string{"api", "compat", "supports"} {
		if out.Data[key] != "undefined" {
			t.Fatalf("%s 不应存在：%v", key, out.Data[key])
		}
	}
}
