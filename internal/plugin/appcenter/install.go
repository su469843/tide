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
	// RuntimeZip means the package is a ZIP bundle that the built-in JS engine
	// installs and hot-loads without restarting Tide.
	RuntimeZip = "zip"
	// RuntimeTheme means the package is a declarative theme bundle.
	RuntimeTheme = "theme"
)

// runtimeFor reports the package runtime a catalog entry installs into. Plugin
// code always runs in the JS engine (zip); themes stay declarative bundles.
func runtimeFor(kind string) string {
	if kind == KindTheme {
		return RuntimeTheme
	}
	return RuntimeZip
}

// catalogState describes how a catalog slug maps onto the running registry.
// System components are toggled in place (compiled). Runtime JS plugins are
// managed from the installed-plugins panel but still show as installed here so
// the catalog and the installed list agree.
type catalogState struct {
	compiled     bool
	installed    bool
	runtime      string
	configurable bool
	version      string
}

func (s *service) catalogStateFor(runtime *plugin.Context, slug string, kind string) catalogState {
	if runtime == nil || runtime.Registry == nil {
		return catalogState{runtime: runtimeFor(kind)}
	}
	p, ok := runtime.Registry.Lookup(slug)
	if !ok {
		return catalogState{runtime: runtimeFor(kind)}
	}
	// 编译进二进制的官方插件同样算已安装，之前漏标会让目录显示成「未安装」。
	if p.Definition.System {
		return catalogState{
			compiled:     true,
			installed:    true,
			runtime:      runtimeFor(kind),
			configurable: runtime.Registry.Configurable(slug),
			version:      p.Definition.Version,
		}
	}
	if !p.Definition.Runtime {
		return catalogState{runtime: runtimeFor(kind), version: p.Definition.Version}
	}
	return catalogState{
		compiled:     false,
		installed:    true,
		runtime:      RuntimeZip,
		configurable: runtime.Registry.Configurable(slug),
		version:      p.Definition.Version,
	}
}

func (s *service) enrichCatalog(runtime *plugin.Context, catalog *CatalogResponse) {
	if catalog == nil {
		return
	}
	for i := range catalog.Items {
		st := s.catalogStateFor(runtime, catalog.Items[i].Slug, catalog.Items[i].Kind)
		catalog.Items[i].Compiled = st.compiled
		catalog.Items[i].Installed = st.installed
		catalog.Items[i].Installable = st.compiled
		catalog.Items[i].Configurable = st.configurable
		catalog.Items[i].Runtime = st.runtime
		catalog.Items[i].LocalVersion = st.version
		catalog.Items[i].UpdateAvailable = st.installed && st.version != "" && catalog.Items[i].LatestVersion != "" && st.version != catalog.Items[i].LatestVersion
	}
}

func (s *service) enrichDetail(runtime *plugin.Context, detail *AppDetail) {
	if detail == nil {
		return
	}
	st := s.catalogStateFor(runtime, detail.Slug, detail.Kind)
	detail.Compiled = st.compiled
	detail.Installed = st.installed
	detail.Installable = st.compiled
	detail.Configurable = st.configurable
	detail.Runtime = st.runtime
	detail.LocalVersion = st.version
	// 优先用通道摘要里的稳定版；旧版 Hub 不返回该字段时回退到版本列表首项。
	latest := detail.LatestVersion
	if latest == "" && len(detail.Versions) > 0 {
		latest = detail.Versions[0].Version
	}
	detail.UpdateAvailable = st.installed && st.version != "" && latest != "" && st.version != latest
}

// capabilities reports which package kinds the running binary can install.
// Compiled official plugins toggle in place; JavaScript plugins install from a
// single ZIP through the built-in engine; themes are declarative bundles.
func (s *service) capabilities(runtime *plugin.Context) map[string]any {
	compiled := false
	if runtime != nil && runtime.Registry != nil {
		for _, entry := range runtime.Registry.Installed() {
			if entry.Definition.System {
				compiled = true
				break
			}
		}
	}
	return map[string]any{
		"compiled":     compiled,
		"jsPlugins":    runtime != nil && runtime.Registry != nil,
		"pluginFormat": "zip",
	}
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
	if !ok || !p.Definition.Official || !p.Definition.System {
		plugin.Fail(w, http.StatusConflict, "该插件以 ZIP 安装包分发，请在后台「已安装插件」上传安装包后启用")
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
