package appcenter

import (
	"errors"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

const (
	// RuntimeCompiled means the plugin code is already part of this binary and
	// installing it only flips its enablement flag.
	RuntimeCompiled = "compiled"
	// RuntimeUnavailable means the package needs a runtime loader that this
	// build does not provide yet.
	RuntimeUnavailable = "unavailable"
)

func runtimeFor(compiled bool) string {
	if compiled {
		return RuntimeCompiled
	}
	return RuntimeUnavailable
}

// installState reports whether a catalog slug maps to an official plugin
// compiled into the running binary, and whether that plugin is enabled.
func (s *service) installState(runtime *plugin.Context, slug string) (compiled, installed bool) {
	if runtime == nil || runtime.Registry == nil {
		return false, false
	}
	p, ok := runtime.Registry.Lookup(slug)
	if !ok || !p.Definition.Official {
		return false, false
	}
	return true, runtime.Registry.Enabled(slug)
}

func (s *service) enrichCatalog(runtime *plugin.Context, catalog *CatalogResponse) {
	if catalog == nil {
		return
	}
	for i := range catalog.Items {
		compiled, installed := s.installState(runtime, catalog.Items[i].Slug)
		catalog.Items[i].Compiled = compiled
		catalog.Items[i].Installed = installed
		catalog.Items[i].Installable = compiled
		catalog.Items[i].Configurable = compiled && runtime != nil && runtime.Registry != nil && runtime.Registry.Configurable(catalog.Items[i].Slug)
		catalog.Items[i].Runtime = runtimeFor(compiled)
	}
}

func (s *service) enrichDetail(runtime *plugin.Context, detail *AppDetail) {
	if detail == nil {
		return
	}
	compiled, installed := s.installState(runtime, detail.Slug)
	detail.Compiled = compiled
	detail.Installed = installed
	detail.Installable = compiled
	detail.Configurable = compiled && runtime != nil && runtime.Registry != nil && runtime.Registry.Configurable(detail.Slug)
	detail.Runtime = runtimeFor(compiled)
}

func (s *service) capabilities(runtime *plugin.Context) map[string]any {
	compiled := false
	wasm := false
	if runtime != nil && runtime.Registry != nil {
		for _, entry := range runtime.Registry.Catalog() {
			if entry.Definition.Official && !entry.Definition.System {
				compiled = true
				break
			}
		}
	}
	return map[string]any{"compiled": compiled, "wasm": wasm}
}

// viewerCanManage reports whether the current viewer may see instance-local
// plugin state. Anonymous and ordinary members must never receive it.
func viewerCanManage(runtime *plugin.Context) bool {
	user := currentUser(runtime)
	return user != nil && hasPermission(user, store.PermApps)
}

// manageOnly requires a signed-in member who can manage apps. It is not bound
// to hub mode: enabling a compiled plugin is a local administrative action that
// works on self-hosted instances too.
func (s *service) manageOnly(runtime *plugin.Context, next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		user := currentUser(runtime)
		if user == nil {
			plugin.Fail(w, http.StatusUnauthorized, "请先登录")
			return
		}
		if !hasPermission(user, store.PermApps) {
			plugin.Fail(w, http.StatusForbidden, "缺少所需权限")
			return
		}
		next(w, r)
	}
}

func (s *service) installApp(w http.ResponseWriter, req *http.Request, runtime *plugin.Context, enable bool) {
	slug := strings.TrimSpace(chi.URLParam(req, "slug"))
	if !validSlug(slug) {
		plugin.Fail(w, http.StatusNotFound, "应用不存在")
		return
	}
	if runtime == nil || runtime.Registry == nil {
		plugin.Fail(w, http.StatusServiceUnavailable, "插件注册表不可用")
		return
	}
	p, ok := runtime.Registry.Lookup(slug)
	if !ok || !p.Definition.Official {
		plugin.Fail(w, http.StatusConflict, "该插件需要 WASM 运行能力，当前版本暂不可一键安装")
		return
	}
	if err := runtime.Registry.SetEnabled(slug, enable); err != nil {
		switch {
		case errors.Is(err, plugin.ErrSystemPlugin):
			plugin.Fail(w, http.StatusConflict, "系统插件不可停用")
		case errors.Is(err, plugin.ErrNotOfficial):
			plugin.Fail(w, http.StatusForbidden, "仅支持安装官方插件")
		case errors.Is(err, plugin.ErrPersistenceUnavailable):
			plugin.Fail(w, http.StatusServiceUnavailable, "插件启用状态暂不可写入")
		default:
			plugin.Fail(w, http.StatusInternalServerError, "更新插件状态失败")
		}
		return
	}
	action := "appcenter.app.uninstall"
	if enable {
		action = "appcenter.app.install"
	}
	trackAudit(s.DB(runtime), currentUser(runtime).ID, action, "plugin", 0, slug)
	plugin.OK(w, map[string]any{
		"slug": slug, "installed": enable, "enabled": enable,
		"compiled": true, "runtime": RuntimeCompiled,
	})
}
