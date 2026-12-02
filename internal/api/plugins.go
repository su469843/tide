package api

import (
	"encoding/json"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

func (s *Server) pluginRuntime(id string) *plugin.Context {
	settings := plugin.Config{}
	if id != "" && s.DB() != nil {
		raw := store.GetSetting(s.DB(), "plugin."+id+".config", "")
		_ = json.Unmarshal([]byte(raw), &settings)
	}
	return &plugin.Context{DB: s.DB(), Config: s.cfg, Log: slog.Default(), Settings: settings}
}

func (s *Server) servePlugin(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	s.plugins.Handler(id, s.pluginRuntime(id)).ServeHTTP(w, r)
}

func (s *Server) adminApps(w http.ResponseWriter, r *http.Request) {
	ok(w, map[string]any{"items": s.plugins.Catalog()})
}

func (s *Server) adminUpdateApp(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var req struct {
		Enabled bool `json:"enabled"`
	}
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if err := s.plugins.SetEnabled(id, req.Enabled); err != nil {
		fail(w, http.StatusNotFound, "官方扩展不存在")
		return
	}
	s.audit(currentUser(r).ID, "plugin.update", "plugin", 0, id+" 启用状态："+boolStr(req.Enabled))
	s.invalidateSite()
	for _, item := range s.plugins.Catalog() {
		if item.ID == id {
			ok(w, item)
			return
		}
	}
	fail(w, http.StatusNotFound, "官方扩展不存在")
}
