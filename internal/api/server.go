package api

import (
	"encoding/json"
	"io/fs"
	"log/slog"
	"net/http"
	"path"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/cache"
	"github.com/hk0/tide/internal/captcha"
	"github.com/hk0/tide/internal/config"
	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/plugin/appcenter"
	"github.com/hk0/tide/internal/plugin/communitypulse"
	"github.com/hk0/tide/internal/plugin/contentreview"
	"github.com/hk0/tide/internal/plugin/jsengine"
	"github.com/hk0/tide/internal/render"
	"github.com/hk0/tide/internal/store"
	themeRegistry "github.com/hk0/tide/internal/theme"
	"github.com/hk0/tide/webui"
)

type Server struct {
	mu        sync.RWMutex
	installMu sync.Mutex
	db        *gorm.DB
	cfg       *config.Config
	r         *render.Renderer
	emojiMu   sync.RWMutex
	emoji     map[string]emojiMeta
	emojiOff  map[string]string

	capSlider *captcha.SliderStore
	capPoint  *captcha.PointStore
	capText   *captcha.TextPointStore
	capInput  *captcha.InputStore
	capMu     sync.Mutex
	capTokens map[string]captchaToken

	cacheMu sync.RWMutex
	cache   *cache.Cache
	plugins *plugin.Registry

	pluginDir string
	dataDir   string

	redirectMu  sync.RWMutex
	redirectMap map[string]store.Redirect
	redirectAt  time.Time
}

func New(cfg *config.Config, db *gorm.DB) *Server {
	s := &Server{
		db: db, cfg: cfg, r: render.New(),
		emoji: map[string]emojiMeta{}, emojiOff: map[string]string{},
		capSlider:   captcha.NewSliderStore(5*time.Minute, 5),
		capPoint:    captcha.NewPointStore(5*time.Minute, 5),
		capText:     captcha.NewTextPointStore(5*time.Minute, 5),
		capInput:    captcha.NewInputStore(5*time.Minute, 5),
		capTokens:   map[string]captchaToken{},
		redirectMap: map[string]store.Redirect{},
		dataDir:     config.Dir,
	}
	s.plugins = plugin.NewRegistry(
		func(id string) bool {
			db := s.DB()
			if db == nil {
				return false
			}
			value := store.GetSetting(db, "plugin."+id+".enabled", "")
			if value == "" {
				// No explicit choice yet. Official plugins such as the
				// third-party content review extension may opt into being on
				// by default while remaining freely disableable.
				if p, ok := s.plugins.Lookup(id); ok {
					return p.Definition.DefaultEnabled
				}
				return false
			}
			return value == "true"
		},
		func(id string, enabled bool) error {
			if s.DB() == nil {
				return plugin.ErrPersistenceUnavailable
			}
			store.SetSetting(s.DB(), "plugin."+id+".enabled", boolStr(enabled))
			return nil
		},
	)
	s.plugins.SetConfigLoader(func(id string) plugin.Config {
		db := s.DB()
		if db == nil {
			return nil
		}
		raw := store.GetSetting(db, "plugin."+id+".config", "")
		if strings.TrimSpace(raw) == "" {
			return nil
		}
		var cfg plugin.Config
		if json.Unmarshal([]byte(raw), &cfg) != nil {
			return nil
		}
		return cfg
	})
	if err := communitypulse.Register(s.plugins); err != nil {
		panic(err)
	}
	if err := contentreview.Register(s.plugins); err != nil {
		panic(err)
	}
	if err := appcenter.Register(s.plugins); err != nil {
		panic(err)
	}
	s.loadRuntimePlugins()
	s.loadThemePackages()
	s.refreshEmoji()
	s.initCache()
	return s
}

// loadRuntimePlugins registers JS plugins installed under data/plugins.
// Failures are logged so a broken plugin never blocks core functionality.
func (s *Server) loadRuntimePlugins() {
	s.pluginDir = filepath.Join(config.Dir, "plugins")
	loaded, errs := jsengine.LoadAll(s.pluginDir)
	for _, loadErr := range errs {
		slog.Error("运行时插件加载失败", "err", loadErr)
	}
	for _, p := range loaded {
		if err := s.plugins.Register(p.Build()); err != nil {
			slog.Error("运行时插件注册失败", "id", p.Manifest().ID, "err", err)
		}
	}
}

