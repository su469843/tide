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
	Version        = "0.14.0"
	NavigationPath = "/apps"

	ConfigMode              = "mode"
	ConfigHubURL            = "hubUrl"
	ConfigCacheMinutes      = "cacheMinutes"
	ConfigCommissionPercent = "commissionPercent"

	// readOnlyMessage 是实例运行在只读（client）模式时拒绝 Hub 专属写操作的
	// 统一错误文案。路由仍然存在，返回 403 而不是 404，前端据此区分
	// 「不支持」与「路由不存在」。
	readOnlyMessage = "当前为只读模式"

	defaultHubURL            = "https://bbs.hk0.cc"
	defaultCacheMinutes      = 10
	defaultCommissionPercent = 20
)

type service struct {
	mu         sync.Mutex
	migratedDB *gorm.DB
	cacheMu    sync.Mutex
	cache      map[string]remoteCacheEntry
	// client 仅供测试注入（httptest 的 TLS 证书）；为 nil 时按默认超时新建。
	client *http.Client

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

	// 发布、审核、分发设置与 Hub 目录接口始终挂载：mode 只是运行期配置，
	// 若按 mode 决定是否挂载，管理员把实例切成 client 后就再也访问不到
	// /admin/settings 改回 hub。只读限制改在 handler 内部判断并返回 403。
	// 客户端构建（无 tidehub 标签）里这些实现不存在，路由也一并缺席。
	s.mountHubRoutes(r, runtime)

	return r
}

// HubRuntime 报告给定配置在当前构建下是否按官方 Hub 运行。客户端构建恒为
// false，供宿主（如前台导航）与应用中心保持同一套边界判断。
func HubRuntime(cfg plugin.Config) bool { return isHub(cfg) }

func (s *service) ensureSchema(db *gorm.DB) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.migratedDB == db {
		return nil
	}
	if err := db.AutoMigrate(&Developer{}, &App{}, &AppVersion{}, &AppPurchase{}); err != nil {
		return err
	}
	// AutoMigrate 只负责加列与建索引，通道相关的收尾（旧唯一索引、历史
	// 空值回填）在 upgradeChannelSchema 里完成。
	if err := upgradeChannelSchema(db); err != nil {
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
		ActorID: store.PtrUint(actorID), Action: action, TargetType: targetType,
		TargetID: targetID, Detail: text(detail, 500),
	}).Error
}

// notifyPublisher 给应用/认证的发布者投递一条站内通知（审核结果等），
// 由前台通知中心统一展示。ActorID 记为审核人，便于追溯；target 为跳转路径。
func notifyPublisher(db *gorm.DB, userID, actorID uint, typ, title, body, target string) {
	if db == nil || userID == 0 {
		return
	}
	_ = db.Create(&store.Notification{
		UserID:    userID,
		ActorID:   actorID,
		Type:      typ,
		Title:     text(title, 120),
		Body:      text(body, 500),
		Target:    text(target, 255),
		CreatedAt: time.Now(),
	}).Error
}

// firstNonEmpty 返回第一个非空白的字符串，全部为空时返回空串。
func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if strings.TrimSpace(v) != "" {
			return v
		}
	}
	return ""
}
