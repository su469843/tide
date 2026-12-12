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
