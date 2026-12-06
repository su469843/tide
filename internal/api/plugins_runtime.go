package api

import (
	"io"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/plugin/wasmrt"
)

const maxRuntimeUpload = 9 << 20

type runtimePluginView struct {
	plugin.Definition
	Enabled bool `json:"enabled"`
}

// listRuntimePlugins returns registry plugins that were installed at runtime.
func (s *Server) listRuntimePlugins(w http.ResponseWriter, r *http.Request) {
	entries := s.plugins.Catalog()
	items := make([]runtimePluginView, 0, len(entries))
	for _, entry := range entries {
		if !entry.Runtime {
			continue
		}
		items = append(items, runtimePluginView{Definition: entry.Definition, Enabled: entry.Enabled})
	}
	ok(w, items)
}

// installRuntimePlugin accepts a multipart upload with `manifest` and
// `module` parts, validates and compiles the module, persists it under
// data/plugins, and hot-registers it without restarting Tide.
func (s *Server) installRuntimePlugin(w http.ResponseWriter, r *http.Request) {
	if s.wasm == nil {
		fail(w, http.StatusServiceUnavailable, "WASM 运行时不可用")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxRuntimeUpload)
	if err := r.ParseMultipartForm(2 << 20); err != nil {
		fail(w, http.StatusBadRequest, "上传内容无法解析")
		return
	}
	if r.MultipartForm != nil {
		defer r.MultipartForm.RemoveAll()
	}
	manifestBytes, err := readUploadedFile(r, "manifest", 256<<10)
	if err != nil {
		fail(w, http.StatusBadRequest, "读取 manifest 失败")
		return
	}
	module, err := readUploadedFile(r, "module", maxRuntimeUpload)
	if err != nil {
		fail(w, http.StatusBadRequest, "读取插件模块失败")
		return
	}
	p, err := wasmrt.Install(r.Context(), s.wasm, s.pluginDir, manifestBytes, module)
	if err != nil {
		fail(w, http.StatusBadRequest, err.Error())
		return
	}
	id := p.Manifest().ID
	if _, exists := s.plugins.Lookup(id); exists {
		s.plugins.Unregister(id)
	}
	if err := s.plugins.Register(p.Build()); err != nil {
		fail(w, http.StatusInternalServerError, "插件注册失败")
		return
	}
	if err := s.plugins.SetEnabled(id, true); err != nil {
		fail(w, http.StatusInternalServerError, "插件启用失败")
		return
	}
	ok(w, p.Manifest())
}

// uninstallRuntimePlugin removes a runtime plugin from the registry. Files on
// disk are kept as a safety net so an accidental removal is recoverable.
func (s *Server) uninstallRuntimePlugin(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(chi.URLParam(r, "id"))
	p, exists := s.plugins.Lookup(id)
	if !exists {
		fail(w, http.StatusNotFound, "插件不存在")
		return
	}
	if !p.Definition.Runtime {
		fail(w, http.StatusBadRequest, "只能卸载运行时安装的插件")
		return
	}
	if err := s.plugins.SetEnabled(id, false); err != nil {
		fail(w, http.StatusInternalServerError, "插件停用失败")
		return
	}
	s.plugins.Unregister(id)
	ok(w, map[string]any{"id": id})
}

func readUploadedFile(r *http.Request, field string, limit int64) ([]byte, error) {
	f, _, err := r.FormFile(field)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	return io.ReadAll(io.LimitReader(f, limit+1))
}
