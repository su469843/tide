package appcenter

import (
	"net/http"
	"net/url"
	"strings"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/plugin"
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
		"edition":    Edition,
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
	// 通道默认 stable；beta=1 是 channel=beta 的等价别名。
	channel, ok := queryChannel(req)
	if !ok {
		plugin.Fail(w, http.StatusBadRequest, "版本通道无效")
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
		result, err = s.localCatalog(runtime, kind, channel, query, featured, page, size, settings)
	} else {
		result, err = s.remoteCatalog(runtime, settings, kind, channel, query, featured, page, size)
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
		// 只读实例把版本/通道参数原样转发给 Hub，由 Hub 统一解析 latest。
		target := hub + "/api/plugins/app-center/apps/" + slug + "/download" + downloadQuery(req)
		http.Redirect(w, req, target, http.StatusFound)
		return
	}
	s.hubDownload(w, req, runtime, slug, settings)
}

// downloadQuery 复制下载接口的版本定位参数（version / channel / beta），
// 只读实例转发时不能丢 channel，否则 beta 版本会被解析成 stable。
func downloadQuery(req *http.Request) string {
	values := url.Values{}
	for _, key := range []string{"version", "channel", "beta"} {
		if value := strings.TrimSpace(req.URL.Query().Get(key)); value != "" {
			values.Set(key, value)
		}
	}
	if len(values) == 0 {
		return ""
	}
	return "?" + values.Encode()
}

func (s *service) DB(runtime *plugin.Context) *gorm.DB {
	if runtime == nil {
		return nil
	}
	return runtime.DB
}
