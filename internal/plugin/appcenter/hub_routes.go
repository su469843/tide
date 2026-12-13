//go:build tidehub

package appcenter

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

// mountHubRoutes 注册官方 Hub 专属的发布、审核与分发路由。整个文件只在
// tidehub 构建中编译，客户端二进制里不存在这些端点。Hub 构建里这些路由
// 始终挂载：mode 是运行期配置，只读（client）模式由 handler/middleware
// 返回 403，而不是让路由消失变成 404。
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
				if !isHub(s.settings(runtime)) && !adminSettingsRequest(req) {
					// 只读模式（client）下管理接口仍然挂载，返回 403 而不是
					// 404；唯一例外是应用中心设置本身，留作改回 hub 的逃生口。
					plugin.Fail(w, http.StatusForbidden, readOnlyMessage)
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

// adminSettingsRequest 判断请求是否是应用中心设置的读取/保存。只读模式下
// 仅放开这一个管理入口，管理员才能把实例从 client 改回 hub，避免锁死。
func adminSettingsRequest(req *http.Request) bool {
	if req.URL.Path != "/admin/settings" {
		return false
	}
	return req.Method == http.MethodGet || req.Method == http.MethodPut
}
