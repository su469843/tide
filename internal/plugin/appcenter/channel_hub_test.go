//go:build tidehub

package appcenter

import (
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"

	"gorm.io/gorm"

	"github.com/hk0/tide/internal/store"
)

// 本文件覆盖「测试版/稳定版」通道的官方 Hub 侧语义：
//   - 同一应用同一通道内版本号唯一，stable 与 beta 可各自有 1.2.0；
//   - 审核按版本进行，通过后只发布该版本；
//   - 默认目录只列有 stable 已发布版本的应用，channel=beta 才列 beta；
//   - 下载按 channel 解析 latest，version 是通道内的精确版本；
//   - 老数据 channel 为空（或 NULL）视为 stable。
//
// 迁移说明：channel 列由 AutoMigrate 以 default:stable 追加，历史行自动
// 落为 stable；ensureSchema 额外删掉旧 (app_id, version) 唯一索引并回填
// 空通道，见 TestChannelSchemaUpgradeFromLegacyTable。

// seedChannelApp 直接落一个已发布应用及其版本，跳过发布审核流程。
func seedChannelApp(t *testing.T, db *gorm.DB, ownerID uint, slug string, releases ...AppVersion) App {
	t.Helper()
	published := time.Now()
	app := App{
		OwnerID: ownerID, Slug: slug, Kind: KindPlugin, Name: slug,
		Summary: "用于验证版本通道的测试应用说明。", License: "MIT",
		Status: AppPublished, PublishedAt: &published,
	}
	if err := db.Create(&app).Error; err != nil {
		t.Fatal(err)
	}
	for i := range releases {
		releases[i].AppID = app.ID
		if releases[i].SHA256 == "" {
			releases[i].SHA256 = strings.Repeat("a", 64)
		}
		if releases[i].Status == "" {
			releases[i].Status = VersionPublished
		}
		if err := db.Create(&releases[i]).Error; err != nil {
			t.Fatal(err)
		}
	}
	return app
}

func channelRelease(version, channel, downloadURL string) AppVersion {
	return AppVersion{Version: version, Channel: channel, DownloadURL: downloadURL, Status: VersionPublished}
}

func approvedDeveloper(t *testing.T, db *gorm.DB, user *store.User) {
	t.Helper()
	if err := db.Create(&Developer{
		UserID: user.ID, DisplayName: "通道工坊", RealName: "张三",
		Contact:    "channel@example.com",
		Experience: "用于验证版本通道的开发者经历说明，长期维护 Tide 插件。",
		Status:     DeveloperApproved,
	}).Error; err != nil {
		t.Fatal(err)
	}
}

func catalogItemBySlug(t *testing.T, data map[string]any, slug string) map[string]any {
	t.Helper()
	items, _ := data["items"].([]any)
	for _, raw := range items {
		item, _ := raw.(map[string]any)
		if item["slug"] == slug {
			return item
		}
	}
	t.Fatalf("catalog item %q not found in %v", slug, data["items"])
	return nil
}

func catalogSlugs(t *testing.T, data map[string]any) []string {
	t.Helper()
	items, _ := data["items"].([]any)
	out := make([]string, 0, len(items))
	for _, raw := range items {
		item, _ := raw.(map[string]any)
		slug, _ := item["slug"].(string)
		out = append(out, slug)
	}
	return out
}

