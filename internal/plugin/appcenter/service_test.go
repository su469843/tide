package appcenter

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

func testDB(t *testing.T) *gorm.DB {
	t.Helper()
	dsn := "file:" + strings.ReplaceAll(t.Name(), "/", "-") + "?mode=memory&cache=shared"
	db, err := gorm.Open(sqlite.Open(dsn), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	if err := store.Migrate(db); err != nil {
		t.Fatal(err)
	}
	return db
}

func testUser(t *testing.T, db *gorm.DB, name, role string) *store.User {
	t.Helper()
	user := store.User{
		Username: name, Nickname: name, Email: name + "@example.com",
		PasswordHash: "hash", Role: role, Status: "active",
	}
	if err := db.Create(&user).Error; err != nil {
		t.Fatal(err)
	}
	user.Hydrate()
	return &user
}

func testRuntime(t *testing.T, db *gorm.DB, user *store.User, mode, hub string) *plugin.Context {
	t.Helper()
	settings, err := normalizeConfig(plugin.Config{ConfigMode: mode, ConfigHubURL: hub, ConfigCacheMinutes: 10})
	if err != nil {
		t.Fatal(err)
	}
	return &plugin.Context{DB: db, Settings: settings, User: user}
}

func request(t *testing.T, svc *service, runtime *plugin.Context, method, path string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var payload *bytes.Reader
	if body == nil {
		payload = bytes.NewReader(nil)
	} else {
		encoded, err := json.Marshal(body)
		if err != nil {
			t.Fatal(err)
		}
		payload = bytes.NewReader(encoded)
	}
	req := httptest.NewRequest(method, path, payload)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	svc.routes(runtime).ServeHTTP(rec, req)
	return rec
}

func responseData(t *testing.T, rec *httptest.ResponseRecorder) map[string]any {
	t.Helper()
	var envelope struct {
		OK    bool           `json:"ok"`
		Data  map[string]any `json:"data"`
		Error string         `json:"error"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &envelope); err != nil {
		t.Fatalf("decode response: %v: %s", err, rec.Body.String())
	}
	if rec.Code != http.StatusOK || !envelope.OK {
		t.Fatalf("response = %d %s", rec.Code, rec.Body.String())
	}
	return envelope.Data
}

func TestHubDeveloperPublishReviewAndDownload(t *testing.T) {
	db := testDB(t)
	member := testUser(t, db, "maker", "member")
	admin := testUser(t, db, "admin", "admin")
	svc := &service{cache: map[string]remoteCacheEntry{}}
	memberRT := testRuntime(t, db, member, ModeHub, defaultHubURL)
	adminRT := testRuntime(t, db, admin, ModeHub, defaultHubURL)
	publicRT := testRuntime(t, db, nil, ModeHub, defaultHubURL)

	rec := request(t, svc, memberRT, http.MethodPost, "/developers/apply", developerRequest{
		DisplayName: "潮汐工坊", RealName: "张三", Contact: "maker@example.com",
		Experience: "长期维护 Tide 主题与 Go 插件，有多个开源项目经验。",
		Portfolio:  "https://example.com/portfolio",
	})
	responseData(t, rec)
	var developer Developer
	if err := db.First(&developer).Error; err != nil {
		t.Fatal(err)
	}
	if developer.Status != DeveloperPending {
		t.Fatalf("developer status = %s", developer.Status)
	}

	rec = request(t, svc, adminRT, http.MethodPut, fmt.Sprintf("/admin/developers/%d", developer.ID), reviewRequest{Action: "approve"})
	responseData(t, rec)
	if err := db.First(&developer, developer.ID).Error; err != nil {
		t.Fatal(err)
	}
	if developer.Status != DeveloperApproved {
		t.Fatalf("approved status = %s", developer.Status)
	}

	rec = request(t, svc, memberRT, http.MethodPost, "/apps", appRequest{
		Name: "潮汐极简主题", Slug: "tide-minimal", Kind: KindTheme,
		Summary:     "面向长时间阅读的极简 Tide 主题候选。",
		Description: "这是一个用于验证应用中心完整发布流程的社区主题说明，包含令牌与布局调整。",
		Homepage:    "https://example.com/tide-minimal", RepoURL: "https://example.com/tide-minimal.git",
		License: "MIT", Version: "1.0.0", MinTideVersion: "0.9.0",
		DownloadURL: "https://example.com/tide-minimal.zip",
		SHA256:      strings.Repeat("a", 64), Changelog: "首个版本，提供完整浅色与深色令牌。",
	})
	responseData(t, rec)

	var app App
	if err := db.Where("slug = ?", "tide-minimal").First(&app).Error; err != nil {
		t.Fatal(err)
	}
	if app.Status != AppPending {
		t.Fatalf("app status = %s", app.Status)
	}
	catalog := responseData(t, request(t, svc, publicRT, http.MethodGet, "/hub/catalog", nil))
	if total, _ := catalog["total"].(float64); total != 0 {
		t.Fatalf("pending catalog total = %v", catalog["total"])
	}

	rec = request(t, svc, adminRT, http.MethodPut, fmt.Sprintf("/admin/apps/%d/review", app.ID), reviewRequest{Action: "approve"})
	responseData(t, rec)

	rec = request(t, svc, adminRT, http.MethodPut, fmt.Sprintf("/admin/apps/%d", app.ID), map[string]any{"featured": true})
	responseData(t, rec)
	if err := db.First(&app, app.ID).Error; err != nil {
		t.Fatal(err)
	}
	if !app.Featured {
		t.Fatal("featured = false")
	}

	catalog = responseData(t, request(t, svc, publicRT, http.MethodGet, "/hub/catalog", nil))
	if total, _ := catalog["total"].(float64); total != 1 {
		t.Fatalf("published catalog total = %v", catalog["total"])
	}
	items := catalog["items"].([]any)
	first := items[0].(map[string]any)
	if first["slug"] != "tide-minimal" || first["latestVersion"] != "1.0.0" {
		t.Fatalf("catalog item = %+v", first)
	}

	detail := responseData(t, request(t, svc, publicRT, http.MethodGet, "/hub/apps/tide-minimal", nil))
	appDetail := detail["app"].(map[string]any)
	versions := appDetail["versions"].([]any)
	if len(versions) != 1 || versions[0].(map[string]any)["sha256"] != strings.Repeat("a", 64) {
		t.Fatalf("versions = %+v", versions)
	}

	if anon := request(t, svc, publicRT, http.MethodGet, "/apps/tide-minimal/download?version=1.0.0", nil); anon.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous hub download = %d", anon.Code)
	}
	download := request(t, svc, memberRT, http.MethodGet, "/apps/tide-minimal/download?version=1.0.0", nil)
	if download.Code != http.StatusFound || download.Header().Get("Location") != "https://example.com/tide-minimal.zip" {
		t.Fatalf("download = %d %s", download.Code, download.Header().Get("Location"))
	}
	if err := db.First(&app, app.ID).Error; err != nil {
		t.Fatal(err)
	}
	if app.Downloads != 1 {
		t.Fatalf("downloads = %d", app.Downloads)
	}

	rec = request(t, svc, memberRT, http.MethodPost, fmt.Sprintf("/apps/%d/versions", app.ID), versionRequest{
		Version: "1.1.0", MinTideVersion: "0.9.3", DownloadURL: "https://example.com/tide-minimal-1.1.zip",
		SHA256: strings.Repeat("b", 64), Changelog: "优化移动端排版并补充暗色对比度。",
	})
	responseData(t, rec)
	var pending int64
	db.Model(&AppVersion{}).Where("app_id = ? AND status = ?", app.ID, VersionPending).Count(&pending)
	if pending != 1 {
		t.Fatalf("pending versions = %d", pending)
	}
	var release AppVersion
	if err := db.Where("app_id = ? AND version = ?", app.ID, "1.1.0").First(&release).Error; err != nil {
		t.Fatal(err)
	}
	rec = request(t, svc, adminRT, http.MethodPut, fmt.Sprintf("/admin/apps/%d/versions/%d/review", app.ID, release.ID), reviewRequest{Action: "approve"})
	responseData(t, rec)
	var published int64
	db.Model(&AppVersion{}).Where("app_id = ? AND status = ?", app.ID, VersionPublished).Count(&published)
	if published != 2 {
		t.Fatalf("published versions = %d", published)
	}

	var v100 AppVersion
	if err := db.Where("app_id = ? AND version = ?", app.ID, "1.0.0").First(&v100).Error; err != nil {
		t.Fatal(err)
	}
	rec = request(t, svc, adminRT, http.MethodPut, fmt.Sprintf("/admin/apps/%d/versions/%d/archive", app.ID, v100.ID), nil)
	responseData(t, rec)
	if err := db.First(&v100, v100.ID).Error; err != nil {
		t.Fatal(err)
	}
	if v100.Status != VersionArchived {
		t.Fatalf("archived status = %s", v100.Status)
	}
	again := request(t, svc, adminRT, http.MethodPut, fmt.Sprintf("/admin/apps/%d/versions/%d/archive", app.ID, v100.ID), nil)
	if again.Code != http.StatusConflict {
		t.Fatalf("re-archive status = %d", again.Code)
	}
	db.Model(&AppVersion{}).Where("app_id = ? AND status = ?", app.ID, VersionPublished).Count(&published)
	if published != 1 {
		t.Fatalf("published versions after archive = %d", published)
	}
	catalog = responseData(t, request(t, svc, publicRT, http.MethodGet, "/hub/catalog", nil))
	if items := catalog["items"].([]any); len(items) != 1 || items[0].(map[string]any)["latestVersion"] != "1.1.0" {
		t.Fatalf("catalog after archive = %+v", items)
	}
	if gone := request(t, svc, memberRT, http.MethodGet, "/apps/tide-minimal/download?version=1.0.0", nil); gone.Code != http.StatusNotFound {
		t.Fatalf("archived download = %d", gone.Code)
	}
}

func TestClientModeDoesNotMountHubRoutes(t *testing.T) {
	db := testDB(t)
	member := testUser(t, db, "reader", "member")
	svc := &service{cache: map[string]remoteCacheEntry{}}
	runtime := testRuntime(t, db, member, ModeClient, "https://hub.invalid")

	rec := request(t, svc, runtime, http.MethodPost, "/developers/apply", developerRequest{
		DisplayName: "只读用户", RealName: "李四", Contact: "reader@example.com",
		Experience: "这是用于测试只读模式的一段开发者经历说明。",
	})
	if rec.Code != http.StatusNotFound {
		t.Fatalf("client apply status = %d %s", rec.Code, rec.Body.String())
	}
	rec = request(t, svc, runtime, http.MethodPost, "/apps", appRequest{Name: "不可发布", Slug: "not-allowed"})
	if rec.Code != http.StatusNotFound {
		t.Fatalf("client create status = %d %s", rec.Code, rec.Body.String())
	}
	rec = request(t, svc, runtime, http.MethodGet, "/catalog", nil)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("client catalog status = %d %s", rec.Code, rec.Body.String())
	}
	if rec = request(t, svc, runtime, http.MethodGet, "/me", nil); rec.Code != http.StatusOK {
		t.Fatalf("client me status = %d %s", rec.Code, rec.Body.String())
	}
	app := App{OwnerID: member.ID, Slug: "readonly-app", Kind: KindPlugin, Name: "只读应用", Status: AppDraft}
	if err := db.Create(&app).Error; err != nil {
		t.Fatal(err)
	}
	writes := []struct {
		method string
		path   string
		body   any
	}{
		{http.MethodPut, fmt.Sprintf("/apps/%d", app.ID), appRequest{Name: "改名", Slug: "renamed"}},
		{http.MethodPost, fmt.Sprintf("/apps/%d/versions", app.ID), versionRequest{Version: "1.0.1"}},
		{http.MethodPost, fmt.Sprintf("/apps/%d/submit", app.ID), map[string]any{}},
		{http.MethodPost, fmt.Sprintf("/apps/%d/archive", app.ID), map[string]any{}},
	}
	for _, write := range writes {
		rec = request(t, svc, runtime, write.method, write.path, write.body)
		// PUT /apps/{id} 与公开详情 GET /apps/{slug} 同路径，未挂载写路由时
		// chi 会报 405；其余发布路径应为 404。两者都表示控制端点不存在。
		if rec.Code != http.StatusNotFound && rec.Code != http.StatusMethodNotAllowed {
			t.Fatalf("client %s %s status = %d %s", write.method, write.path, rec.Code, rec.Body.String())
		}
	}
	admin := testUser(t, db, "clientadmin", "admin")
	adminRT := testRuntime(t, db, admin, ModeClient, "https://hub.invalid")
	adminPaths := []struct {
		method string
		path   string
		body   any
	}{
		{http.MethodGet, "/admin/overview", nil},
		{http.MethodGet, "/admin/extensions", nil},
		{http.MethodPut, fmt.Sprintf("/admin/extensions/%s", app.Slug), map[string]any{"enabled": true}},
		{http.MethodGet, "/admin/settings", nil},
		{http.MethodPut, "/admin/settings", map[string]any{"mode": "hub"}},
		{http.MethodGet, "/admin/apps", nil},
		{http.MethodPut, fmt.Sprintf("/admin/apps/%d/review", app.ID), reviewRequest{Action: "approve"}},
	}
	for _, write := range adminPaths {
		rec = request(t, svc, adminRT, write.method, write.path, write.body)
		if rec.Code != http.StatusNotFound {
			t.Fatalf("client %s %s status = %d %s", write.method, write.path, rec.Code, rec.Body.String())
		}
	}
	if rec = request(t, svc, runtime, http.MethodGet, "/hub/catalog", nil); rec.Code != http.StatusNotFound {
		t.Fatalf("client hub catalog status = %d %s", rec.Code, rec.Body.String())
	}
}

func TestNormalizeConfig(t *testing.T) {
	settings, err := normalizeConfig(plugin.Config{})
	if err != nil {
		t.Fatal(err)
	}
	if settings[ConfigMode] != ModeClient || settings[ConfigHubURL] != defaultHubURL {
		t.Fatalf("default settings = %+v", settings)
	}
	if _, err := normalizeConfig(plugin.Config{ConfigMode: "invalid"}); err == nil {
		t.Fatal("expected invalid mode error")
	}
	if _, err := normalizeConfig(plugin.Config{ConfigHubURL: "http://example.com"}); err == nil {
		t.Fatal("expected insecure hub URL error")
	}
	if _, err := normalizeConfig(plugin.Config{ConfigCacheMinutes: 0}); err == nil {
		t.Fatal("expected cache minutes error")
	}
}

func TestHubPaidAppPurchaseAndCommission(t *testing.T) {
	db := testDB(t)
	owner := testUser(t, db, "paid-author", "member")
	buyer := testUser(t, db, "paid-buyer", "member")
	db.Model(&store.User{}).Where("id = ?", buyer.ID).Update("coins", 100)
	svc := &service{cache: map[string]remoteCacheEntry{}}
	if err := svc.ensureSchema(db); err != nil {
		t.Fatal(err)
	}
	ownerRT := testRuntime(t, db, owner, ModeHub, defaultHubURL)
	buyerRT := testRuntime(t, db, buyer, ModeHub, defaultHubURL)

	app := App{OwnerID: owner.ID, Slug: "paid-app", Kind: KindPlugin, Name: "付费插件", Status: AppPublished, PriceCoins: 20}
	if err := db.Create(&app).Error; err != nil {
		t.Fatal(err)
	}
	release := AppVersion{AppID: app.ID, Version: "1.0.0", DownloadURL: "https://example.com/paid.zip", SHA256: strings.Repeat("a", 64), Status: VersionPublished}
	if err := db.Create(&release).Error; err != nil {
		t.Fatal(err)
	}

	if rec := request(t, svc, buyerRT, http.MethodGet, "/apps/paid-app/download", nil); rec.Code != http.StatusPaymentRequired {
		t.Fatalf("download before purchase = %d", rec.Code)
	}

	responseData(t, request(t, svc, buyerRT, http.MethodPost, "/apps/paid-app/purchase", nil))

	var buyerAfter, ownerAfter store.User
	db.First(&buyerAfter, buyer.ID)
	db.First(&ownerAfter, owner.ID)
	if buyerAfter.Coins != 80 {
		t.Fatalf("buyer coins = %d, want 80", buyerAfter.Coins)
	}
	if ownerAfter.Coins != 16 {
		t.Fatalf("owner coins = %d, want 16 (20 price, 20%% commission)", ownerAfter.Coins)
	}

	data := responseData(t, request(t, svc, buyerRT, http.MethodPost, "/apps/paid-app/purchase", nil))
	if already, _ := data["already"].(bool); !already {
		t.Fatalf("repeat purchase = %+v, want already", data)
	}
	db.First(&buyerAfter, buyer.ID)
	if buyerAfter.Coins != 80 {
		t.Fatalf("buyer coins after repeat = %d, want 80", buyerAfter.Coins)
	}

	if rec := request(t, svc, buyerRT, http.MethodGet, "/apps/paid-app/download", nil); rec.Code != http.StatusFound {
		t.Fatalf("paid download = %d", rec.Code)
	}
	if rec := request(t, svc, ownerRT, http.MethodGet, "/apps/paid-app/download", nil); rec.Code != http.StatusFound {
		t.Fatalf("owner download = %d", rec.Code)
	}
}

func TestHubPaidAppInsufficientCoins(t *testing.T) {
	db := testDB(t)
	owner := testUser(t, db, "poor-author", "member")
	buyer := testUser(t, db, "poor-buyer", "member")
	db.Model(&store.User{}).Where("id = ?", buyer.ID).Update("coins", 5)
	svc := &service{cache: map[string]remoteCacheEntry{}}
	if err := svc.ensureSchema(db); err != nil {
		t.Fatal(err)
	}
	buyerRT := testRuntime(t, db, buyer, ModeHub, defaultHubURL)

	app := App{OwnerID: owner.ID, Slug: "expensive-app", Kind: KindPlugin, Name: "昂贵插件", Status: AppPublished, PriceCoins: 50}
	if err := db.Create(&app).Error; err != nil {
		t.Fatal(err)
	}

	rec := request(t, svc, buyerRT, http.MethodPost, "/apps/expensive-app/purchase", nil)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("insufficient purchase = %d %s", rec.Code, rec.Body.String())
	}
	var buyerAfter store.User
	db.First(&buyerAfter, buyer.ID)
	if buyerAfter.Coins != 5 {
		t.Fatalf("buyer coins = %d, want unchanged 5", buyerAfter.Coins)
	}
}
