//go:build tidehub

package appcenter

import (
	"fmt"
	"net/http"
	"strings"

	"gorm.io/gorm"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/render"
	"github.com/hk0/tide/internal/store"
)

func (s *service) hubCatalog(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	settings := s.settings(runtime)
	if !isHub(settings) {
		// 路由始终挂载，只读模式下明确回 403，前端可提示「当前为只读模式」。
		plugin.Fail(w, http.StatusForbidden, readOnlyMessage)
		return
	}
	s.catalog(w, req, runtime)
}

func (s *service) hubAppDetail(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	settings := s.settings(runtime)
	if !isHub(settings) {
		plugin.Fail(w, http.StatusForbidden, readOnlyMessage)
		return
	}
	s.appDetail(w, req, runtime)
}

func (s *service) localCatalog(runtime *plugin.Context, kind, query, featured string, page, size int, settings plugin.Config) (*CatalogResponse, error) {
	db := s.DB(runtime)
	if db == nil {
		return nil, fmt.Errorf("应用中心暂不可用")
	}
	appsQuery := db.Where("status = ?", AppPublished).Preload("Owner")
	if kind != "" {
		appsQuery = appsQuery.Where("kind = ?", kind)
	}
	if query != "" {
		like := "%" + strings.ToLower(query) + "%"
		appsQuery = appsQuery.Where("LOWER(name) LIKE ? OR LOWER(summary) LIKE ? OR LOWER(slug) LIKE ?", like, like, like)
	}
	switch featured {
	case "1":
		appsQuery = appsQuery.Where("featured = ?", true)
	case "0":
		appsQuery = appsQuery.Where("featured = ?", false)
	}
	var apps []App
	if err := appsQuery.Order("featured desc, published_at desc, id desc").Find(&apps).Error; err != nil {
		return nil, fmt.Errorf("应用目录读取失败")
	}
	latest, err := s.latestVersions(db, apps)
	if err != nil {
		return nil, err
	}
	items := make([]CatalogItem, 0, len(apps))
	for _, app := range apps {
		release, ok := latest[app.ID]
		if !ok {
			continue
		}
		items = append(items, catalogItem(app, release))
	}
	total := len(items)
	start := (page - 1) * size
	if start > total {
		start = total
	}
	end := start + size
	if end > total {
		end = total
	}
	return &CatalogResponse{
		Items: items[start:end], Total: total, Page: page, Size: size,
		Mode: modeOf(settings), Hub: hubURL(settings),
	}, nil
}

func (s *service) localAppDetail(runtime *plugin.Context, slug string) (*AppDetail, error) {
	db := s.DB(runtime)
	if db == nil {
		return nil, fmt.Errorf("应用中心暂不可用")
	}
	var app App
	if err := db.Where("slug = ? AND status = ?", slug, AppPublished).Preload("Owner").First(&app).Error; err != nil {
		return nil, err
	}
	var versions []AppVersion
	if err := db.Where("app_id = ? AND status = ?", app.ID, VersionPublished).
		Order("published_at desc, created_at desc").Find(&versions).Error; err != nil {
		return nil, err
	}
	if len(versions) == 0 {
		return nil, fmt.Errorf("应用没有已发布版本")
	}
	out := AppDetail{
		Slug: app.Slug, Kind: app.Kind, Name: app.Name, Summary: app.Summary,
		Description: app.Description, DescriptionHTML: render.New().HTML(app.Description),
		Homepage: app.Homepage, RepoURL: app.RepoURL,
		License: app.License, OwnerName: displayName(app.Owner), Downloads: app.Downloads,
		Featured: app.Featured, PriceCoins: app.PriceCoins, PublishedAt: app.PublishedAt,
		Versions: make([]CatalogVersion, 0, len(versions)),
	}
	for _, release := range versions {
		out.Versions = append(out.Versions, catalogVersion(app.Slug, release))
	}
	return &out, nil
}

