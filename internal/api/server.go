package api

import (
	"io/fs"
	"net/http"
	"path"
	"strings"
	"sync"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/config"
	"github.com/hk0/tide/internal/render"
	"github.com/hk0/tide/webui"
)

type Server struct {
	mu       sync.RWMutex
	db       *gorm.DB
	cfg      *config.Config
	r        *render.Renderer
	emojiMu  sync.RWMutex
	emoji    map[string]emojiMeta
	emojiOff map[string]string
}

func New(cfg *config.Config, db *gorm.DB) *Server {
	s := &Server{db: db, cfg: cfg, r: render.New(), emoji: map[string]emojiMeta{}, emojiOff: map[string]string{}}
	s.refreshEmoji()
	return s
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
}

func (s *Server) Config() *config.Config { return s.cfg }

func (s *Server) Router() http.Handler {
	r := chi.NewRouter()
	r.Use(middleware.RealIP)
	r.Use(middleware.Recoverer)
	r.Use(securityHeaders)
	r.Use(middleware.Compress(5,
		"text/html", "text/css", "text/plain", "text/javascript",
		"application/javascript", "application/json", "image/svg+xml",
	))

	r.Route("/api", func(api chi.Router) {
		api.Get("/health", func(w http.ResponseWriter, _ *http.Request) {
			ok(w, map[string]any{"status": "up"})
		})

		api.Get("/install/status", s.installStatus)
		api.Post("/install/test", s.installTest)
		api.Post("/install/run", s.installRun)

		api.Group(func(pub chi.Router) {
			pub.Use(s.loadUser)

			pub.Get("/site", s.siteInfo)
			pub.Get("/categories", s.listCategories)
			pub.Get("/topics", s.listTopics)
			pub.Get("/topics/{id}", s.getTopic)
			pub.Get("/tags", s.listTags)
			pub.Get("/emoji", s.listEmoji)
			pub.Get("/users/{id}", s.getProfile)
			pub.Get("/users/{id}/topics", s.listUserTopics)
			pub.Get("/auth/me", s.me)
			pub.Post("/auth/register", s.register)
			pub.Post("/auth/login", s.login)
			pub.Post("/auth/logout", s.logout)

			pub.Group(func(auth chi.Router) {
				auth.Use(s.requireUser)
				auth.Post("/preview", s.previewMarkdown)
				auth.Post("/uploads", s.uploadImage)
				auth.Post("/topics", s.createTopic)
				auth.Put("/topics/{id}", s.updateTopic)
				auth.Delete("/topics/{id}", s.deleteTopic)
				auth.Post("/topics/{id}/posts", s.createPost)
				auth.Put("/posts/{id}", s.updatePost)
				auth.Delete("/posts/{id}", s.deletePost)
				auth.Post("/topics/{id}/like", s.likeTopic)
				auth.Post("/posts/{id}/like", s.likePost)
				auth.Post("/topics/{id}/bookmark", s.toggleBookmark)
				auth.Get("/bookmarks", s.myBookmarks)
				auth.Get("/notifications", s.listNotifications)
				auth.Get("/notifications/unread", s.unreadCount)
				auth.Post("/notifications/read", s.readNotifications)
				auth.Post("/reports", s.createReport)
				auth.Put("/auth/profile", s.updateProfile)
				auth.Post("/auth/password", s.changePassword)
			})

			pub.Group(func(adm chi.Router) {
				adm.Use(s.requireUser, s.requireAdmin)
				adm.Get("/admin/stats", s.adminStats)
				adm.Get("/admin/settings", s.getSettings)
				adm.Put("/admin/settings", s.updateSettings)
				adm.Get("/admin/theme", s.adminTheme)
				adm.Put("/admin/theme", s.updateTheme)
				adm.Post("/admin/categories", s.createCategory)
				adm.Put("/admin/categories/{id}", s.updateCategory)
				adm.Delete("/admin/categories/{id}", s.deleteCategory)
				adm.Get("/admin/users", s.adminUsers)
				adm.Put("/admin/users/{id}", s.adminUpdateUser)
				adm.Post("/admin/users/{id}/password", s.adminResetPassword)
				adm.Get("/admin/topics", s.adminListTopics)
				adm.Put("/admin/topics/{id}", s.adminUpdateTopic)
				adm.Delete("/admin/topics/{id}", s.adminDeleteTopic)
				adm.Get("/admin/posts", s.adminListPosts)
				adm.Delete("/admin/posts/{id}", s.adminDeletePost)
				adm.Get("/admin/reports", s.adminListReports)
				adm.Put("/admin/reports/{id}", s.adminUpdateReport)
				adm.Get("/admin/audit", s.adminAudit)
				adm.Get("/admin/tags", s.adminTags)
				adm.Put("/admin/tags/{id}", s.updateTag)
				adm.Delete("/admin/tags/{id}", s.deleteTag)
				adm.Get("/admin/media", s.adminMedia)
				adm.Post("/admin/media/cleanup", s.cleanupUnusedMedia)
				adm.Get("/admin/emoji", s.adminEmoji)
				adm.Post("/admin/emoji/packs", s.createEmojiPack)
				adm.Put("/admin/emoji/packs/{id}", s.updateEmojiPack)
				adm.Delete("/admin/emoji/packs/{id}", s.deleteEmojiPack)
				adm.Post("/admin/emoji/items", s.createEmojiItem)
				adm.Put("/admin/emoji/items/{id}", s.updateEmojiItem)
				adm.Delete("/admin/emoji/items/{id}", s.deleteEmojiItem)
			})
		})
	})

	r.Handle("/uploads/*", http.StripPrefix("/uploads/", http.FileServer(http.Dir("data/uploads"))))
	r.NotFound(s.serveSPA)
	return r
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
	dist, err := webui.Dist()
	if err != nil {
		http.Error(w, "frontend unavailable", http.StatusInternalServerError)
		return
	}
	name := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
	if name == "" || name == "." {
		name = "index.html"
	}
	if data, err := fs.ReadFile(dist, name); err == nil {
		w.Header().Set("Content-Type", contentType(name))
		if strings.HasPrefix(name, "assets/") || strings.HasPrefix(name, "avatars/") || strings.HasPrefix(name, "emoji/") {
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		}
		_, _ = w.Write(data)
		return
	}
	data, err := fs.ReadFile(dist, "index.html")
	if err != nil {
		http.Error(w, "index.html not found", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	_, _ = w.Write(data)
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
