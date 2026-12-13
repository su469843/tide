package api

import (
	"context"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/plugin/jsengine"
	"github.com/hk0/tide/internal/store"
)

const maxRuntimeUpload = 9 << 20

// emitPlugin 触发一次插件钩子；插件失败只记日志，不影响核心写流程。
func (s *Server) emitPlugin(ctx context.Context, name string, payload any, u *store.User) {
	if s.plugins == nil {
		return
	}
	if _, err := s.plugins.Emit(ctx, s.pluginRuntime("", u), name, payload); err != nil {
		log.Printf("plugin hook %s: %v", name, err)
	}
}

type runtimePluginView struct {
	plugin.Definition
	Enabled bool `json:"enabled"`
}

// listRuntimePlugins returns registry plugins that were installed at runtime.
func (s *Server) listRuntimePlugins(w http.ResponseWriter, r *http.Request) {
	entries := s.plugins.Installed()
	items := make([]runtimePluginView, 0, len(entries))
	for _, entry := range entries {
		if !entry.Runtime {
			continue
		}
		items = append(items, runtimePluginView{Definition: entry.Definition, Enabled: entry.Enabled})
	}
	ok(w, items)
}

// inspectRuntimePlugin parses an uploaded ZIP and reports its manifest and
// requested permissions without writing anything to disk.
func (s *Server) inspectRuntimePlugin(w http.ResponseWriter, r *http.Request) {
	data, err := readRuntimeUpload(w, r)
	if err != nil {
		fail(w, http.StatusBadRequest, "读取插件包失败")
		return
	}
	result, err := jsengine.InspectZip(data)
	if err != nil {
		fail(w, http.StatusBadRequest, err.Error())
		return
	}
	ok(w, result)
}

// installRuntimePlugin accepts a single ZIP package containing manifest.json
// and the entry script, validates and compiles it, persists it under
// data/plugins, and hot-registers it without restarting Tide.
func (s *Server) installRuntimePlugin(w http.ResponseWriter, r *http.Request) {
	if s.pluginDir == "" {
		fail(w, http.StatusServiceUnavailable, "插件目录不可用")
		return
	}
	data, err := readRuntimeUpload(w, r)
	if err != nil {
		fail(w, http.StatusBadRequest, "读取插件包失败")
		return
	}
	computed := jsengine.SHA256Hex(data)
	expected := strings.ToLower(strings.TrimSpace(r.FormValue("expectedSha256")))
	if expected == "" {
		expected = strings.ToLower(strings.TrimSpace(r.FormValue("sha256")))
	}
	if expected != "" && expected != computed {
		fail(w, http.StatusBadRequest, "插件包 SHA-256 校验失败，请重新下载")
		return
	}
	inspected, err := jsengine.InspectZip(data)
	if err != nil {
		fail(w, http.StatusBadRequest, err.Error())
		return
	}
	accept := r.FormValue("acceptPermissions")
	if len(inspected.Manifest.Permissions) > 0 && accept != "true" && accept != "1" {
		writeJSON(w, http.StatusConflict, map[string]any{
			"ok":          false,
			"error":       "该插件申请以下权限，需确认后才能安装",
			"permissions": inspected.Manifest.Permissions,
			"warnings":    inspected.Warnings,
		})
		return
	}

	s.installMu.Lock()
	defer s.installMu.Unlock()

	p, info, err := jsengine.InstallZipWithInfo(s.pluginDir, data)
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
	action := "plugin.install"
	if info.Replaced {
		action = "plugin.upgrade"
	}
	detail, _ := json.Marshal(map[string]any{
		"id": id, "version": p.Manifest().Version, "sha256": computed,
		"previousVersion": info.PreviousVersion, "backup": info.Backup,
	})
	s.auditPlugin(r, action, string(detail))
	ok(w, map[string]any{
		"manifest": p.Manifest(), "sha256": computed, "upgraded": info.Replaced,
		"previousVersion": info.PreviousVersion, "backup": info.Backup,
	})
}

// listRuntimePluginBackups returns retained copies of replaced versions.
func (s *Server) listRuntimePluginBackups(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(chi.URLParam(r, "id"))
	if s.pluginDir == "" {
		fail(w, http.StatusServiceUnavailable, "插件目录不可用")
		return
	}
	items, err := jsengine.ListBackups(s.pluginDir, id)
	if err != nil {
		fail(w, http.StatusBadRequest, err.Error())
		return
	}
	ok(w, map[string]any{"items": items})
}

