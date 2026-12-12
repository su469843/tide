package appcenter

import (
	"fmt"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/render"
	"github.com/hk0/tide/internal/store"
)

type viewerMeta struct {
	ID              uint   `json:"id"`
	Nickname        string `json:"nickname"`
	DeveloperStatus string `json:"developerStatus,omitempty"`
	CanManage       bool   `json:"canManage"`
	CanReview       bool   `json:"canReview"`
	CanPublish      bool   `json:"canPublish"`
}

func (s *service) meta(w http.ResponseWriter, runtime *plugin.Context) {
	settings := s.settings(runtime)
	out := map[string]any{
		"mode":       modeOf(settings),
		"hubUrl":     hubURL(settings),
		"hub":        isHub(settings),
		"viewer":     nil,
		"categories": []string{KindPlugin, KindTheme},
	}
	user := currentUser(runtime)
	if user != nil {
		hub := isHub(settings)
		viewer := viewerMeta{
			ID: user.ID, Nickname: user.Nickname,
			CanManage: hub && hasPermission(user, store.PermApps),
			CanReview: hub && hasPermission(user, store.PermAppsReview),
		}
		var developer Developer
		if s.DB(runtime).Where("user_id = ?", user.ID).First(&developer).Error == nil {
			viewer.DeveloperStatus = developer.Status
			viewer.CanPublish = isHub(settings) && developer.Status == DeveloperApproved
		}
		out["viewer"] = viewer
	}
	if viewerCanManage(runtime) {
		out["runtime"] = s.capabilities(runtime)
	}
	plugin.OK(w, out)
}

func (s *service) catalog(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	settings := s.settings(runtime)
	kind := strings.ToLower(strings.TrimSpace(req.URL.Query().Get("kind")))
	if kind != "" && !IsKind(kind) {
		plugin.Fail(w, http.StatusBadRequest, "应用类型无效")
		return
	}
	page, size := normalizePage(
		queryInt(req.URL.Query().Get("page"), 1, 1, 100000),
		queryInt(req.URL.Query().Get("size"), 24, 1, 48),
	)
	query := text(req.URL.Query().Get("q"), 80)
	featured := ""
	switch strings.TrimSpace(req.URL.Query().Get("featured")) {
	case "1":
		featured = "1"
	case "0":
		featured = "0"
	}

	var (
		result *CatalogResponse
		err    error
	)
	if isHub(settings) {
		result, err = s.localCatalog(runtime, kind, query, featured, page, size, settings)
	} else {
		result, err = s.remoteCatalog(runtime, settings, kind, query, featured, page, size)
	}
	if err != nil {
		plugin.Fail(w, http.StatusServiceUnavailable, err.Error())
		return
	}
	if viewerCanManage(runtime) {
		s.enrichCatalog(runtime, result)
	}
	plugin.OK(w, result)
}

func (s *service) appDetail(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	settings := s.settings(runtime)
	slug := strings.TrimSpace(chi.URLParam(req, "slug"))
	if !validSlug(slug) {
		plugin.Fail(w, http.StatusNotFound, "应用不存在")
		return
	}
	var (
		detail *AppDetail
		err    error
	)
	if isHub(settings) {
		detail, err = s.localAppDetail(runtime, slug)
	} else {
		detail, err = s.remoteApp(runtime, settings, slug)
	}
	if err != nil {
		plugin.Fail(w, http.StatusNotFound, "应用不存在")
		return
	}
	if viewerCanManage(runtime) {
		s.enrichDetail(runtime, detail)
	}
	purchased := detail.PriceCoins <= 0
	if isHub(settings) && runtime != nil && runtime.DB != nil {
		var app App
		if err := s.DB(runtime).Where("slug = ?", slug).First(&app).Error; err == nil {
			purchased = s.purchasedFor(runtime, &app)
		}
	}
	plugin.OK(w, map[string]any{"app": detail, "mode": modeOf(settings), "hubUrl": hubURL(settings), "purchased": purchased})
}

func (s *service) download(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	settings := s.settings(runtime)
	slug := strings.TrimSpace(chi.URLParam(req, "slug"))
	if !validSlug(slug) {
		plugin.Fail(w, http.StatusNotFound, "应用不存在")
		return
	}
	if !isHub(settings) {
		hub := s.resolveHub(runtime, settings)
		target := hub + "/api/plugins/app-center/apps/" + slug + "/download"
		if version := strings.TrimSpace(req.URL.Query().Get("version")); version != "" {
			target += "?version=" + version
		}
		http.Redirect(w, req, target, http.StatusFound)
		return
	}

	// The official Hub requires a signed-in member to download; self-hosted
	// client instances keep the open redirect behavior above.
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
	if !tideVersionCompatible(release.MinTideVersion, release.MaxTideVersion) {
		plugin.Fail(w, http.StatusConflict, "该版本与当前 Tide 版本不兼容")
		return
	}
	_ = db.Model(&App{}).Where("id = ?", app.ID).UpdateColumn("downloads", gorm.Expr("downloads + ?", 1)).Error
	w.Header().Set("Cache-Control", "no-store")
	http.Redirect(w, req, release.DownloadURL, http.StatusFound)
}

func (s *service) hubCatalog(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	settings := s.settings(runtime)
	if !isHub(settings) {
		plugin.Fail(w, http.StatusNotFound, "接口不存在")
		return
	}
	s.catalog(w, req, runtime)
}

func (s *service) hubAppDetail(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	settings := s.settings(runtime)
	if !isHub(settings) {
		plugin.Fail(w, http.StatusNotFound, "接口不存在")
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

func (s *service) DB(runtime *plugin.Context) *gorm.DB {
	if runtime == nil {
		return nil
	}
	return runtime.DB
}