// TestChannelVersionDuplicatePerChannel 覆盖开发者提交版本：stable 与 beta
// 可以各自有 1.2.0，同通道重复是 409，非法 channel 回落 stable。
func TestChannelVersionDuplicatePerChannel(t *testing.T) {
	db := testDB(t)
	owner := testUser(t, db, "channel-maker", "member")
	svc := &service{cache: map[string]remoteCacheEntry{}}
	if err := svc.ensureSchema(db); err != nil {
		t.Fatal(err)
	}
	approvedDeveloper(t, db, owner)
	app := seedChannelApp(t, db, owner.ID, "channel-app",
		channelRelease("1.2.0", ChannelStable, "https://example.com/stable-1.2.0.zip"))
	rt := testRuntime(t, db, owner, ModeHub, defaultHubURL)
	versionsPath := fmt.Sprintf("/apps/%d/versions", app.ID)

	beta := versionRequest{
		Version: "1.2.0", Channel: ChannelBeta, DownloadURL: "https://example.com/beta-1.2.0.zip",
		SHA256: strings.Repeat("b", 64), Changelog: "测试版，验证同号版本可并行。",
	}
	data := responseData(t, request(t, svc, rt, http.MethodPost, versionsPath, beta))
	found := false
	for _, raw := range data["versions"].([]any) {
		release := raw.(map[string]any)
		if release["version"] == "1.2.0" && release["channel"] == ChannelBeta {
			found = true
		}
	}
	if !found {
		t.Fatalf("created versions = %v, want a beta 1.2.0", data["versions"])
	}

	if rec := request(t, svc, rt, http.MethodPost, versionsPath, beta); rec.Code != http.StatusConflict {
		t.Fatalf("duplicate beta version = %d %s", rec.Code, rec.Body.String())
	}
	// 不带 channel（默认 stable）提交 1.2.0：stable 已有同号版本。
	stable := beta
	stable.Channel = ""
	if rec := request(t, svc, rt, http.MethodPost, versionsPath, stable); rec.Code != http.StatusConflict {
		t.Fatalf("duplicate stable version = %d %s", rec.Code, rec.Body.String())
	}

	// 非法通道值不报错，按 stable 记录。
	invalid := versionRequest{
		Version: "1.3.0", Channel: "nightly", DownloadURL: "https://example.com/stable-1.3.0.zip",
		SHA256: strings.Repeat("c", 64), Changelog: "非法通道回落稳定版。",
	}
	responseData(t, request(t, svc, rt, http.MethodPost, versionsPath, invalid))

	var releases []AppVersion
	if err := db.Where("app_id = ?", app.ID).Order("id asc").Find(&releases).Error; err != nil {
		t.Fatal(err)
	}
	got := map[string]string{}
	for _, release := range releases {
		got[release.Version+"@"+release.Channel] = release.Version
	}
	for _, want := range []string{"1.2.0@stable", "1.2.0@beta", "1.3.0@stable"} {
		if _, ok := got[want]; !ok {
			t.Fatalf("missing %s in %v", want, got)
		}
	}
	if len(releases) != 3 {
		t.Fatalf("version rows = %d, want 3 (%v)", len(releases), got)
	}
}

// TestChannelCreateAppHonorsChannel 覆盖创建应用时内嵌的首个版本通道。
func TestChannelCreateAppHonorsChannel(t *testing.T) {
	db := testDB(t)
	owner := testUser(t, db, "create-maker", "member")
	svc := &service{cache: map[string]remoteCacheEntry{}}
	if err := svc.ensureSchema(db); err != nil {
		t.Fatal(err)
	}
	approvedDeveloper(t, db, owner)
	rt := testRuntime(t, db, owner, ModeHub, defaultHubURL)

	newApp := func(slug, channel string) appRequest {
		return appRequest{
			Name: "通道创建应用", Slug: slug, Kind: KindTheme,
			Summary:     "用于验证创建应用时首个版本通道的测试摘要。",
			Description: "这是用于验证创建应用时首个版本通道的完整说明文本，长度足够。",
			License:     "MIT", Version: "1.0.0", Channel: channel,
			DownloadURL: "https://example.com/" + slug + ".zip",
			SHA256:      strings.Repeat("d", 64), Changelog: "首个版本。", Draft: true,
		}
	}
	responseData(t, request(t, svc, rt, http.MethodPost, "/apps", newApp("channel-beta-app", ChannelBeta)))
	responseData(t, request(t, svc, rt, http.MethodPost, "/apps", newApp("channel-default-app", "")))

	for slug, want := range map[string]string{
		"channel-beta-app":    ChannelBeta,
		"channel-default-app": ChannelStable,
	} {
		var release AppVersion
		if err := db.Where("version = ? AND download_url = ?", "1.0.0",
			"https://example.com/"+slug+".zip").First(&release).Error; err != nil {
			t.Fatal(err)
		}
		if release.Channel != want {
			t.Fatalf("%s channel = %q, want %q", slug, release.Channel, want)
		}
	}
}