// loadThemePackages registers runtime theme packages from data/themes.
func (s *Server) loadThemePackages() {
	if err := themeRegistry.LoadExternal(filepath.Join(config.Dir, "themes")); err != nil {
		slog.Error("运行时主题加载失败", "err", err)
	}
}

func (s *Server) DB() *gorm.DB {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.db
}

func (s *Server) setDB(db *gorm.DB) {
	s.mu.Lock()
	s.db = db
	s.mu.Unlock()
	s.initCache()
}

func (s *Server) Config() *config.Config { return s.cfg }

func (s *Server) Router() http.Handler {
	r := chi.NewRouter()
	r.Use(middleware.RealIP)
	r.Use(middleware.Recoverer)
	r.Use(securityHeaders)
	r.Use(accessLog)
	r.Use(middleware.Compress(5,
		"text/html", "text/css", "text/plain", "text/javascript",
		"application/javascript", "application/json", "image/svg+xml",
	))

	r.Use(metricsMiddleware)

	r.Route("/api", func(api chi.Router) {
		api.Get("/health", func(w http.ResponseWriter, _ *http.Request) {
			ok(w, map[string]any{"status": "up"})
		})
		api.Get("/readyz", s.readyz)

		api.Get("/install/status", s.installStatus)
		api.Post("/install/test", s.installTest)
		api.Post("/install/run", s.installRun)

		api.Group(func(pub chi.Router) {
			pub.Use(s.loadUser, s.opsGate)

			pub.Get("/site", s.siteInfo)
			pub.Get("/themes/{id}/preview", s.themePreview)
			pub.Handle("/plugins/{id}/*", http.HandlerFunc(s.servePlugin))
			pub.Get("/categories", s.listCategories)
			pub.Get("/links", s.listLinks)
			pub.Get("/checkin", s.getCheckin)
			pub.Get("/topics", s.listTopics)
			pub.Get("/topics/{id}", s.getTopic)
			pub.Get("/topics/{id}/redpackets", s.listRedPackets)
			pub.Get("/redpackets", s.listActiveRedPackets)
			pub.Get("/topics/{id}/tips", s.listTips)
			pub.Get("/chat/messages", s.listChatMessages)
			pub.With(s.rateLimit("whois", time.Minute, 30)).Get("/tools/whois", s.whoisLookup)
			pub.Get("/tags", s.listTags)
			pub.Get("/emoji", s.listEmoji)
			pub.Get("/users/{id}", s.getProfile)
			pub.Get("/users/{id}/topics", s.listUserTopics)
			pub.Get("/auth/me", s.me)
			pub.With(s.rateLimit("captcha-challenge", time.Minute, 30)).Get("/captcha/challenge", s.captchaChallenge)
			pub.With(s.rateLimit("captcha-verify", time.Minute, 30)).Post("/captcha/verify", s.captchaVerify)
			pub.With(s.rateLimit("register", time.Minute, 10)).Post("/auth/register", s.register)
			pub.With(s.rateLimit("login", time.Minute, 10)).Post("/auth/login", s.login)
			pub.With(s.rateLimit("email-verify-request", time.Minute, 5)).Post("/auth/email/verification/request", s.requestEmailVerification)
			pub.With(s.rateLimit("email-verify-confirm", time.Minute, 30)).Post("/auth/email/verification/confirm", s.confirmEmailVerification)
			pub.With(s.rateLimit("password-reset-request", time.Minute, 5)).Post("/auth/password/reset/request", s.requestPasswordReset)
			pub.With(s.rateLimit("password-reset-confirm", time.Minute, 30)).Post("/auth/password/reset/confirm", s.confirmPasswordReset)
			pub.Post("/auth/logout", s.logout)
			pub.With(s.rateLimit("2fa-verify", time.Minute, 10)).Post("/auth/2fa/verify", s.twoFactorVerify)

			pub.Group(func(auth chi.Router) {
				auth.Use(s.requireUser)
				auth.Get("/users/search", s.searchUsers)
				auth.Post("/preview", s.previewMarkdown)
				auth.Post("/uploads", s.uploadImage)
				auth.Post("/checkin", s.createCheckin)
				auth.With(s.rateLimitUser("topic", time.Minute, 20)).Post("/topics", s.createTopic)
				auth.Put("/topics/{id}", s.updateTopic)
				auth.Delete("/topics/{id}", s.deleteTopic)
				auth.With(s.rateLimitUser("post", time.Minute, 30)).Post("/topics/{id}/posts", s.createPost)
				auth.Put("/posts/{id}", s.updatePost)
				auth.Delete("/posts/{id}", s.deletePost)
				auth.Post("/topics/{id}/like", s.likeTopic)
				auth.Post("/topics/{id}/unlock", s.unlockTopic)
				auth.With(s.rateLimitUser("poll-vote", time.Minute, 60)).Post("/topics/{id}/poll/vote", s.votePoll)
				auth.Post("/posts/{id}/like", s.likePost)
				auth.Post("/topics/{id}/bookmark", s.toggleBookmark)
				auth.Get("/bookmarks", s.myBookmarks)
				auth.Get("/notifications", s.listNotifications)
				auth.Get("/notifications/unread", s.unreadCount)
				auth.With(s.rateLimitUser("chat", time.Minute, 30)).Post("/chat/messages", s.sendChatMessage)
				auth.Get("/messages/threads", s.listDirectThreads)
				auth.Get("/messages/unread", s.directUnread)
				auth.Get("/messages/{id}", s.getDirectMessages)
				auth.With(s.rateLimitUser("dm", time.Minute, 30)).Post("/messages/{id}", s.sendDirectMessage)
				auth.Get("/wallet", s.getWallet)
				auth.Post("/wallet/exchange", s.exchangeCoins)
				auth.Post("/topics/{id}/redpackets", s.createRedPacket)
				auth.With(s.rateLimitUser("redpacket", time.Minute, 30)).Post("/redpackets/{id}/claim", s.claimRedPacket)
				auth.With(s.rateLimitUser("tip", time.Minute, 30)).Post("/topics/{id}/tips", s.createTip)
				auth.Post("/notifications/read", s.readNotifications)
				auth.Post("/reports", s.createReport)
				auth.Put("/auth/profile", s.updateProfile)
				auth.Put("/auth/email-notify", s.updateEmailNotify)
				auth.Put("/auth/password", s.changePassword)
				auth.Post("/auth/password", s.changePassword)
				auth.Get("/auth/2fa", s.twoFactorStatus)
				auth.Post("/auth/2fa/setup", s.twoFactorSetup)
				auth.Post("/auth/2fa/enable", s.twoFactorEnable)
				auth.Post("/auth/2fa/disable", s.twoFactorDisable)
				auth.Get("/auth/sessions", s.listSessions)
				auth.Delete("/auth/sessions/{id}", s.deleteSession)
				auth.Post("/auth/sessions/revoke-others", s.revokeOtherSessions)
				auth.Get("/account/export", s.exportAccount)
				auth.Get("/account/deletion", s.deletionStatus)
				auth.Post("/account/deletion", s.requestDeletion)
			})

			pub.Group(func(adm chi.Router) {
				perm := s.requirePermission
				adm.Use(s.requireUser, s.requireAdminAccess)
				adm.Get("/admin/stats", s.adminStats)
				adm.With(perm(store.PermApps)).Get("/admin/plugins/runtime", s.listRuntimePlugins)
				adm.With(perm(store.PermApps)).Post("/admin/plugins/runtime", s.installRuntimePlugin)
				adm.With(perm(store.PermApps)).Post("/admin/plugins/runtime/inspect", s.inspectRuntimePlugin)
				adm.With(perm(store.PermApps)).Get("/admin/plugins/runtime/logs", s.runtimePluginLogs)
				adm.With(perm(store.PermApps)).Get("/admin/plugins/runtime/{id}/backups", s.listRuntimePluginBackups)
				adm.With(perm(store.PermApps)).Post("/admin/plugins/runtime/{id}/rollback", s.rollbackRuntimePlugin)
				adm.With(perm(store.PermApps)).Post("/admin/plugins/runtime/{id}/reload", s.reloadRuntimePlugin)
				adm.With(perm(store.PermApps)).Put("/admin/plugins/runtime/{id}", s.updateRuntimePlugin)
				adm.With(perm(store.PermApps)).Delete("/admin/plugins/runtime/{id}", s.uninstallRuntimePlugin)
				adm.With(perm(store.PermSettings)).Get("/admin/update", s.adminCheckUpdate)
				adm.With(perm(store.PermSettings)).Get("/admin/security", s.adminGetSecurity)
				adm.With(perm(store.PermSettings)).Put("/admin/security", s.adminUpdateSecurity)
				adm.With(perm(store.PermSettings)).Get("/admin/settings", s.getSettings)
				adm.With(perm(store.PermSettings)).Put("/admin/settings", s.updateSettings)
				adm.With(perm(store.PermSettings)).Get("/admin/economy", s.getEconomy)
				adm.With(perm(store.PermSettings)).Put("/admin/economy", s.updateEconomy)
				adm.With(perm(store.PermSettings)).Post("/admin/settings/mail/test", s.testMail)
				adm.With(perm(store.PermSettings)).Get("/admin/mail-logs", s.adminMailLogs)
				adm.With(perm(store.PermSettings)).Get("/admin/backups", s.adminListBackups)
				adm.With(perm(store.PermSettings)).Post("/admin/backups", s.adminCreateBackup)
				adm.With(perm(store.PermSettings)).Get("/admin/backups/schedule", s.adminBackupSchedule)
				adm.With(perm(store.PermSettings)).Put("/admin/backups/schedule", s.adminUpdateBackupSchedule)
				adm.With(perm(store.PermSettings)).Get("/admin/backups/{name}/download", s.adminDownloadBackup)
				adm.With(perm(store.PermSettings)).Post("/admin/backups/{name}/restore", s.adminRestoreBackup)
				adm.With(perm(store.PermSettings)).Delete("/admin/backups/{name}", s.adminDeleteBackup)
				adm.With(perm(store.PermSettings)).Get("/admin/cache", s.adminGetCache)
				adm.With(perm(store.PermSettings)).Put("/admin/cache", s.adminUpdateCache)
				adm.With(perm(store.PermSettings)).Post("/admin/cache/test", s.adminTestCache)
				adm.With(perm(store.PermSettings)).Post("/admin/cache/flush", s.adminFlushCache)
				adm.With(perm(store.PermContent)).Get("/admin/interactions", s.adminGetInteractions)
				adm.With(perm(store.PermContent)).Put("/admin/interactions/settings", s.adminUpdateInteractionSettings)
				adm.With(perm(store.PermContent)).Post("/admin/interactions/tasks", s.adminCreateInteractionTask)
				adm.With(perm(store.PermContent)).Put("/admin/interactions/tasks/{id}", s.adminUpdateInteractionTask)
				adm.With(perm(store.PermContent)).Delete("/admin/interactions/tasks/{id}", s.adminDeleteInteractionTask)
				adm.With(perm(store.PermSettings)).Get("/admin/redirects", s.adminListRedirects)
				adm.With(perm(store.PermSettings)).Post("/admin/redirects", s.adminCreateRedirect)
				adm.With(perm(store.PermSettings)).Put("/admin/redirects/{id}", s.adminUpdateRedirect)
				adm.With(perm(store.PermSettings)).Delete("/admin/redirects/{id}", s.adminDeleteRedirect)
				adm.With(perm(store.PermContent)).Get("/admin/links", s.adminListLinks)
				adm.With(perm(store.PermContent)).Post("/admin/links", s.adminCreateLink)
				adm.With(perm(store.PermContent)).Put("/admin/links/{id}", s.adminUpdateLink)
				adm.With(perm(store.PermContent)).Delete("/admin/links/{id}", s.adminDeleteLink)
				adm.With(perm(store.PermTheme)).Get("/admin/themes", s.adminThemes)
				adm.With(perm(store.PermTheme)).Put("/admin/themes", s.updateThemes)
				adm.With(perm(store.PermTheme)).Post("/admin/themes/reload", s.reloadThemes)
				adm.With(perm(store.PermTheme)).Post("/admin/themes/install", s.installTheme)
				adm.With(perm(store.PermTheme)).Delete("/admin/themes/{id}", s.uninstallTheme)
				adm.With(perm(store.PermTheme)).Get("/admin/theme", s.adminTheme)
				adm.With(perm(store.PermTheme)).Put("/admin/theme", s.updateTheme)
				adm.With(perm(store.PermContent)).Post("/admin/categories", s.createCategory)
				adm.With(perm(store.PermContent)).Put("/admin/categories/{id}", s.updateCategory)
				adm.With(perm(store.PermContent)).Delete("/admin/categories/{id}", s.deleteCategory)
				adm.With(perm(store.PermMembers)).Get("/admin/users", s.adminUsers)
				adm.With(perm(store.PermMembers)).Post("/admin/users", s.adminCreateUser)
				adm.With(perm(store.PermMembers)).Put("/admin/users/{id}", s.adminUpdateUser)
				adm.With(perm(store.PermMembers)).Delete("/admin/users/{id}", s.adminDeleteUser)
				adm.With(perm(store.PermMembers)).Post("/admin/users/{id}/password", s.adminResetPassword)
				adm.With(perm(store.PermContent)).Get("/admin/topics", s.adminListTopics)
				adm.With(perm(store.PermContent)).Put("/admin/topics/{id}", s.adminUpdateTopic)
				adm.With(perm(store.PermContent)).Delete("/admin/topics/{id}", s.adminDeleteTopic)
				adm.With(perm(store.PermContent)).Get("/admin/posts", s.adminListPosts)
				adm.With(perm(store.PermContent)).Put("/admin/posts/{id}", s.adminUpdatePost)
				adm.With(perm(store.PermContent)).Delete("/admin/posts/{id}", s.adminDeletePost)
				adm.With(perm(store.PermReports)).Get("/admin/reports", s.adminListReports)
				adm.With(perm(store.PermReports)).Put("/admin/reports/{id}", s.adminUpdateReport)
				adm.With(perm(store.PermReports)).Delete("/admin/reports/{id}", s.adminDeleteReport)
				adm.With(perm(store.PermAudit)).Get("/admin/audit", s.adminAudit)
				adm.With(s.requireAdminAccess).Get("/admin/metrics", s.metrics)
				adm.With(perm(store.PermContent)).Get("/admin/moderation", s.adminGetModeration)
				adm.With(perm(store.PermContent)).Put("/admin/moderation", s.adminUpdateModeration)
				adm.With(perm(store.PermContent)).Post("/admin/moderation/test", s.adminTestModeration)
				adm.With(perm(store.PermContent)).Get("/admin/tags", s.adminTags)
				adm.With(perm(store.PermContent)).Post("/admin/tags", s.createTag)
				adm.With(perm(store.PermContent)).Put("/admin/tags/{id}", s.updateTag)
				adm.With(perm(store.PermContent)).Delete("/admin/tags/{id}", s.deleteTag)
				adm.With(perm(store.PermMedia)).Get("/admin/media", s.adminMedia)
				adm.With(perm(store.PermMedia)).Post("/admin/media/cleanup", s.cleanupUnusedMedia)
				adm.With(perm(store.PermEmoji)).Get("/admin/emoji", s.adminEmoji)
				adm.With(perm(store.PermEmoji)).Get("/admin/emoji/packs/{id}", s.adminEmojiPack)
				adm.With(perm(store.PermEmoji)).Post("/admin/emoji/packs", s.createEmojiPack)
				adm.With(perm(store.PermEmoji)).Put("/admin/emoji/packs/{id}", s.updateEmojiPack)
				adm.With(perm(store.PermEmoji)).Delete("/admin/emoji/packs/{id}", s.deleteEmojiPack)
				adm.With(perm(store.PermEmoji)).Post("/admin/emoji/items", s.createEmojiItem)
				adm.With(perm(store.PermEmoji)).Put("/admin/emoji/items/{id}", s.updateEmojiItem)
				adm.With(perm(store.PermEmoji)).Delete("/admin/emoji/items/{id}", s.deleteEmojiItem)
				adm.With(perm(store.PermMembers)).Get("/admin/deletion-requests", s.adminListDeletionRequests)
				adm.With(perm(store.PermMembers)).Post("/admin/deletion-requests/{id}", s.adminHandleDeletionRequest)
				adm.With(perm(store.PermMembers)).Get("/admin/groups", s.adminGroups)
				adm.With(perm(store.PermMembers)).Post("/admin/groups", s.adminCreateGroup)
				adm.With(perm(store.PermMembers)).Put("/admin/groups/{id}", s.adminUpdateGroup)
				adm.With(perm(store.PermMembers)).Delete("/admin/groups/{id}", s.adminDeleteGroup)
			})
		})
	})

	r.Handle("/uploads/*", protectUploads(s.uploadsStatic()))
	r.Get("/robots.txt", s.seoRobots)
	r.Get("/sitemap.xml", s.sitemapXML)
	r.Get("/llms.txt", s.llmsTxt)
	r.Get("/feed.xml", s.rssFeed)
	r.Get("/rss.xml", s.rssFeed)
	r.Route("/api/admin/debug/pprof", s.mountPprof)
	r.NotFound(s.serveSPA)
	return r
}

