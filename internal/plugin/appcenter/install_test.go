package appcenter

import (
	"net/http"
	"testing"
	"time"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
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

func testSystemRegistry(t *testing.T, ids ...string) (*plugin.Registry, map[string]bool) {
	t.Helper()
	enabled := map[string]bool{}
	registry := plugin.NewRegistry(
		func(id string) bool { return enabled[id] },
		func(id string, value bool) error { enabled[id] = value; return nil },
	)
	for _, id := range ids {
		if err := registry.Register(plugin.Plugin{Definition: plugin.Definition{ID: id, Official: true, System: true}}); err != nil {
			t.Fatal(err)
		}
	}
	return registry, enabled
}

func TestInstallRejectsCompiledFeatureModule(t *testing.T) {
	db := testDB(t)
	admin := testUser(t, db, "admin", "admin")
	registry, _ := testRegistry(t, "demo-plugin")
	svc := &service{cache: map[string]remoteCacheEntry{}}
	runtime := testRuntime(t, db, admin, ModeHub, defaultHubURL)
	runtime.Registry = registry

	rec := request(t, svc, runtime, http.MethodPost, "/apps/demo-plugin/install", nil)
	if rec.Code != http.StatusConflict {
		t.Fatalf("compiled feature module install status = %d, want 409: %s", rec.Code, rec.Body.String())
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
	registry, enabled := testSystemRegistry(t, "demo-plugin")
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

func TestCatalogHidesLocalStateFromPublic(t *testing.T) {
	db := testDB(t)
	admin := testUser(t, db, "admin", "admin")
	member := testUser(t, db, "member", "member")
	registry, enabled := testSystemRegistry(t, "demo-plugin")
	enabled["demo-plugin"] = true
	svc := &service{cache: map[string]remoteCacheEntry{}}
	if err := svc.ensureSchema(db); err != nil {
		t.Fatal(err)
	}
	published := time.Now()
	app := App{OwnerID: admin.ID, Slug: "demo-plugin", Kind: KindPlugin, Name: "演示插件", Summary: "演示", Status: AppPublished, PublishedAt: &published}
	if err := db.Create(&app).Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Create(&AppVersion{AppID: app.ID, Version: "0.1.0", DownloadURL: "https://example.com/demo.zip", SHA256: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", Status: VersionPublished, PublishedAt: &published}).Error; err != nil {
		t.Fatal(err)
	}

	for _, tc := range []struct {
		name    string
		user    *store.User
		visible bool
	}{
		{"anonymous", nil, false},
		{"member", member, false},
		{"admin", admin, true},
	} {
		rt := testRuntime(t, db, tc.user, ModeHub, defaultHubURL)
		rt.Registry = registry
		rec := request(t, svc, rt, http.MethodGet, "/catalog", nil)
		data := responseData(t, rec)
		items, _ := data["items"].([]any)
		if len(items) != 1 {
			t.Fatalf("%s catalog items = %v", tc.name, data["items"])
		}
		item := items[0].(map[string]any)
		if item["installed"] != tc.visible || item["compiled"] != tc.visible {
			t.Fatalf("%s exposed install state: %v", tc.name, item)
		}

		rec = request(t, svc, rt, http.MethodGet, "/apps/demo-plugin", nil)
		detail := responseData(t, rec)["app"].(map[string]any)
		if detail["installed"] != tc.visible {
			t.Fatalf("%s detail exposed install state: %v", tc.name, detail)
		}

		rec = request(t, svc, rt, http.MethodGet, "/meta", nil)
		meta := responseData(t, rec)
		_, hasRuntime := meta["runtime"]
		if hasRuntime != tc.visible {
			t.Fatalf("%s meta runtime exposure = %v", tc.name, hasRuntime)
		}
	}
}

func TestCatalogFeaturedFilter(t *testing.T) {
	db := testDB(t)
	admin := testUser(t, db, "admin", "admin")
	svc := &service{cache: map[string]remoteCacheEntry{}}
	if err := svc.ensureSchema(db); err != nil {
		t.Fatal(err)
	}
	published := time.Now()
	for _, item := range []struct {
		slug     string
		featured bool
	}{{"featured-app", true}, {"normal-app", false}} {
		app := App{OwnerID: admin.ID, Slug: item.slug, Kind: KindPlugin, Name: item.slug, Summary: "演示", Status: AppPublished, PublishedAt: &published, Featured: item.featured}
		if err := db.Create(&app).Error; err != nil {
			t.Fatal(err)
		}
		if err := db.Create(&AppVersion{AppID: app.ID, Version: "0.1.0", DownloadURL: "https://example.com/demo.zip", SHA256: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", Status: VersionPublished, PublishedAt: &published}).Error; err != nil {
			t.Fatal(err)
		}
	}

	rt := testRuntime(t, db, nil, ModeHub, defaultHubURL)
	for _, tc := range []struct {
		query string
		want  int
	}{
		{"", 2},
		{"?featured=1", 1},
		{"?featured=0", 1},
	} {
		rec := request(t, svc, rt, http.MethodGet, "/catalog"+tc.query, nil)
		data := responseData(t, rec)
		if got := int(data["total"].(float64)); got != tc.want {
			t.Fatalf("featured=%q total = %d, want %d", tc.query, got, tc.want)
		}
	}
}

func TestCatalogMarksZipAndThemeRuntime(t *testing.T) {
	db := testDB(t)
	admin := testUser(t, db, "admin", "admin")
	svc := &service{cache: map[string]remoteCacheEntry{}}
	if err := svc.ensureSchema(db); err != nil {
		t.Fatal(err)
	}
	published := time.Now()
	for _, item := range []struct{ slug, kind string }{
		{"js-plugin", KindPlugin},
		{"declarative-theme", KindTheme},
	} {
		app := App{OwnerID: admin.ID, Slug: item.slug, Kind: item.kind, Name: item.slug, Summary: "演示", Status: AppPublished, PublishedAt: &published}
		if err := db.Create(&app).Error; err != nil {
			t.Fatal(err)
		}
		if err := db.Create(&AppVersion{AppID: app.ID, Version: "0.1.0", DownloadURL: "https://example.com/demo.zip", SHA256: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", Status: VersionPublished, PublishedAt: &published}).Error; err != nil {
			t.Fatal(err)
		}
	}

	rt := testRuntime(t, db, admin, ModeHub, defaultHubURL)
	rec := request(t, svc, rt, http.MethodGet, "/catalog", nil)
	items, _ := responseData(t, rec)["items"].([]any)
	got := map[string]string{}
	for _, raw := range items {
		item := raw.(map[string]any)
		got[item["slug"].(string)] = item["runtime"].(string)
	}
	if got["js-plugin"] != RuntimeZip {
		t.Fatalf("plugin runtime = %q, want %q", got["js-plugin"], RuntimeZip)
	}
	if got["declarative-theme"] != RuntimeTheme {
		t.Fatalf("theme runtime = %q, want %q", got["declarative-theme"], RuntimeTheme)
	}

	rt.Registry = plugin.NewRegistry(
		func(id string) bool { return false },
		func(id string, value bool) error { return nil },
	)
	rec = request(t, svc, rt, http.MethodGet, "/meta", nil)
	caps, _ := responseData(t, rec)["runtime"].(map[string]any)
	if _, exists := caps["wasm"]; exists {
		t.Fatalf("meta still advertises wasm: %v", caps)
	}
	if caps["jsPlugins"] != true || caps["pluginFormat"] != "zip" {
		t.Fatalf("meta runtime capabilities = %v", caps)
	}
}

func TestCatalogRuntimePluginShowsInstalled(t *testing.T) {
	db := testDB(t)
	admin := testUser(t, db, "admin", "admin")
	svc := &service{cache: map[string]remoteCacheEntry{}}
	if err := svc.ensureSchema(db); err != nil {
		t.Fatal(err)
	}
	published := time.Now()
	app := App{OwnerID: admin.ID, Slug: "tide_music-search", Kind: KindPlugin, Name: "音乐搜索", Summary: "演示", Status: AppPublished, PublishedAt: &published}
	if err := db.Create(&app).Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Create(&AppVersion{AppID: app.ID, Version: "0.1.0", DownloadURL: "https://example.com/demo.zip", SHA256: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", Status: VersionPublished, PublishedAt: &published}).Error; err != nil {
		t.Fatal(err)
	}

	registry := plugin.NewRegistry(
		func(id string) bool { return true },
		func(id string, value bool) error { return nil },
	)
	if err := registry.Register(plugin.Plugin{Definition: plugin.Definition{ID: "tide_music-search", Runtime: true}}); err != nil {
		t.Fatal(err)
	}
	rt := testRuntime(t, db, admin, ModeHub, defaultHubURL)
	rt.Registry = registry

	rec := request(t, svc, rt, http.MethodGet, "/catalog", nil)
	items, _ := responseData(t, rec)["items"].([]any)
	if len(items) != 1 {
		t.Fatalf("catalog items = %v", items)
	}
	item := items[0].(map[string]any)
	if item["installed"] != true || item["compiled"] != false || item["runtime"] != RuntimeZip {
		t.Fatalf("runtime plugin catalog state = %v", item)
	}
}
