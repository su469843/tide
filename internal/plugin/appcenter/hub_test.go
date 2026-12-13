//go:build tidehub

package appcenter

import (
	"fmt"
	"net/http"
	"strings"
	"testing"

	"github.com/hk0/tide/internal/store"
)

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

// TestHubDownloadChecksSiteVersion 覆盖 P4：下载兼容性必须按站点真实版本
// （VERSION 注入的 0.30.0）判断，而不是应用中心插件自身的 0.13.6。
func TestHubDownloadChecksSiteVersion(t *testing.T) {
	db := testDB(t)
	owner := testUser(t, db, "compat-owner", "member")
	member := testUser(t, db, "compat-reader", "member")
	svc := &service{cache: map[string]remoteCacheEntry{}}
	if err := svc.ensureSchema(db); err != nil {
		t.Fatal(err)
	}
	memberRT := testRuntime(t, db, member, ModeHub, defaultHubURL)

	app := App{OwnerID: owner.ID, Slug: "compat-app", Kind: KindTheme, Name: "兼容性测试主题", Status: AppPublished}
	if err := db.Create(&app).Error; err != nil {
		t.Fatal(err)
	}
	releases := []AppVersion{
		{Version: "1.0.0", MinTideVersion: "0.20.0", DownloadURL: "https://example.com/compat-1.0.0.zip"},
		{Version: "1.1.0", MinTideVersion: "0.99.0", DownloadURL: "https://example.com/compat-1.1.0.zip"},
		{Version: "1.2.0", DownloadURL: "https://example.com/compat-1.2.0.zip"},
	}
	for i := range releases {
		releases[i].AppID = app.ID
		releases[i].SHA256 = strings.Repeat("c", 64)
		releases[i].Status = VersionPublished
		if err := db.Create(&releases[i]).Error; err != nil {
			t.Fatal(err)
		}
	}

	// 宿主 0.30.0，min=0.20.0：可下载。
	if rec := request(t, svc, memberRT, http.MethodGet, "/apps/compat-app/download?version=1.0.0", nil); rec.Code != http.StatusFound {
		t.Fatalf("min 0.20.0 download = %d %s", rec.Code, rec.Body.String())
	}
	// 宿主 0.30.0，min=0.99.0：不可下载。
	if rec := request(t, svc, memberRT, http.MethodGet, "/apps/compat-app/download?version=1.1.0", nil); rec.Code != http.StatusConflict {
		t.Fatalf("min 0.99.0 download = %d %s", rec.Code, rec.Body.String())
	}
	// 空范围：永远可下载。
	if rec := request(t, svc, memberRT, http.MethodGet, "/apps/compat-app/download?version=1.2.0", nil); rec.Code != http.StatusFound {
		t.Fatalf("unbounded download = %d %s", rec.Code, rec.Body.String())
	}

	// 边界包含：宿主正好 0.20.0 时 min=0.20.0 仍兼容。
	lowerRT := testRuntime(t, db, member, ModeHub, defaultHubURL)
	lowerRT.AppVersion = "0.20.0"
	if rec := request(t, svc, lowerRT, http.MethodGet, "/apps/compat-app/download?version=1.0.0", nil); rec.Code != http.StatusFound {
		t.Fatalf("host 0.20.0 download = %d %s", rec.Code, rec.Body.String())
	}
}