// TestChannelCatalogDefaultsToStable 覆盖目录语义：默认只列有 stable 版本
// 的应用，channel=beta 只列有 beta 版本的应用。
func TestChannelCatalogDefaultsToStable(t *testing.T) {
	db := testDB(t)
	owner := testUser(t, db, "catalog-owner", "member")
	svc := &service{cache: map[string]remoteCacheEntry{}}
	if err := svc.ensureSchema(db); err != nil {
		t.Fatal(err)
	}
	seedChannelApp(t, db, owner.ID, "stable-app",
		channelRelease("1.0.0", ChannelStable, "https://example.com/stable-1.0.0.zip"),
		channelRelease("2.0.0-beta", ChannelBeta, "https://example.com/beta-2.0.0.zip"))
	seedChannelApp(t, db, owner.ID, "beta-only-app",
		channelRelease("0.1.0", ChannelBeta, "https://example.com/only-beta.zip"))
	rt := testRuntime(t, db, nil, ModeHub, defaultHubURL)

	stable := responseData(t, request(t, svc, rt, http.MethodGet, "/catalog", nil))
	if total := int(stable["total"].(float64)); total != 1 {
		t.Fatalf("default catalog total = %d, want 1 (%v)", total, catalogSlugs(t, stable))
	}
	item := catalogItemBySlug(t, stable, "stable-app")
	if item["latestVersion"] != "1.0.0" || item["channel"] != ChannelStable {
		t.Fatalf("default catalog item = %+v", item)
	}
	if item["latestBetaVersion"] != "2.0.0-beta" {
		t.Fatalf("default catalog should advertise beta: %+v", item)
	}
	if item["downloadUrl"] != "/api/plugins/app-center/apps/stable-app/download?channel=stable&version=1.0.0" {
		t.Fatalf("default catalog downloadUrl = %v", item["downloadUrl"])
	}

	beta := responseData(t, request(t, svc, rt, http.MethodGet, "/catalog?channel=beta", nil))
	if total := int(beta["total"].(float64)); total != 2 {
		t.Fatalf("beta catalog total = %d, want 2 (%v)", total, catalogSlugs(t, beta))
	}
	betaItem := catalogItemBySlug(t, beta, "stable-app")
	if betaItem["latestVersion"] != "2.0.0-beta" || betaItem["channel"] != ChannelBeta {
		t.Fatalf("beta catalog item = %+v", betaItem)
	}
	if betaItem["downloadUrl"] != "/api/plugins/app-center/apps/stable-app/download?channel=beta&version=2.0.0-beta" {
		t.Fatalf("beta catalog downloadUrl = %v", betaItem["downloadUrl"])
	}
	onlyBeta := catalogItemBySlug(t, beta, "beta-only-app")
	if onlyBeta["latestVersion"] != "0.1.0" || onlyBeta["channel"] != ChannelBeta {
		t.Fatalf("beta-only catalog item = %+v", onlyBeta)
	}

	// beta=1 是 channel=beta 的等价别名。
	alias := responseData(t, request(t, svc, rt, http.MethodGet, "/catalog?beta=1", nil))
	if total := int(alias["total"].(float64)); total != 2 {
		t.Fatalf("beta alias total = %d, want 2", total)
	}
	// 显式非法通道 400。
	if rec := request(t, svc, rt, http.MethodGet, "/catalog?channel=nightly", nil); rec.Code != http.StatusBadRequest {
		t.Fatalf("invalid channel catalog = %d %s", rec.Code, rec.Body.String())
	}
}