func (s *service) latestVersions(db *gorm.DB, apps []App) (map[uint]AppVersion, error) {
	out := map[uint]AppVersion{}
	if len(apps) == 0 {
		return out, nil
	}
	ids := make([]uint, 0, len(apps))
	for _, app := range apps {
		ids = append(ids, app.ID)
	}
	var versions []AppVersion
	if err := db.Where("app_id IN ? AND status = ?", ids, VersionPublished).
		Order("published_at desc, created_at desc").Find(&versions).Error; err != nil {
		return nil, fmt.Errorf("应用版本读取失败")
	}
	for _, release := range versions {
		if _, exists := out[release.AppID]; !exists {
			out[release.AppID] = release
		}
	}
	return out, nil
}

func catalogItem(app App, release AppVersion) CatalogItem {
	return CatalogItem{
		Slug: app.Slug, Kind: app.Kind, Name: app.Name, Summary: app.Summary,
		Homepage: app.Homepage, RepoURL: app.RepoURL, License: app.License,
		OwnerName: displayName(app.Owner), LatestVersion: release.Version,
		MinTideVersion: release.MinTideVersion, MaxTideVersion: release.MaxTideVersion,
		DownloadURL: downloadPath(app.Slug, release.Version), SHA256: release.SHA256,
		Downloads: app.Downloads, Featured: app.Featured, PriceCoins: app.PriceCoins, PublishedAt: app.PublishedAt,
	}
}

func catalogVersion(slug string, release AppVersion) CatalogVersion {
	return CatalogVersion{
		Version: release.Version, MinTideVersion: release.MinTideVersion,
		MaxTideVersion: release.MaxTideVersion, DownloadURL: downloadPath(slug, release.Version),
		SHA256: release.SHA256, Changelog: release.Changelog, PublishedAt: release.PublishedAt,
	}
}

func downloadPath(slug, version string) string {
	return "/api/plugins/app-center/apps/" + slug + "/download?version=" + version
}

func displayName(user *store.User) string {
	if user == nil {
		return "未知作者"
	}
	if strings.TrimSpace(user.Nickname) != "" {
		return user.Nickname
	}
	if strings.TrimSpace(user.Username) != "" {
		return user.Username
	}
	return "未知作者"
}

// hubDownload 是官方 Hub 的下载出口：要求登录、校验购买与版本兼容性后
// 跳到发布者填写的 HTTPS 地址。客户端构建不包含这段逻辑，只会 302 到 Hub。
func (s *service) hubDownload(w http.ResponseWriter, req *http.Request, runtime *plugin.Context, slug string, _ plugin.Config) {
	if runtime == nil || runtime.User == nil {
		plugin.Fail(w, http.StatusUnauthorized, "登录后才能下载")
		return
	}

	db, err := s.database(runtime)
	if err != nil {
		plugin.Fail(w, http.StatusServiceUnavailable, "应用中心暂不可用")
		return
	}
	var app App
	if err := db.Where("slug = ? AND status = ?", slug, AppPublished).First(&app).Error; err != nil {
		plugin.Fail(w, http.StatusNotFound, "应用不存在")
		return
	}
	if !s.purchasedFor(runtime, &app) {
		plugin.Fail(w, http.StatusPaymentRequired, "请先购买该应用")
		return
	}
	version := strings.TrimSpace(req.URL.Query().Get("version"))
	var release AppVersion
	query := db.Where("app_id = ? AND status = ?", app.ID, VersionPublished)
	if version != "" {
		query = query.Where("version = ?", version)
	}
	if err := query.Order("published_at desc, created_at desc").First(&release).Error; err != nil {
		plugin.Fail(w, http.StatusNotFound, "下载版本不可用")
		return
	}
	if !validHTTPS(release.DownloadURL) {
		plugin.Fail(w, http.StatusNotFound, "下载地址不可用")
		return
	}
	if !tideVersionCompatible(hostVersion(runtime), release.MinTideVersion, release.MaxTideVersion) {
		plugin.Fail(w, http.StatusConflict, "该版本与当前 Tide 版本不兼容")
		return
	}
	_ = db.Model(&App{}).Where("id = ?", app.ID).UpdateColumn("downloads", gorm.Expr("downloads + ?", 1)).Error
	w.Header().Set("Cache-Control", "no-store")
	http.Redirect(w, req, release.DownloadURL, http.StatusFound)
}
