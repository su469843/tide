// Package appcenter implements Tide's official application center as a
// compiled system plugin. Hub instances publish and review community themes
// and plugins; client instances only browse and download the official catalog.
package appcenter

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

const (
	ID             = "app-center"
	Version        = "0.13.6"
	NavigationPath = "/apps"

	ConfigMode              = "mode"
	ConfigHubURL            = "hubUrl"
	ConfigCacheMinutes      = "cacheMinutes"
	ConfigCommissionPercent = "commissionPercent"

	defaultHubURL            = "https://bbs.hk0.cc"
	defaultCacheMinutes      = 10
	defaultCommissionPercent = 20
)

type service struct {
	mu         sync.Mutex
	migratedDB *gorm.DB
	cacheMu    sync.Mutex
	cache      map[string]remoteCacheEntry

	discoveryMu   sync.Mutex
	discoveredHub string
	discoveryNext time.Time
}

// New constructs the official app-center system plugin.
func New() plugin.Plugin {
	svc := &service{cache: map[string]remoteCacheEntry{}}
	return plugin.Plugin{
		Definition: plugin.Definition{
			ID:          ID,
			Name:        "应用中心",
			Version:     Version,
			Description: "浏览、下载、发布和审核 Tide 的主题与插件。官方站点负责认证与审核，自建实例只读官方目录。",
			Official:    true,
			System:      true,
			Defaults: plugin.Config{
				ConfigMode:              ModeClient,
				ConfigHubURL:            defaultHubURL,
				ConfigCacheMinutes:      defaultCacheMinutes,
				ConfigCommissionPercent: defaultCommissionPercent,
			},
			Navigation: &plugin.Navigation{
				Label: "应用中心",
				Path:  NavigationPath,
			},
		},
		Routes:          svc.routes,
		NormalizeConfig: normalizeConfig,
	}
}

// Register explicitly adds the compiled official plugin to a registry.
func Register(registry *plugin.Registry) error {
	return registry.Register(New())
}

func (s *service) routes(runtime *plugin.Context) http.Handler {
	r := chi.NewRouter()
	r.Use(func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
			if runtime == nil || runtime.DB == nil {
				plugin.Fail(w, http.StatusServiceUnavailable, "应用中心暂不可用")
				return
			}
			if err := s.ensureSchema(runtime.DB); err != nil {
				if runtime.Log != nil {
					runtime.Log.Error("app-center schema", "error", err)
				}
				plugin.Fail(w, http.StatusServiceUnavailable, "应用中心数据库初始化失败")
				return
			}
			next.ServeHTTP(w, req)
		})
	})

	r.Get("/meta", func(w http.ResponseWriter, req *http.Request) { s.meta(w, runtime) })
	r.Get("/catalog", func(w http.ResponseWriter, req *http.Request) { s.catalog(w, req, runtime) })
	r.Get("/apps/{slug}", func(w http.ResponseWriter, req *http.Request) { s.appDetail(w, req, runtime) })
	r.Get("/apps/{slug}/download", func(w http.ResponseWriter, req *http.Request) { s.download(w, req, runtime) })
	r.Post("/apps/{slug}/install", s.manageOnly(runtime, func(w http.ResponseWriter, req *http.Request) { s.installApp(w, req, runtime, true) }))
	r.Post("/apps/{slug}/uninstall", s.manageOnly(runtime, func(w http.ResponseWriter, req *http.Request) { s.installApp(w, req, runtime, false) }))
	r.Get("/me", s.memberOnly(runtime, func(w http.ResponseWriter, req *http.Request) { s.me(w, req, runtime) }))
	r.Get("/me/apps", s.memberOnly(runtime, func(w http.ResponseWriter, req *http.Request) { s.myApps(w, req, runtime) }))

	// 发布、审核、分发设置与 Hub 目录接口只属于官方站点。客户端实例不挂载
	// 这些路由，请求直接 404，而不是先暴露接口再返回 403。
	if isHub(s.settings(runtime)) {
		s.mountHubRoutes(r, runtime)
	}

	return r
}