// TestChannelDetailExposesBothChannels 覆盖详情页：latestVersion /
// latestBetaVersion 与各自的精确下载地址。
func TestChannelDetailExposesBothChannels(t *testing.T) {
	db := testDB(t)
	owner := testUser(t, db, "detail-owner", "member")
	svc := &service{cache: map[string]remoteCacheEntry{}}
	if err := svc.ensureSchema(db); err != nil {
		t.Fatal(err)
	}
	seedChannelApp(t, db, owner.ID, "detail-app",
		channelRelease("1.0.0", ChannelStable, "https://example.com/detail-1.0.0.zip"),
		channelRelease("1.1.0-beta", ChannelBeta, "https://example.com/detail-1.1.0-beta.zip"))
	seedChannelApp(t, db, owner.ID, "beta-detail-app",
		channelRelease("0.2.0", ChannelBeta, "https://example.com/beta-detail-0.2.0.zip"))
	rt := testRuntime(t, db, nil, ModeHub, defaultHubURL)

	detail := responseData(t, request(t, svc, rt, http.MethodGet, "/apps/detail-app", nil))["app"].(map[string]any)
	if detail["latestVersion"] != "1.0.0" || detail["latestBetaVersion"] != "1.1.0-beta" {
		t.Fatalf("detail channel summary = %+v", detail)
	}
	if detail["latestDownloadUrl"] != "/api/plugins/app-center/apps/detail-app/download?channel=stable&version=1.0.0" {
		t.Fatalf("detail latestDownloadUrl = %v", detail["latestDownloadUrl"])
	}
	if detail["latestBetaDownloadUrl"] != "/api/plugins/app-center/apps/detail-app/download?channel=beta&version=1.1.0-beta" {
		t.Fatalf("detail latestBetaDownloadUrl = %v", detail["latestBetaDownloadUrl"])
	}
	channels := map[string]string{}
	for _, raw := range detail["versions"].([]any) {
		release := raw.(map[string]any)
		channels[release["version"].(string)] = release["channel"].(string)
	}
	if channels["1.0.0"] != ChannelStable || channels["1.1.0-beta"] != ChannelBeta {
		t.Fatalf("detail version channels = %v", channels)
	}

	onlyBeta := responseData(t, request(t, svc, rt, http.MethodGet, "/apps/beta-detail-app", nil))["app"].(map[string]any)
	if onlyBeta["latestVersion"] != "" || onlyBeta["latestBetaVersion"] != "0.2.0" {
		t.Fatalf("beta-only detail = %+v", onlyBeta)
	}
	if onlyBeta["latestDownloadUrl"] != "" || onlyBeta["latestBetaDownloadUrl"] == "" {
		t.Fatalf("beta-only detail download = %+v", onlyBeta)
	}
}

// TestChannelDownloadResolvesChannel 覆盖下载：默认 stable latest，
// channel=beta 取 beta latest，version 是通道内的精确版本。
func TestChannelDownloadResolvesChannel(t *testing.T) {
	db := testDB(t)
	owner := testUser(t, db, "download-owner", "member")
	member := testUser(t, db, "download-reader", "member")
	svc := &service{cache: map[string]remoteCacheEntry{}}
	if err := svc.ensureSchema(db); err != nil {
		t.Fatal(err)
	}
	seedChannelApp(t, db, owner.ID, "download-app",
		channelRelease("1.0.0", ChannelStable, "https://example.com/download-1.0.0.zip"),
		channelRelease("2.0.0", ChannelBeta, "https://example.com/download-2.0.0-beta.zip"))
	seedChannelApp(t, db, owner.ID, "download-beta-only",
		channelRelease("0.1.0", ChannelBeta, "https://example.com/download-only-beta.zip"))
	rt := testRuntime(t, db, member, ModeHub, defaultHubURL)

	for _, tc := range []struct {
		query string
		want  string
	}{
		{"", "https://example.com/download-1.0.0.zip"},
		{"?channel=stable", "https://example.com/download-1.0.0.zip"},
		{"?channel=beta", "https://example.com/download-2.0.0-beta.zip"},
		{"?beta=1", "https://example.com/download-2.0.0-beta.zip"},
		{"?version=1.0.0", "https://example.com/download-1.0.0.zip"},
		{"?version=2.0.0&channel=beta", "https://example.com/download-2.0.0-beta.zip"},
	} {
		rec := request(t, svc, rt, http.MethodGet, "/apps/download-app/download"+tc.query, nil)
		if rec.Code != http.StatusFound || rec.Header().Get("Location") != tc.want {
			t.Fatalf("download %q = %d %s", tc.query, rec.Code, rec.Header().Get("Location"))
		}
	}
	// 显式 channel=stable 时保持严格：stable 下没有 2.0.0 → 404。
	if rec := request(t, svc, rt, http.MethodGet, "/apps/download-app/download?version=2.0.0&channel=stable", nil); rec.Code != http.StatusNotFound {
		t.Fatalf("pinned stable 2.0.0 download = %d %s", rec.Code, rec.Body.String())
	}
	// 旧客户端只带 version（不认识通道）：本通道找不到时回退另一通道，
	// 否则已上线的旧界面永远下不到测试版。
	rec := request(t, svc, rt, http.MethodGet, "/apps/download-app/download?version=2.0.0", nil)
	if rec.Code != http.StatusFound || rec.Header().Get("Location") != "https://example.com/download-2.0.0-beta.zip" {
		t.Fatalf("legacy version-only download = %d %s", rec.Code, rec.Header().Get("Location"))
	}
	if rec := request(t, svc, rt, http.MethodGet, "/apps/download-app/download?channel=nightly", nil); rec.Code != http.StatusBadRequest {
		t.Fatalf("invalid channel download = %d %s", rec.Code, rec.Body.String())
	}

	// 只有 beta 的应用：默认下载给出明确提示，channel=beta 可下载。
	rec = request(t, svc, rt, http.MethodGet, "/apps/download-beta-only/download", nil)
	if rec.Code != http.StatusNotFound || !strings.Contains(responseError(t, rec), "channel=beta") {
		t.Fatalf("beta-only default download = %d %s", rec.Code, rec.Body.String())
	}
	if rec := request(t, svc, rt, http.MethodGet, "/apps/download-beta-only/download?channel=beta", nil); rec.Code != http.StatusFound {
		t.Fatalf("beta-only beta download = %d %s", rec.Code, rec.Body.String())
	}
}

