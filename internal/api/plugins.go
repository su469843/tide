package api

import (
	"encoding/json"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

func (s *Server) pluginRuntime(id string, user *store.User) *plugin.Context {
	settings := plugin.Config{}
	if id != "" && s.DB() != nil {
		raw := store.GetSetting(s.DB(), "plugin."+id+".config", "")
		_ = json.Unmarshal([]byte(raw), &settings)
	}
	return &plugin.Context{
		DB: s.DB(), Config: s.cfg, Log: slog.Default(), Settings: settings,
		User: user, Registry: s.plugins,
	}
}

func (s *Server) servePlugin(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if rctx := chi.RouteContext(r.Context()); rctx != nil {
		rctx.Reset()
	}
	s.plugins.Handler(id, s.pluginRuntime(id, currentUser(r))).ServeHTTP(w, r)
}