// mountHubRoutes 注册官方 Hub 专属的发布、审核与分发路由。
func (s *service) mountHubRoutes(r chi.Router, runtime *plugin.Context) {
	r.With(s.memberWriteOnly(runtime)).Post("/apps/{slug}/purchase", func(w http.ResponseWriter, req *http.Request) { s.purchase(w, req, runtime) })
	r.Get("/hub/catalog", func(w http.ResponseWriter, req *http.Request) { s.hubCatalog(w, req, runtime) })
	r.Get("/hub/apps/{slug}", func(w http.ResponseWriter, req *http.Request) { s.hubAppDetail(w, req, runtime) })

	r.With(s.memberWriteOnly(runtime)).Post("/developers/apply", func(w http.ResponseWriter, req *http.Request) { s.applyDeveloper(w, req, runtime) })
	r.With(s.memberWriteOnly(runtime)).Post("/apps", func(w http.ResponseWriter, req *http.Request) { s.createApp(w, req, runtime) })
	r.With(s.memberWriteOnly(runtime)).Put("/apps/{id}", func(w http.ResponseWriter, req *http.Request) { s.updateApp(w, req, runtime) })
	r.With(s.memberWriteOnly(runtime)).Post("/apps/{id}/versions", func(w http.ResponseWriter, req *http.Request) { s.createVersion(w, req, runtime) })
	r.With(s.memberWriteOnly(runtime)).Post("/apps/{id}/submit", func(w http.ResponseWriter, req *http.Request) { s.submitApp(w, req, runtime) })
	r.With(s.memberWriteOnly(runtime)).Post("/apps/{id}/archive", func(w http.ResponseWriter, req *http.Request) { s.archiveApp(w, req, runtime) })

	r.Route("/admin", func(admin chi.Router) {
		admin.Use(func(next http.Handler) http.Handler {
			return http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
				if !isHub(s.settings(runtime)) {
					plugin.Fail(w, http.StatusForbidden, "当前实例为只读应用目录")
					return
				}
				if !hasAny(runtime.User, store.PermApps, store.PermAppsReview) {
					plugin.Fail(w, http.StatusForbidden, "缺少所需权限")
					return
				}
				next.ServeHTTP(w, req)
			})
		})
		admin.Get("/overview", func(w http.ResponseWriter, req *http.Request) { s.adminOverview(w, req, runtime) })
		admin.With(s.requirePermission(runtime, store.PermApps)).Get("/extensions", func(w http.ResponseWriter, req *http.Request) { s.adminExtensions(w, req, runtime) })
		admin.With(s.requirePermission(runtime, store.PermApps)).Put("/extensions/{id}", func(w http.ResponseWriter, req *http.Request) { s.adminUpdateExtension(w, req, runtime) })
		admin.With(s.requirePermission(runtime, store.PermApps)).Get("/settings", func(w http.ResponseWriter, req *http.Request) { s.adminSettings(w, req, runtime) })
		admin.With(s.requirePermission(runtime, store.PermApps)).Put("/settings", func(w http.ResponseWriter, req *http.Request) { s.adminUpdateSettings(w, req, runtime) })
		admin.With(s.requirePermission(runtime, store.PermAppsReview)).Get("/developers", func(w http.ResponseWriter, req *http.Request) { s.adminDevelopers(w, req, runtime) })
		admin.With(s.requirePermission(runtime, store.PermAppsReview)).Put("/developers/{id}", func(w http.ResponseWriter, req *http.Request) { s.adminReviewDeveloper(w, req, runtime) })
		admin.With(s.requirePermission(runtime, store.PermAppsReview)).Get("/apps", func(w http.ResponseWriter, req *http.Request) { s.adminApps(w, req, runtime) })
		admin.With(s.requirePermission(runtime, store.PermAppsReview)).Put("/apps/{id}", func(w http.ResponseWriter, req *http.Request) { s.adminUpdateApp(w, req, runtime) })
		admin.With(s.requirePermission(runtime, store.PermAppsReview)).Put("/apps/{id}/review", func(w http.ResponseWriter, req *http.Request) { s.adminReviewApp(w, req, runtime) })
		admin.With(s.requirePermission(runtime, store.PermAppsReview)).Put("/apps/{id}/versions/{versionId}/review", func(w http.ResponseWriter, req *http.Request) { s.adminReviewVersion(w, req, runtime) })
		admin.With(s.requirePermission(runtime, store.PermAppsReview)).Put("/apps/{id}/versions/{versionId}/archive", func(w http.ResponseWriter, req *http.Request) { s.adminArchiveVersion(w, req, runtime) })
	})
}

func (s *service) ensureSchema(db *gorm.DB) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.migratedDB == db {
		return nil
	}
	if err := db.AutoMigrate(&Developer{}, &App{}, &AppVersion{}, &AppPurchase{}); err != nil {
		return err
	}
	s.migratedDB = db
	return nil
}

func (s *service) database(runtime *plugin.Context) (*gorm.DB, error) {
	if runtime == nil || runtime.DB == nil {
		return nil, fmt.Errorf("database unavailable")
	}
	if err := s.ensureSchema(runtime.DB); err != nil {
		return nil, err
	}
	return runtime.DB, nil
}

func (s *service) settings(runtime *plugin.Context) plugin.Config {
	if runtime == nil || runtime.Settings == nil {
		return plugin.Config{ConfigMode: ModeClient, ConfigHubURL: defaultHubURL, ConfigCacheMinutes: defaultCacheMinutes}
	}
	settings, err := normalizeConfig(runtime.Settings)
	if err != nil {
		return plugin.Config{ConfigMode: ModeClient, ConfigHubURL: defaultHubURL, ConfigCacheMinutes: defaultCacheMinutes}
	}
	return settings
}