// TestChannelDownloadKeepsCompatibilityCheck 确认通道解析之后仍然走既有的
// tideVersionCompatible 校验（宿主 0.30.0 与 min=0.99.0 不兼容）。
func TestChannelDownloadKeepsCompatibilityCheck(t *testing.T) {
	db := testDB(t)
	owner := testUser(t, db, "compat-channel-owner", "member")
	member := testUser(t, db, "compat-channel-reader", "member")
	svc := &service{cache: map[string]remoteCacheEntry{}}
	if err := svc.ensureSchema(db); err != nil {
		t.Fatal(err)
	}
	beta := channelRelease("3.0.0", ChannelBeta, "https://example.com/compat-3.0.0.zip")
	beta.MinTideVersion = "0.99.0"
	seedChannelApp(t, db, owner.ID, "compat-channel-app",
		channelRelease("1.0.0", ChannelStable, "https://example.com/compat-1.0.0.zip"), beta)
	rt := testRuntime(t, db, member, ModeHub, defaultHubURL)

	if rec := request(t, svc, rt, http.MethodGet, "/apps/compat-channel-app/download?channel=beta", nil); rec.Code != http.StatusConflict {
		t.Fatalf("incompatible beta download = %d %s", rec.Code, rec.Body.String())
	}
	if rec := request(t, svc, rt, http.MethodGet, "/apps/compat-channel-app/download", nil); rec.Code != http.StatusFound {
		t.Fatalf("compatible stable download = %d %s", rec.Code, rec.Body.String())
	}
}

