//go:build tidehub

package appcenter

import (
	"fmt"
	"net/http"
	"net/url"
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

// localCatalog 按通道生成官方目录。默认（stable）只列有已发布稳定版的
// 应用，channel=beta 只列有已发布测试版的应用；条目里的 latestVersion
// 是「当前通道的最新版本」，channel 字段标明它是哪个通道，latestBetaVersion
// 另外报告该应用是否有测试版（可选升级入口）。
func (s *service) localCatalog(runtime *plugin.Context, kind, channel, query, featured string, page, size int, settings plugin.Config) (*CatalogResponse, error) {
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
	latest, err := s.publishedVersions(db, apps)
	if err != nil {
		return nil, err
	}
	items := make([]CatalogItem, 0, len(apps))
	for _, app := range apps {
		lattices := latest[app.ID]
		release := lattices.pick(channel)
		if release == nil {
			// 该通道没有已发布版本（例如只有 beta 的应用不进默认目录）。
			continue
		}
		items = append(items, catalogItem(app, *release, lattices))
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
	// 详情同时暴露两个通道的最新版本与各自的精确下载地址；只有 beta 的
	// 应用 latestVersion 为空，latestBetaVersion 有值。
	lattices := latestByChannel(versions)
	if lattices.Stable != nil {
		out.LatestVersion = lattices.Stable.Version
		out.LatestDownloadURL = downloadPath(app.Slug, ChannelStable, lattices.Stable.Version)
	}
	if lattices.Beta != nil {
		out.LatestBetaVersion = lattices.Beta.Version
		out.LatestBetaDownloadURL = downloadPath(app.Slug, ChannelBeta, lattices.Beta.Version)
	}
	for _, release := range versions {
		out.Versions = append(out.Versions, catalogVersion(app.Slug, release))
	}
	return &out, nil
}

// publishedVersions 批量读取目录内应用的已发布版本，并按通道各取最新一条，
// 避免每个应用单独查库。
func (s *service) publishedVersions(db *gorm.DB, apps []App) (map[uint]channelLatest, error) {
	out := map[uint]channelLatest{}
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
	grouped := make(map[uint][]AppVersion, len(apps))
	for _, release := range versions {
		grouped[release.AppID] = append(grouped[release.AppID], release)
	}
	for appID, list := range grouped {
		out[appID] = latestByChannel(list)
	}
	return out, nil
}

func catalogItem(app App, release AppVersion, lattices channelLatest) CatalogItem {
	item := CatalogItem{
		Slug: app.Slug, Kind: app.Kind, Name: app.Name, Summary: app.Summary,
		Homepage: app.Homepage, RepoURL: app.RepoURL, License: app.License,
		OwnerName: displayName(app.Owner), Channel: normalizeChannel(release.Channel),
		LatestVersion:  release.Version,
		MinTideVersion: release.MinTideVersion, MaxTideVersion: release.MaxTideVersion,
		DownloadURL: downloadPath(app.Slug, release.Channel, release.Version), SHA256: release.SHA256,
		Downloads: app.Downloads, Featured: app.Featured, PriceCoins: app.PriceCoins, PublishedAt: app.PublishedAt,
	}
	if lattices.Beta != nil {
		item.LatestBetaVersion = lattices.Beta.Version
	}
	return item
}

func catalogVersion(slug string, release AppVersion) CatalogVersion {
	return CatalogVersion{
		Version: release.Version, Channel: normalizeChannel(release.Channel),
		MinTideVersion: release.MinTideVersion,
		MaxTideVersion: release.MaxTideVersion, DownloadURL: downloadPath(slug, release.Channel, release.Version),
		SHA256: release.SHA256, Changelog: release.Changelog, PublishedAt: release.PublishedAt,
	}
}

// downloadPath 生成带通道的精确下载地址。同一版本号可能同时存在于 stable
// 与 beta，只带 version 会解析到错误的行，所以通道必须一起带上。
func downloadPath(slug, channel, version string) string {
	values := url.Values{}
	values.Set("channel", normalizeChannel(channel))
	values.Set("version", version)
	return "/api/plugins/app-center/apps/" + slug + "/download?" + values.Encode()
}

// hasPublishedChannel 判断应用在指定通道是否已有已发布版本，用于给出
// 「只有测试版」时的明确下载提示。
func (s *service) hasPublishedChannel(db *gorm.DB, appID uint, channel string) bool {
	var count int64
	channelScope(db.Model(&AppVersion{}).Where("app_id = ? AND status = ?", appID, VersionPublished), channel).
		Count(&count)
	return count > 0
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
	// 通道默认 stable，beta=1 等价于 channel=beta。version 先在本通道内精确
	// 匹配；只有请求未显式带通道时，才回退到另一通道的同号版本（见下）。
	channel, ok := queryChannel(req)
	if !ok {
		plugin.Fail(w, http.StatusBadRequest, "版本通道无效")
		return
	}
	version := strings.TrimSpace(req.URL.Query().Get("version"))
	var release AppVersion
	query := channelScope(db.Where("app_id = ? AND status = ?", app.ID, VersionPublished), channel)
	if version != "" {
		query = query.Where("version = ?", version)
	}
	err = query.Order("published_at desc, created_at desc").First(&release).Error
	if err != nil && version != "" && channel == ChannelStable && !channelExplicit(req) {
		// 旧客户端只带 version（不认识通道）：本通道找不到时回退到另一
		// 通道的同号版本。显式带 channel 的请求保持严格，避免歧义。
		query = channelScope(db.Where("app_id = ? AND status = ?", app.ID, VersionPublished), ChannelBeta).
			Where("version = ?", version)
		err = query.Order("published_at desc, created_at desc").First(&release).Error
	}
	if err != nil {
		if version == "" && channel == ChannelStable && s.hasPublishedChannel(db, app.ID, ChannelBeta) {
			plugin.Fail(w, http.StatusNotFound, "该应用暂无稳定版，请用 channel=beta 下载测试版")
			return
		}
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