func normalizeConfig(raw plugin.Config) (plugin.Config, error) {
	mode := ModeClient
	if value, ok := raw[ConfigMode].(string); ok && strings.TrimSpace(value) != "" {
		mode = strings.ToLower(strings.TrimSpace(value))
	}
	if mode != ModeClient && mode != ModeHub {
		return nil, fmt.Errorf("mode must be client or hub")
	}

	hubURL := defaultHubURL
	if value, ok := raw[ConfigHubURL].(string); ok && strings.TrimSpace(value) != "" {
		hubURL = strings.TrimRight(strings.TrimSpace(value), "/")
	}
	if !validHTTPS(hubURL) {
		return nil, fmt.Errorf("hubUrl must be an HTTPS URL")
	}

	cacheMinutes := defaultCacheMinutes
	if value, ok := raw[ConfigCacheMinutes]; ok {
		parsed, err := intValue(value)
		if err != nil || parsed < 1 || parsed > 1440 {
			return nil, fmt.Errorf("cacheMinutes must be an integer from 1 to 1440")
		}
		cacheMinutes = parsed
	}

	commission := defaultCommissionPercent
	if value, ok := raw[ConfigCommissionPercent]; ok {
		parsed, err := intValue(value)
		if err != nil || parsed < 0 || parsed > 50 {
			return nil, fmt.Errorf("commissionPercent must be an integer from 0 to 50")
		}
		commission = parsed
	}

	return plugin.Config{
		ConfigMode:              mode,
		ConfigHubURL:            hubURL,
		ConfigCacheMinutes:      cacheMinutes,
		ConfigCommissionPercent: commission,
	}, nil
}

// commissionPercent returns the configured platform cut for paid downloads,
// clamped to a sane range.
func commissionPercent(settings plugin.Config) int {
	value, ok := settings[ConfigCommissionPercent]
	if !ok {
		return defaultCommissionPercent
	}
	parsed, err := intValue(value)
	if err != nil || parsed < 0 {
		return defaultCommissionPercent
	}
	if parsed > 50 {
		parsed = 50
	}
	return parsed
}

func intValue(value any) (int, error) {
	switch typed := value.(type) {
	case int:
		return typed, nil
	case int32:
		return int(typed), nil
	case int64:
		return int(typed), nil
	case uint:
		return int(typed), nil
	case uint32:
		return int(typed), nil
	case uint64:
		return int(typed), nil
	case float64:
		return int(typed), nil
	case json.Number:
		parsed, err := typed.Int64()
		return int(parsed), err
	default:
		return 0, fmt.Errorf("not an integer")
	}
}

func (s *service) memberOnly(runtime *plugin.Context, next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if currentUser(runtime) != nil {
			next(w, r)
			return
		}
		plugin.Fail(w, http.StatusUnauthorized, "请先登录")
	}
}

func (s *service) memberWriteOnly(runtime *plugin.Context) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
			if !isHub(s.settings(runtime)) {
				plugin.Fail(w, http.StatusForbidden, "当前实例为只读应用目录")
				return
			}
			if currentUser(runtime) == nil {
				plugin.Fail(w, http.StatusUnauthorized, "请先登录")
				return
			}
			next.ServeHTTP(w, req)
		})
	}
}

func (s *service) requirePermission(runtime *plugin.Context, perm string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if !hasPermission(currentUser(runtime), perm) {
				plugin.Fail(w, http.StatusForbidden, "缺少所需权限")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func hasPermission(user *store.User, perm string) bool {
	return user != nil && user.HasPermission(perm)
}

func hasAny(user *store.User, perms ...string) bool {
	for _, perm := range perms {
		if hasPermission(user, perm) {
			return true
		}
	}
	return false
}

func modeOf(settings plugin.Config) string {
	if value, ok := settings[ConfigMode].(string); ok && value != "" {
		return value
	}
	return ModeClient
}

func isHub(settings plugin.Config) bool {
	return modeOf(settings) == ModeHub
}

func hubURL(settings plugin.Config) string {
	value, _ := settings[ConfigHubURL].(string)
	return strings.TrimRight(value, "/")
}

func cacheMinutes(settings plugin.Config) int {
	value, err := intValue(settings[ConfigCacheMinutes])
	if err != nil || value < 1 {
		return defaultCacheMinutes
	}
	return value
}

func currentUser(runtime *plugin.Context) *store.User {
	if runtime == nil {
		return nil
	}
	return runtime.User
}

func trackAudit(db *gorm.DB, actorID uint, action, targetType string, targetID uint, detail string) {
	if db == nil {
		return
	}
	_ = db.Create(&store.AuditLog{
		ActorID: actorID, Action: action, TargetType: targetType,
		TargetID: targetID, Detail: text(detail, 500),
	}).Error
}
