package appcenter

import (
	"net/http"
	"testing"
	"time"

	"github.com/hk0/tide/internal/plugin"
)

func testRegistry(t *testing.T, ids ...string) (*plugin.Registry, map[string]bool) {
	t.Helper()
	enabled := map[string]bool{}
	registry := plugin.NewRegistry(
		func(id string) bool { return enabled[id] },
		func(id string, value bool) error { enabled[id] = value; return nil },
	)
	for _, id := range ids {
		if err := registry.Register(plugin.Plugin{Definition: plugin.Definition{ID: id, Official: true}}); err != nil {
			t.Fatal(err)
		}
	}
	return registry, enabled
}

func TestInstallEnablesCompiledPlugin(t *testing.T) {
	db := testDB(t)
	admin := testUser(t, db, "admin", "admin")
	registry, enabled := testRegistry(t, "demo-plugin")
	svc := &service{cache: map[string]remoteCacheEntry{}}
	runtime := testRuntime(t, db, admin, ModeHub, defaultHubURL)
	runtime.Registry = registry

	rec := request(t, svc, runtime, http.MethodPost, "/apps/demo-plugin/install", nil)
	data := responseData(t, rec)
	if data["installed"] != true || enabled["demo-plugin"] != true {
		t.Fatalf("install did not enable plugin: data=%v enabled=%v", data, enabled)
	}

	rec = request(t, svc, runtime, http.MethodPost, "/apps/demo-plugin/uninstall", nil)
	data = responseData(t, rec)
	if data["installed"] != false || enabled["demo-plugin"] != false {
		t.Fatalf("uninstall did not disable plugin: data=%v enabled=%v", data, enabled)
	}
}

func TestInstallRejectsUnavailableAndUnauthorized(t *testing.T) {
	db := testDB(t)
	admin := testUser(t, db, "admin", "admin")
	member := testUser(t, db, "member", "member")
	registry, _ := testRegistry(t, "demo-plugin")
	svc := &service{cache: map[string]remoteCacheEntry{}}

	adminRT := testRuntime(t, db, admin, ModeHub, defaultHubURL)
	adminRT.Registry = registry
	rec := request(t, svc, adminRT, http.MethodPost, "/apps/not-compiled/install", nil)
	if rec.Code != http.StatusConflict {
		t.Fatalf("unavailable plugin status = %d, want 409: %s", rec.Code, rec.Body.String())
	}

	memberRT := testRuntime(t, db, member, ModeHub, defaultHubURL)
	memberRT.Registry = registry
	rec = request(t, svc, memberRT, http.MethodPost, "/apps/demo-plugin/install", nil)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("member install status = %d, want 403: %s", rec.Code, rec.Body.String())
	}

	anonRT := testRuntime(t, db, nil, ModeHub, defaultHubURL)
	anonRT.Registry = registry
	rec = request(t, svc, anonRT, http.MethodPost, "/apps/demo-plugin/install", nil)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous install status = %d, want 401: %s", rec.Code, rec.Body.String())
	}
}

func TestCatalogReportsInstallState(t *testing.T) {
	db := testDB(t)
	admin := testUser(t, db, "admin", "admin")
	registry, enabled := testRegistry(t, "demo-plugin")
	enabled["demo-plugin"] = true
	svc := &service{cache: map[string]remoteCacheEntry{}}
	if err := svc.ensureSchema(db); err != nil {
		t.Fatal(err)
	}

	published := time.Now()
	app := App{
		OwnerID: admin.ID, Slug: "demo-plugin", Kind: KindPlugin, Name: "演示插件",
		Summary: "用于验证目录安装状态展示的演示插件。", License: "MIT",
		Status: AppPublished, PublishedAt: &published,
	}
	if err := db.Create(&app).Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Create(&AppVersion{
		AppID: app.ID, Version: "0.1.0", DownloadURL: "https://example.com/demo.zip",
		SHA256: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
		Status: VersionPublished, PublishedAt: &published,
	}).Error; err != nil {
		t.Fatal(err)
	}

	runtime := testRuntime(t, db, admin, ModeHub, defaultHubURL)
	runtime.Registry = registry
	rec := request(t, svc, runtime, http.MethodGet, "/catalog", nil)
	data := responseData(t, rec)
	items, _ := data["items"].([]any)
	if len(items) == 0 {
		t.Fatalf("catalog empty: %v", data)
	}
	item, _ := items[0].(map[string]any)
	if item["compiled"] != true || item["installed"] != true || item["installable"] != true {
		t.Fatalf("catalog item install state = %v", item)
	}
	if item["runtime"] != RuntimeCompiled {
		t.Fatalf("catalog item runtime = %v", item["runtime"])
	}
}