// TestHubAdminRoutesSurviveClientMode 覆盖 P5：管理接口始终挂载，client 模式
// 下返回 403 当前为只读模式而不是 404；设置入口保留为切回 hub 的唯一出口。
func TestHubAdminRoutesSurviveClientMode(t *testing.T) {
	db := testDB(t)
	admin := testUser(t, db, "switch-admin", "admin")
	svc := &service{cache: map[string]remoteCacheEntry{}}
	if err := svc.ensureSchema(db); err != nil {
		t.Fatal(err)
	}
	hubRT := testRuntime(t, db, admin, ModeHub, "https://hub.invalid")

	// hub 模式：管理接口正常。
	if rec := request(t, svc, hubRT, http.MethodGet, "/admin/overview", nil); rec.Code != http.StatusOK {
		t.Fatalf("hub overview = %d %s", rec.Code, rec.Body.String())
	}
	if rec := request(t, svc, hubRT, http.MethodGet, "/admin/settings", nil); rec.Code != http.StatusOK {
		t.Fatalf("hub settings = %d %s", rec.Code, rec.Body.String())
	}

	// 后台把实例切成 client（只读镜像）。
	responseData(t, request(t, svc, hubRT, http.MethodPut, "/admin/settings", map[string]any{
		"mode": ModeClient, "hubUrl": "https://hub.invalid", "cacheMinutes": 10,
	}))
	clientRT := runtimeFromDB(t, db, admin)
	if mode := clientRT.Settings[ConfigMode]; mode != ModeClient {
		t.Fatalf("stored mode = %v, want client", mode)
	}

	// 管理接口仍然存在：403 + 只读文案，而不是 404。
	for _, path := range []string{"/admin/overview", "/admin/extensions", "/admin/developers", "/admin/apps"} {
		rec := request(t, svc, clientRT, http.MethodGet, path, nil)
		if rec.Code != http.StatusForbidden {
			t.Fatalf("client GET %s = %d %s", path, rec.Code, rec.Body.String())
		}
		if message := responseError(t, rec); message != readOnlyMessage {
			t.Fatalf("client GET %s error = %q, want %q", path, message, readOnlyMessage)
		}
	}
	if rec := request(t, svc, clientRT, http.MethodGet, "/hub/catalog", nil); rec.Code != http.StatusForbidden {
		t.Fatalf("client hub catalog = %d %s", rec.Code, rec.Body.String())
	}
	if rec := request(t, svc, clientRT, http.MethodGet, "/catalog", nil); rec.Code == http.StatusNotFound || rec.Code == http.StatusForbidden {
		t.Fatalf("client catalog should stay routable, got %d %s", rec.Code, rec.Body.String())
	}

	// 设置入口在只读模式下仍可读写，管理员才能把实例改回 hub。
	if rec := request(t, svc, clientRT, http.MethodGet, "/admin/settings", nil); rec.Code != http.StatusOK {
		t.Fatalf("client settings read = %d %s", rec.Code, rec.Body.String())
	}
	responseData(t, request(t, svc, clientRT, http.MethodPut, "/admin/settings", map[string]any{
		"mode": ModeHub, "hubUrl": "https://hub.invalid", "cacheMinutes": 10,
	}))
	backRT := runtimeFromDB(t, db, admin)
	if rec := request(t, svc, backRT, http.MethodGet, "/admin/overview", nil); rec.Code != http.StatusOK {
		t.Fatalf("back to hub overview = %d %s", rec.Code, rec.Body.String())
	}
}

// TestCreateAppDraftAndSubmitStateMachine 覆盖 P6：创建只产出草稿
// （draft=false 也走同一 submit 迁移），已有待审版本时重复 submit 幂等 200。
func TestCreateAppDraftAndSubmitStateMachine(t *testing.T) {
	db := testDB(t)
	owner := testUser(t, db, "state-owner", "member")
	svc := &service{cache: map[string]remoteCacheEntry{}}
	if err := svc.ensureSchema(db); err != nil {
		t.Fatal(err)
	}
	if err := db.Create(&Developer{
		UserID: owner.ID, DisplayName: "状态机工坊", RealName: "王五",
		Contact: "state@example.com", Experience: "用于验证创建与提交状态机的开发者经历说明。",
		Status: DeveloperApproved,
	}).Error; err != nil {
		t.Fatal(err)
	}
	rt := testRuntime(t, db, owner, ModeHub, defaultHubURL)

	newApp := func(slug string, draft bool) map[string]any {
		return map[string]any{
			"name": "状态机测试应用", "slug": slug, "kind": KindTheme,
			"summary":     "用于验证创建与提交状态机的测试摘要。",
			"description": "这是用于验证应用创建、草稿保存与提交审核状态机的完整说明文本。",
			"license":     "MIT", "version": "1.0.0",
			"downloadUrl": "https://example.com/" + slug + ".zip",
			"sha256":      strings.Repeat("d", 64), "changelog": "首个版本。",
			"draft": draft,
		}
	}

	// 保存草稿：只产出 draft，不进入待审。
	data := responseData(t, request(t, svc, rt, http.MethodPost, "/apps", newApp("state-draft", true)))
	if data["status"] != AppDraft {
		t.Fatalf("draft create status = %v, want draft", data["status"])
	}
	draftID := uint(data["id"].(float64))

	// 草稿提交审核：进入 pending。
	data = responseData(t, request(t, svc, rt, http.MethodPost, fmt.Sprintf("/apps/%d/submit", draftID), map[string]any{}))
	if data["status"] != AppPending {
		t.Fatalf("submit status = %v, want pending", data["status"])
	}
	// 已有待审版本时重复提交：幂等 200，而不是 409。
	data = responseData(t, request(t, svc, rt, http.MethodPost, fmt.Sprintf("/apps/%d/submit", draftID), map[string]any{}))
	if data["status"] != AppPending {
		t.Fatalf("repeat submit status = %v, want pending", data["status"])
	}

	// 创建并提交（draft=false）：走同一 submit 迁移，状态为 pending。
	data = responseData(t, request(t, svc, rt, http.MethodPost, "/apps", newApp("state-direct", false)))
	if data["status"] != AppPending {
		t.Fatalf("direct create status = %v, want pending", data["status"])
	}
	directID := uint(data["id"].(float64))
	// 状态机一致：再 submit 一次不会 409。
	data = responseData(t, request(t, svc, rt, http.MethodPost, fmt.Sprintf("/apps/%d/submit", directID), map[string]any{}))
	if data["status"] != AppPending {
		t.Fatalf("direct repeat submit status = %v, want pending", data["status"])
	}
}