// protectUploads keeps user files from running as active content even though
// custom extensions can be enabled by administrators.
func protectUploads(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Cross-Origin-Resource-Policy", "same-site")
		ext := strings.ToLower(strings.TrimPrefix(path.Ext(r.URL.Path), "."))
		if isInlineUploadType(ext) {
			if ct := uploadContentType(ext); ct != "" {
				h.Set("Content-Type", ct)
			}
			h.Set("Cache-Control", "public, max-age=31536000, immutable")
		} else {
			name := path.Base(r.URL.Path)
			if name == "" || name == "." || name == "/" {
				name = "download"
			}
			h.Set("Content-Disposition", "attachment; filename=\""+name+"\"")
		}
		next.ServeHTTP(w, r)
	})
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "SAMEORIGIN")
		h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		h.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
		next.ServeHTTP(w, r)
	})
}

func (s *Server) serveSPA(w http.ResponseWriter, r *http.Request) {
	if s.tryRedirect(w, r) {
		return
	}
	dist, err := webui.Dist()
	if err != nil {
		http.Error(w, "frontend unavailable", http.StatusInternalServerError)
		return
	}
	name := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
	if name == "" || name == "." {
		name = "index.html"
	}
	if data, err := fs.ReadFile(dist, name); err == nil && name != "index.html" {
		w.Header().Set("Content-Type", contentType(name))
		if strings.HasPrefix(name, "assets/") || strings.HasPrefix(name, "avatars/") || strings.HasPrefix(name, "emoji/") {
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		}
		// Service Worker 与 Web App Manifest 必须可被重新校验，避免更新被长缓存卡住。
		if name == "sw.js" || strings.HasSuffix(name, ".webmanifest") {
			w.Header().Set("Cache-Control", "no-cache")
		}
		_, _ = w.Write(data)
		return
	}
	data, err := fs.ReadFile(dist, "index.html")
	if err != nil {
		http.Error(w, "index.html not found", http.StatusNotFound)
		return
	}
	html := string(data)
	if r.Method == http.MethodGet || r.Method == http.MethodHead {
		meta := s.buildSEO(r)
		html = s.injectSEO(html, meta)
		if meta.Robots != "" && strings.HasPrefix(meta.Robots, "noindex") {
			w.Header().Set("X-Robots-Tag", "noindex, nofollow")
		}
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	_, _ = w.Write([]byte(html))
}

func contentType(name string) string {
	switch {
	case strings.HasSuffix(name, ".js"), strings.HasSuffix(name, ".mjs"):
		return "text/javascript; charset=utf-8"
	case strings.HasSuffix(name, ".css"):
		return "text/css; charset=utf-8"
	case strings.HasSuffix(name, ".html"):
		return "text/html; charset=utf-8"
	case strings.HasSuffix(name, ".json"):
		return "application/json; charset=utf-8"
	case strings.HasSuffix(name, ".webmanifest"):
		return "application/manifest+json; charset=utf-8"
	case strings.HasSuffix(name, ".svg"):
		return "image/svg+xml"
	case strings.HasSuffix(name, ".png"):
		return "image/png"
	case strings.HasSuffix(name, ".webp"):
		return "image/webp"
	case strings.HasSuffix(name, ".woff2"):
		return "font/woff2"
	case strings.HasSuffix(name, ".ico"):
		return "image/x-icon"
	default:
		return "application/octet-stream"
	}
}