// TestChannelVersionReviewPublishesOnlyThatVersion 覆盖审核隔离：通过一个
// 版本只让该版本可下载，另一通道的最新版本与目录不受影响。
func TestChannelVersionReviewPublishesOnlyThatVersion(t *testing.T) {
	db := testDB(t)
	owner := testUser(t, db, "review-owner", "member")
	admin := testUser(t, db, "review-admin", "admin")
	svc := &service{cache: map[string]remoteCacheEntry{}}
	if err := svc.ensureSchema(db); err != nil {
		t.Fatal(err)
	}
	app := seedChannelApp(t, db, owner.ID, "review-app",
		channelRelease("1.0.0", ChannelStable, "https://example.com/review-1.0.0.zip"))
	pending := AppVersion{
		AppID: app.ID, Version: "1.1.0", Channel: ChannelBeta,
		DownloadURL: "https://example.com/review-1.1.0-beta.zip",
		SHA256:      strings.Repeat("e", 64), Changelog: "待审测试版。", Status: VersionPending,
	}
	if err := db.Create(&pending).Error; err != nil {
		t.Fatal(err)
	}
	adminRT := testRuntime(t, db, admin, ModeHub, defaultHubURL)
	publicRT := testRuntime(t, db, nil, ModeHub, defaultHubURL)

	// 待审 beta 不出现在任何目录与下载里。
	if catalog := responseData(t, request(t, svc, publicRT, http.MethodGet, "/catalog?channel=beta", nil)); int(catalog["total"].(float64)) != 0 {
		t.Fatalf("pending beta should stay hidden: %v", catalogSlugs(t, catalog))
	}

	responseData(t, request(t, svc, adminRT, http.MethodPut,
		fmt.Sprintf("/admin/apps/%d/versions/%d/review", app.ID, pending.ID), reviewRequest{Action: "approve"}))

	stable := responseData(t, request(t, svc, publicRT, http.MethodGet, "/catalog", nil))
	if item := catalogItemBySlug(t, stable, "review-app"); item["latestVersion"] != "1.0.0" {
		t.Fatalf("stable latest changed after beta review: %+v", item)
	}
	beta := responseData(t, request(t, svc, publicRT, http.MethodGet, "/catalog?channel=beta", nil))
	if item := catalogItemBySlug(t, beta, "review-app"); item["latestVersion"] != "1.1.0" {
		t.Fatalf("beta latest after review = %+v", item)
	}

	member := testUser(t, db, "review-reader", "member")
	memberRT := testRuntime(t, db, member, ModeHub, defaultHubURL)
	if rec := request(t, svc, memberRT, http.MethodGet, "/apps/review-app/download", nil); rec.Code != http.StatusFound ||
		rec.Header().Get("Location") != "https://example.com/review-1.0.0.zip" {
		t.Fatalf("stable download after beta review = %d %s", rec.Code, rec.Header().Get("Location"))
	}
	if rec := request(t, svc, memberRT, http.MethodGet, "/apps/review-app/download?channel=beta", nil); rec.Code != http.StatusFound ||
		rec.Header().Get("Location") != "https://example.com/review-1.1.0-beta.zip" {
		t.Fatalf("beta download after review = %d %s", rec.Code, rec.Header().Get("Location"))
	}
}

// legacyVersionTableDDL 是通道上线前的表结构（无 channel 列，只有
// (app_id, version) 唯一索引），用于验证真实升级路径。测试库固定是
// SQLite，所以可以直接用它的建表语法。price_coins 是历史付费字段，
// 模型已不再声明该列；有意保留在旧表 DDL 里，用来验证遗留列不会让
// AutoMigrate 报错，也不需要迁移删列。
var legacyVersionTableDDL = []string{
	`CREATE TABLE appcenter_apps (id integer PRIMARY KEY AUTOINCREMENT, owner_id integer NOT NULL, ` +
		`slug text NOT NULL, kind text NOT NULL, name text NOT NULL, summary text, description text, ` +
		`homepage text, repo_url text, license text, status text DEFAULT "draft", featured numeric, ` +
		`price_coins integer DEFAULT 0, downloads integer DEFAULT 0, review_note text, reviewed_by integer, ` +
		`reviewed_at datetime, published_at datetime, created_at datetime, updated_at datetime)`,
	`CREATE UNIQUE INDEX idx_appcenter_apps_slug ON appcenter_apps(slug)`,
	`CREATE TABLE appcenter_app_versions (id integer PRIMARY KEY AUTOINCREMENT, app_id integer NOT NULL, ` +
		`version text NOT NULL, min_tide_version text, max_tide_version text, download_url text NOT NULL, ` +
		`sha256 text NOT NULL, changelog text, status text DEFAULT "pending", review_note text, ` +
		`reviewed_by integer, reviewed_at datetime, published_at datetime, created_at datetime, updated_at datetime)`,
	`CREATE UNIQUE INDEX idx_appcenter_version ON appcenter_app_versions(app_id, version)`,
	`INSERT INTO appcenter_apps (owner_id, slug, kind, name, status, downloads, created_at, updated_at) ` +
		`VALUES (1, 'old-app', 'plugin', '旧应用', 'published', 0, '2026-01-01 00:00:00', '2026-01-01 00:00:00')`,
	`INSERT INTO appcenter_app_versions (app_id, version, download_url, sha256, status, created_at, updated_at) ` +
		`VALUES (1, '1.0.0', 'https://example.com/old.zip', 'aa', 'published', '2026-01-01 00:00:00', '2026-01-01 00:00:00')`,
}