// rollbackRuntimePlugin restores a retained backup and re-enables the plugin.
func (s *Server) rollbackRuntimePlugin(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(chi.URLParam(r, "id"))
	if s.pluginDir == "" {
		fail(w, http.StatusServiceUnavailable, "插件目录不可用")
		return
	}
	var input struct {
		Backup string `json:"backup"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<14)).Decode(&input); err != nil && err != io.EOF {
		fail(w, http.StatusBadRequest, "请求内容无法解析")
		return
	}

	s.installMu.Lock()
	defer s.installMu.Unlock()

	p, err := jsengine.Rollback(s.pluginDir, id, strings.TrimSpace(input.Backup))
	if err != nil {
		fail(w, http.StatusBadRequest, err.Error())
		return
	}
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
	detail, _ := json.Marshal(map[string]any{"id": id, "version": p.Manifest().Version, "backup": input.Backup})
	s.auditPlugin(r, "plugin.rollback", string(detail))
	ok(w, map[string]any{"manifest": p.Manifest()})
}

// runtimePluginLogs returns recent in-memory route and hook diagnostics.
func (s *Server) runtimePluginLogs(w http.ResponseWriter, r *http.Request) {
	pluginID := strings.TrimSpace(r.URL.Query().Get("pluginId"))
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	items := jsengine.RecentLogs(pluginID, limit)
	ok(w, map[string]any{"items": items})
}

// updateRuntimePlugin enables or disables an installed ZIP plugin without
// touching its files. Unlike the app-center admin API this lives on the core
// admin router, so it also works on self-hosted client instances.
func (s *Server) updateRuntimePlugin(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(chi.URLParam(r, "id"))
	p, exists := s.plugins.Lookup(id)
	if !exists || !p.Definition.Runtime {
		fail(w, http.StatusNotFound, "运行时插件不存在")
		return
	}
	var input struct {
		Enabled bool `json:"enabled"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<14)).Decode(&input); err != nil {
		fail(w, http.StatusBadRequest, "请求内容无法解析")
		return
	}
	if err := s.plugins.SetEnabled(id, input.Enabled); err != nil {
		fail(w, http.StatusInternalServerError, "插件状态更新失败")
		return
	}
	ok(w, runtimePluginView{Definition: p.Definition, Enabled: input.Enabled})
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
	jsengine.ResetSchedule(id)
	ok(w, map[string]any{"id": id})
}

// reloadRuntimePlugin 从磁盘重新编译并注册插件，改完 main.js 不用重新打包上传。
// 运行状态（启用/停用）保持不变，定时钩子的计时会重置。
func (s *Server) reloadRuntimePlugin(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(chi.URLParam(r, "id"))
	current, exists := s.plugins.Lookup(id)
	if !exists {
		fail(w, http.StatusNotFound, "插件不存在")
		return
	}
	if !current.Definition.Runtime {
		fail(w, http.StatusBadRequest, "只能重载运行时插件")
		return
	}
	loaded, err := jsengine.LoadDir(filepath.Join(s.pluginDir, id))
	if err != nil {
		fail(w, http.StatusBadRequest, "重载失败："+err.Error())
		return
	}
	enabled := s.plugins.Enabled(id)
	s.plugins.Unregister(id)
	jsengine.ResetSchedule(id)
	built := loaded.Build()
	if err := s.plugins.Register(built); err != nil {
		fail(w, http.StatusBadRequest, "重载失败："+err.Error())
		return
	}
	if err := s.plugins.SetEnabled(id, enabled); err != nil {
		fail(w, http.StatusInternalServerError, "插件状态恢复失败")
		return
	}
	s.audit(currentUser(r).ID, "plugin.reload", "plugin", 0, id)
	ok(w, runtimePluginView{Definition: built.Definition, Enabled: enabled})
}

func readRuntimeUpload(w http.ResponseWriter, r *http.Request) ([]byte, error) {
	r.Body = http.MaxBytesReader(w, r.Body, maxRuntimeUpload)
	if err := r.ParseMultipartForm(2 << 20); err != nil {
		return nil, err
	}
	if r.MultipartForm != nil {
		defer r.MultipartForm.RemoveAll()
	}
	return readUploadedFile(r, "file", maxRuntimeUpload)
}

func (s *Server) auditPlugin(r *http.Request, action, detail string) {
	if s.DB() == nil {
		return
	}
	var actorID uint
	if u := currentUser(r); u != nil {
		actorID = u.ID
	}
	s.audit(actorID, action, "plugin", 0, detail)
}

func readUploadedFile(r *http.Request, field string, limit int64) ([]byte, error) {
	f, _, err := r.FormFile(field)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	return io.ReadAll(io.LimitReader(f, limit+1))
}
