package plugin

import (
	"context"
	"log/slog"
	"net/http"
	"strings"

	"gorm.io/gorm"

	"github.com/hk0/tide/internal/config"
	"github.com/hk0/tide/internal/store"
)

const (
	// APIBasePath is the root below which all plugin HTTP routes are mounted.
	APIBasePath = "/api/plugins"
	// HookTopicAfterCreate runs after a topic has been persisted.
	HookTopicAfterCreate = "topic.after_create"
	// HookContentBeforePublish runs before user text is persisted.
	HookContentBeforePublish = "content.before_publish"
	// HookImageBeforePublish runs before an uploaded image is persisted. It can
	// reject the image or return replacement bytes for processing plugins.
	HookImageBeforePublish = "image.before_publish"
	// HookMailRender runs before an outbound HTML mail is sent.
	HookMailRender = "mail.render"
	// HookContentLinkActions runs after body rendering and before link rewriting.
	HookContentLinkActions = "content.link_actions"
	// HookUserRegistered runs after a new account is created.
	HookUserRegistered = "user.registered"
	// HookPostAfterCreate runs after a reply has been persisted.
	HookPostAfterCreate = "post.after_create"
	// HookCheckinAfter runs after a successful daily check-in.
	HookCheckinAfter = "checkin.after"
	// HookSchedule wakes a plugin on its declared interval. Plugins that need
	// periodic work (digests, off-site backup pushes, sync) use this instead of
	// asking the host for a cron entry.
	HookSchedule = "schedule"
)

// UserRegisteredPayload is the payload for HookUserRegistered.
type UserRegisteredPayload struct {
	UserID   uint   `json:"userId"`
	Username string `json:"username"`
	Nickname string `json:"nickname"`
}

// PostAfterCreatePayload is the payload for HookPostAfterCreate.
type PostAfterCreatePayload struct {
	TopicID       uint `json:"topicId"`
	PostID        uint `json:"postId"`
	UserID        uint `json:"userId"`
	TopicAuthorID uint `json:"topicAuthorId"`
	Floor         int  `json:"floor"`
}

// CheckinAfterPayload is the payload for HookCheckinAfter.
type CheckinAfterPayload struct {
	UserID uint   `json:"userId"`
	Day    string `json:"day"`
	Points int    `json:"points"`
	Streak int    `json:"streak"`
}

// Config contains JSON-compatible plugin configuration.
type Config map[string]any

// Navigation describes a public frontend destination supplied by a plugin.
type Navigation struct {
	PluginID string `json:"pluginId,omitempty"`
	Label    string `json:"label"`
	Path     string `json:"path"`
	Icon     string `json:"icon,omitempty"`
	// Slot 控制入口出现的位置：header 顶部导航 + 悬浮菜单（默认，兼容旧插件），
	// quick 只进悬浮菜单，more 只进「更多」聚合页，home 只做首页信息流顶部的
	// 轻量入口卡，none 不显示。
	Slot string `json:"slot,omitempty"`
}

const (
	NavSlotHeader = "header"
	NavSlotQuick  = "quick"
	NavSlotMore   = "more"
	NavSlotHome   = "home"
	NavSlotNone   = "none"
)

// NormalizeNavSlot 把未知或空槽位回落到 header，避免存量插件入口突然消失。
func NormalizeNavSlot(slot string) string {
	switch strings.ToLower(strings.TrimSpace(slot)) {
	case NavSlotQuick:
		return NavSlotQuick
	case NavSlotMore:
		return NavSlotMore
	case NavSlotHome:
		return NavSlotHome
	case NavSlotNone:
		return NavSlotNone
	default:
		return NavSlotHeader
	}
}

// Panel is an enabled plugin's contribution to a host page slot, for example
// the signed-in user's profile page.
type Panel struct {
	PluginID string `json:"pluginId"`
	Label    string `json:"label"`
}

// Definition is the immutable, compile-time metadata for a plugin.
type Definition struct {
	ID             string      `json:"id"`
	Name           string      `json:"name"`
	Version        string      `json:"version"`
	Description    string      `json:"description"`
	Official       bool        `json:"official"`
	Runtime        bool        `json:"runtime,omitempty"`
	System         bool        `json:"system,omitempty"`
	DefaultEnabled bool        `json:"defaultEnabled,omitempty"`
	Defaults       Config      `json:"defaults"`
	Navigation     *Navigation `json:"navigation,omitempty"`
	Panels         []string    `json:"panels,omitempty"`
}

// Context supplies host capabilities without importing the API package.
// Settings contains normalized per-plugin configuration.
type Context struct {
	DB         *gorm.DB
	Config     *config.Config
	Log        *slog.Logger
	Settings   Config
	User       *store.User
	Registry   *Registry
	AppVersion string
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

// LoadConfigFunc reads a plugin-owned configuration from host persistence.
type LoadConfigFunc func(pluginID string) Config

// HookResult identifies the plugin that produced a hook result.
type HookResult struct {
	PluginID string `json:"pluginId"`
	Value    any    `json:"value,omitempty"`
}

// TopicAfterCreatePayload is the payload contract for HookTopicAfterCreate.
type TopicAfterCreatePayload struct {
	Topic *store.Topic
}

// ContentBeforePublishPayload is the payload contract for
// HookContentBeforePublish. Kind identifies the source, such as topic or post.
type ContentBeforePublishPayload struct {
	Text string
	Kind string
}

// ContentDecision is a plugin's synchronous text review result.
type ContentDecision struct {
	Blocked  bool
	Provider string
	Reason   string
}

// ImageBeforePublishPayload carries decoded image bytes to review plugins.
type ImageBeforePublishPayload struct {
	Data []byte
	Name string
}

// ImageDecision is a plugin's synchronous image review or processing result.
// Data and Extension are optional; when Data is set the host persists the
// returned bytes and uses Extension when it is a supported image type.
type ImageDecision struct {
	Blocked   bool
	Provider  string
	Reason    string
	Data      []byte
	Extension string
}

// MailRenderPayload carries the default subject and HTML before delivery.
// Vars contain the whitelisted values available to template plugins.
type MailRenderPayload struct {
	Kind    string
	Subject string
	HTML    string
	Vars    map[string]string
}

// MailDecision replaces the subject or HTML for one message.
type MailDecision struct {
	Subject string
	HTML    string
}

// ContentLinkActionsPayload carries sanitized body HTML and the current host.
type ContentLinkActionsPayload struct {
	HTML string
	Host string
}

// ContentLinkActionsDecision returns rewritten body HTML.
type ContentLinkActionsDecision struct {
	HTML string
}