// TestChannelSchemaUpgradeFromLegacyTable 覆盖真实升级路径：通道上线前的
// 表没有 channel 列，AutoMigrate 以 default:stable 补列，历史行落为
// stable；旧 (app_id, version) 唯一索引被删除，之后同版本号的 beta 才能写入。
func TestChannelSchemaUpgradeFromLegacyTable(t *testing.T) {
	db := testDB(t)
	for _, stmt := range legacyVersionTableDDL {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("准备旧表结构失败: %v", err)
		}
	}
	svc := &service{cache: map[string]remoteCacheEntry{}}
	if err := svc.ensureSchema(db); err != nil {
		t.Fatalf("升级旧表失败: %v", err)
	}

	var legacy AppVersion
	if err := db.Where("version = ?", "1.0.0").First(&legacy).Error; err != nil {
		t.Fatal(err)
	}
	if legacy.Channel != ChannelStable {
		t.Fatalf("历史行 channel = %q, want stable", legacy.Channel)
	}
	if db.Migrator().HasIndex(&AppVersion{}, legacyVersionIndex) {
		t.Fatal("旧唯一索引未被删除")
	}
	beta := channelRelease("1.0.0", ChannelBeta, "https://example.com/old-1.0.0-beta.zip")
	beta.AppID = legacy.AppID
	if err := db.Create(&beta).Error; err != nil {
		t.Fatalf("升级后同号 beta 版本仍被拒绝: %v", err)
	}

	// 升级后的目录把历史行当作 stable 的最新版本。
	rt := testRuntime(t, db, nil, ModeHub, defaultHubURL)
	catalog := responseData(t, request(t, svc, rt, http.MethodGet, "/catalog", nil))
	item := catalogItemBySlug(t, catalog, "old-app")
	if item["latestVersion"] != "1.0.0" || item["channel"] != ChannelStable {
		t.Fatalf("legacy catalog item = %+v", item)
	}
}

// TestChannelEmptyChannelTreatedAsStable 覆盖老数据读取：channel 为 NULL
// 或空串（AutoMigrate 之前的写入、手工导入的库）一律按 stable 解析，
// 目录、详情与下载都不受影响。
func TestChannelEmptyChannelTreatedAsStable(t *testing.T) {
	db := testDB(t)
	member := testUser(t, db, "legacy-reader", "member")
	svc := &service{cache: map[string]remoteCacheEntry{}}
	if err := svc.ensureSchema(db); err != nil {
		t.Fatal(err)
	}
	app := seedChannelApp(t, db, member.ID, "legacy-app",
		channelRelease("1.0.0", ChannelStable, "https://example.com/legacy-1.0.0.zip"),
		channelRelease("1.1.0", ChannelBeta, "https://example.com/legacy-1.1.0-beta.zip"))
	var stable AppVersion
	if err := db.Where("app_id = ? AND version = ?", app.ID, "1.0.0").First(&stable).Error; err != nil {
		t.Fatal(err)
	}
	rt := testRuntime(t, db, member, ModeHub, defaultHubURL)

	for _, legacy := range []any{nil, ""} {
		if err := db.Model(&AppVersion{}).Where("id = ?", stable.ID).UpdateColumn("channel", legacy).Error; err != nil {
			t.Fatal(err)
		}
		catalog := responseData(t, request(t, svc, rt, http.MethodGet, "/catalog", nil))
		item := catalogItemBySlug(t, catalog, "legacy-app")
		if item["latestVersion"] != "1.0.0" || item["channel"] != ChannelStable {
			t.Fatalf("legacy channel=%v catalog item = %+v", legacy, item)
		}
		detail := responseData(t, request(t, svc, rt, http.MethodGet, "/apps/legacy-app", nil))["app"].(map[string]any)
		if detail["latestVersion"] != "1.0.0" || detail["latestBetaVersion"] != "1.1.0" {
			t.Fatalf("legacy channel=%v detail = %+v", legacy, detail)
		}
		rec := request(t, svc, rt, http.MethodGet, "/apps/legacy-app/download", nil)
		if rec.Code != http.StatusFound || rec.Header().Get("Location") != "https://example.com/legacy-1.0.0.zip" {
			t.Fatalf("legacy channel=%v download = %d %s", legacy, rec.Code, rec.Header().Get("Location"))
		}
	}
}
