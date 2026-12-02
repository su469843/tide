package plugin

import (
	"context"
	"log/slog"
	"net/http"

	"gorm.io/gorm"

	"github.com/hk0/tide/internal/config"
	"github.com/hk0/tide/internal/store"
)

const (
	// APIBasePath is the root below which all plugin HTTP routes are mounted.
	APIBasePath = "/api/plugins"
	// HookTopicAfterCreate runs after a topic has been persisted.
	HookTopicAfterCreate = "topic.after_create"
)

// Config contains JSON-compatible plugin configuration.
type Config map[string]any

// Navigation describes a public frontend destination supplied by a plugin.
type Navigation struct {
	PluginID string `json:"pluginId,omitempty"`
	Label    string `json:"label"`
	Path     string `json:"path"`
	Icon     string `json:"icon,omitempty"`
}

// Definition is the immutable, compile-time metadata for a plugin.
type Definition struct {
	ID          string      `json:"id"`
	Name        string      `json:"name"`
	Version     string      `json:"version"`
	Description string      `json:"description"`
	Official    bool        `json:"official"`
	System      bool        `json:"system,omitempty"`
	Defaults    Config      `json:"defaults"`
	Navigation  *Navigation `json:"navigation,omitempty"`
}

// Context supplies host capabilities without importing the API package.
// Settings contains normalized per-plugin configuration.
type Context struct {
	DB       *gorm.DB
	Config   *config.Config
	Log      *slog.Logger
	Settings Config
	User     *store.User
	Registry *Registry
}

// RoutesFunc builds a handler whose paths are relative to the plugin mount.
type RoutesFunc func(*Context) http.Handler

// NormalizeConfigFunc validates configuration and returns a fresh config map.
type NormalizeConfigFunc func(Config) (Config, error)

// HookFunc handles a named extension point. Payloads and results use the
// concrete types associated with the hook, such as TopicAfterCreatePayload.
type HookFunc func(context.Context, *Context, any) (any, error)

// Plugin wires optional HTTP routes, lifecycle hooks, and configuration to a
// definition. Values are registered explicitly from compiled Go packages.
type Plugin struct {
	Definition      Definition
	Routes          RoutesFunc
	Hooks           map[string]HookFunc
	NormalizeConfig NormalizeConfigFunc
}

// CatalogEntry combines public definition metadata with persisted enablement.
type CatalogEntry struct {
	Definition
	Enabled bool `json:"enabled"`
}

// LoadEnabledFunc reads enablement from host persistence.
type LoadEnabledFunc func(pluginID string) bool

// SaveEnabledFunc writes enablement to host persistence.
type SaveEnabledFunc func(pluginID string, enabled bool) error

// HookResult identifies the plugin that produced a hook result.
type HookResult struct {
	PluginID string `json:"pluginId"`
	Value    any    `json:"value,omitempty"`
}

// TopicAfterCreatePayload is the payload contract for HookTopicAfterCreate.
type TopicAfterCreatePayload struct {
	Topic *store.Topic
}
