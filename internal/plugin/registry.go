package plugin

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"sort"
	"strings"
	"sync"
)

var (
	ErrUnknownPlugin          = errors.New("unknown plugin")
	ErrDuplicatePlugin        = errors.New("plugin already registered")
	ErrInvalidPluginID        = errors.New("invalid plugin id")
	ErrPersistenceUnavailable = errors.New("plugin enablement persistence unavailable")
	ErrNotOfficial            = errors.New("plugin is not official")
	ErrSystemPlugin           = errors.New("system plugin cannot be disabled")
)

var pluginIDPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,63}(?:_[a-z0-9][a-z0-9-]{0,63})?$`)

// Registry is a concurrency-safe collection of explicitly registered,
// compiled plugins. Its zero value is an empty, usable registry.
type Registry struct {
	mu          sync.RWMutex
	plugins     map[string]Plugin
	loadEnabled LoadEnabledFunc
	saveEnabled SaveEnabledFunc
	loadConfig  LoadConfigFunc
}

// NewRegistry creates an empty registry with optional enablement callbacks.
func NewRegistry(load LoadEnabledFunc, save SaveEnabledFunc) *Registry {
	return &Registry{
		plugins:     make(map[string]Plugin),
		loadEnabled: load,
		saveEnabled: save,
	}
}

// SetConfigLoader installs the per-plugin configuration reader used by hooks.
func (r *Registry) SetConfigLoader(load LoadConfigFunc) {
	if r == nil {
		return
	}
	r.mu.Lock()
	r.loadConfig = load
	r.mu.Unlock()
}

// SetPersistence replaces both enablement callbacks. Nil callbacks disable
// reads or writes independently.
func (r *Registry) SetPersistence(load LoadEnabledFunc, save SaveEnabledFunc) {
	if r == nil {
		return
	}
	r.mu.Lock()
	r.loadEnabled = load
	r.saveEnabled = save
	r.mu.Unlock()
}

// Register adds a compiled plugin. Duplicate IDs and path-unsafe IDs are
// rejected; no runtime installation or code loading is involved.
func (r *Registry) Register(p Plugin) error {
	if r == nil {
		return fmt.Errorf("%w: %s", ErrUnknownPlugin, p.Definition.ID)
	}
	id := p.Definition.ID
	if !pluginIDPattern.MatchString(id) {
		return fmt.Errorf("%w: %q", ErrInvalidPluginID, id)
	}
	if p.Definition.Navigation != nil {
		nav := *p.Definition.Navigation
		nav.PluginID = ""
		nav.Slot = NormalizeNavSlot(nav.Slot)
		if strings.TrimSpace(nav.Label) == "" || !strings.HasPrefix(nav.Path, "/") || strings.HasPrefix(nav.Path, "//") {
			return fmt.Errorf("%w: invalid navigation for %q", ErrInvalidPluginID, id)
		}
		p.Definition.Navigation = &nav
	}
	p = clonePlugin(p)

	r.mu.Lock()
	defer r.mu.Unlock()
	if _, exists := r.plugins[id]; exists {
		return fmt.Errorf("%w: %s", ErrDuplicatePlugin, id)
	}
	if r.plugins == nil {
		r.plugins = make(map[string]Plugin)
	}
	r.plugins[id] = p
	return nil
}

// Unregister removes a plugin from the registry. It is used to replace a
// runtime-installed plugin during upgrade or to remove it from the admin UI.
func (r *Registry) Unregister(id string) {
	if r == nil {
		return
	}
	r.mu.Lock()
	delete(r.plugins, id)
	r.mu.Unlock()
}

// Lookup returns a copy of a registered plugin.
func (r *Registry) Lookup(id string) (Plugin, bool) {
	if r == nil {
		return Plugin{}, false
	}
	r.mu.RLock()
	p, ok := r.plugins[id]
	r.mu.RUnlock()
	if !ok {
		return Plugin{}, false
	}
	return clonePlugin(p), true
}

// Catalog lists official plugins in stable ID order, including disabled ones.
func (r *Registry) Catalog() []CatalogEntry {
	plugins := r.registered()
	entries := make([]CatalogEntry, 0, len(plugins))
	for _, p := range plugins {
		if !p.Definition.Official && !p.Definition.Runtime {
			continue
		}
		entries = append(entries, CatalogEntry{
			Definition: p.Definition,
			Enabled:    r.enabled(p),
		})
	}
	return entries
}

// Enabled reports whether a known plugin is enabled. Missing callbacks and
// missing plugins resolve to disabled.
func (r *Registry) Enabled(id string) bool {
	if r == nil {
		return false
	}
	r.mu.RLock()
	p, exists := r.plugins[id]
	load := r.loadEnabled
	r.mu.RUnlock()
	return exists && enabled(p, load)
}

// Configurable reports whether a plugin exposes its own admin settings routes.
func (r *Registry) Configurable(id string) bool {
	if r == nil || strings.TrimSpace(id) == "" {
		return false
	}
	r.mu.RLock()
	p, ok := r.plugins[id]
	r.mu.RUnlock()
	return ok && p.Routes != nil
}

func (r *Registry) enabled(p Plugin) bool {
	if p.Definition.System {
		return true
	}
	r.mu.RLock()
	load := r.loadEnabled
	r.mu.RUnlock()
	return load != nil && load(p.Definition.ID)
}

func enabled(p Plugin, load LoadEnabledFunc) bool {
	return p.Definition.System || (load != nil && load(p.Definition.ID))
}

// SetEnabled persists enablement for a known official plugin.
func (r *Registry) SetEnabled(id string, enabled bool) error {
	if r == nil {
		return fmt.Errorf("%w: %s", ErrUnknownPlugin, id)
	}
	r.mu.RLock()
	p, exists := r.plugins[id]
	save := r.saveEnabled
	r.mu.RUnlock()
	if !exists {
		return fmt.Errorf("%w: %s", ErrUnknownPlugin, id)
	}
	if !p.Definition.Official && !p.Definition.Runtime {
		return fmt.Errorf("%w: %s", ErrNotOfficial, id)
	}
	if p.Definition.System {
		return fmt.Errorf("%w: %s", ErrSystemPlugin, id)
	}
	if save == nil {
		return fmt.Errorf("%w: %s", ErrPersistenceUnavailable, id)
	}
	if err := save(id, enabled); err != nil {
		return fmt.Errorf("save plugin %s enablement: %w", id, err)
	}
	return nil
}

// Installed returns the user-facing installed plugins: system components plus
// runtime ZIP/JS plugins. Compiled feature modules stay internal and never show
// up as installable plugins, so there is a single plugin surface.
// Installed lists runtime JS plugins. The plugin surface only supports the JS
// engine, so compiled/system components are never reported as installed plugins.
func (r *Registry) Installed() []CatalogEntry {
	plugins := r.registered()
	entries := make([]CatalogEntry, 0, len(plugins))
	for _, p := range plugins {
		if !p.Definition.Runtime {
			continue
		}
		entries = append(entries, CatalogEntry{
			Definition: p.Definition,
			Enabled:    r.enabled(p),
		})
	}
	return entries
}

// Navigation returns enabled official destinations in stable plugin ID order.
func (r *Registry) Navigation() []Navigation {
	plugins := r.registered()
	items := make([]Navigation, 0, len(plugins))
	for _, p := range plugins {
		if (!p.Definition.Official && !p.Definition.Runtime) || p.Definition.Navigation == nil || !r.enabled(p) {
			continue
		}
		nav := *p.Definition.Navigation
		nav.PluginID = p.Definition.ID
		items = append(items, nav)
	}
	return items
}

// Panels returns enabled plugins contributing to a host page slot, in stable
// plugin ID order.
func (r *Registry) Panels(slot string) []Panel {
	plugins := r.registered()
	items := make([]Panel, 0)
	for _, p := range plugins {
		if !r.enabled(p) {
			continue
		}
		for _, name := range p.Definition.Panels {
			if name == slot {
				items = append(items, Panel{PluginID: p.Definition.ID, Label: p.Definition.Name})
				break
			}
		}
	}
	return items
}

// NavigationBySlot returns enabled destinations for one slot, in stable ID order.
func (r *Registry) NavigationBySlot(slot string) []Navigation {
	items := make([]Navigation, 0)
	for _, nav := range r.Navigation() {
		if NormalizeNavSlot(nav.Slot) == NormalizeNavSlot(slot) {
			items = append(items, nav)
		}
	}
	return items
}

// Config returns the current normalized configuration for a plugin id, merging
// stored values with defaults. It reads through the installed config loader so
// callers observe the same settings the plugin hooks see.
func (r *Registry) Config(id string) Config {
	if r == nil {
		return nil
	}
	p, ok := r.Lookup(id)
	if !ok {
		return nil
	}
	r.mu.RLock()
	load := r.loadConfig
	r.mu.RUnlock()
	var raw Config
	if load != nil {
		raw = load(id)
	}
	normalized, err := normalizeConfig(p, raw)
	if err != nil {
		return cloneConfig(p.Definition.Defaults)
	}
	return normalized
}

// NormalizeConfig merges defaults with raw values and applies the plugin's
// optional normalizer. Neither input nor definition defaults are mutated.
func (r *Registry) NormalizeConfig(id string, raw Config) (Config, error) {
	p, ok := r.Lookup(id)
	if !ok {
		return nil, fmt.Errorf("%w: %s", ErrUnknownPlugin, id)
	}
	return normalizeConfig(p, raw)
}

// Handler mounts a plugin below APIBasePath/{id}. Disabled, absent, and
// route-less plugins all return the same JSON 404 response. Enablement is
// checked on every request so persistence changes take effect immediately.
func (r *Registry) Handler(id string, runtime *Context) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		p, ok := r.Lookup(id)
		if !ok || !r.Enabled(id) || p.Routes == nil {
			Fail(w, http.StatusNotFound, "插件不可用")
			return
		}
		rt, err := pluginContext(p, runtime)
		if err != nil {
			Fail(w, http.StatusInternalServerError, "插件配置无效")
			return
		}
		handler := p.Routes(rt)
		if handler == nil {
			Fail(w, http.StatusNotFound, "插件不可用")
			return
		}
		prefix := APIBasePath + "/" + id
		if req.URL.Path != prefix && !strings.HasPrefix(req.URL.Path, prefix+"/") {
			Fail(w, http.StatusNotFound, "插件路由不存在")
			return
		}
		http.StripPrefix(prefix, handler).ServeHTTP(w, req)
	})
}

// Emit dispatches a named hook to enabled plugins in stable ID order. Hook
// failures and panics are collected while later plugins continue to run.
func (r *Registry) Emit(ctx context.Context, runtime *Context, name string, payload any) ([]HookResult, error) {
	results := make([]HookResult, 0)
	if r == nil || strings.TrimSpace(name) == "" {
		return results, nil
	}
	if ctx == nil {
		ctx = context.Background()
	}
	var errs []error
	for _, p := range r.registered() {
		hook := p.Hooks[name]
		if hook == nil || !r.Enabled(p.Definition.ID) {
			continue
		}
		value, err := callHook(ctx, hook, r.hookContext(runtime, p.Definition.ID), payload)
		if err != nil {
			errs = append(errs, fmt.Errorf("plugin %s hook %s: %w", p.Definition.ID, name, err))
			continue
		}
		results = append(results, HookResult{PluginID: p.Definition.ID, Value: value})
	}
	return results, errors.Join(errs...)
}

func (r *Registry) hookContext(runtime *Context, id string) *Context {
	rt := &Context{}
	if runtime != nil {
		*rt = *runtime
	}
	r.mu.RLock()
	load := r.loadConfig
	r.mu.RUnlock()
	if load != nil {
		rt.Settings = load(id)
	}
	return rt
}

func (r *Registry) registered() []Plugin {
	if r == nil {
		return []Plugin{}
	}
	r.mu.RLock()
	plugins := make([]Plugin, 0, len(r.plugins))
	for _, p := range r.plugins {
		plugins = append(plugins, clonePlugin(p))
	}
	r.mu.RUnlock()
	sort.Slice(plugins, func(i, j int) bool {
		return plugins[i].Definition.ID < plugins[j].Definition.ID
	})
	return plugins
}

func normalizeConfig(p Plugin, raw Config) (Config, error) {
	merged := cloneConfig(p.Definition.Defaults)
	if merged == nil {
		merged = make(Config)
	}
	for key, value := range raw {
		merged[key] = cloneValue(value)
	}
	if p.NormalizeConfig == nil {
		return merged, nil
	}
	normalized, err := p.NormalizeConfig(cloneConfig(merged))
	if err != nil {
		return nil, fmt.Errorf("normalize plugin %s config: %w", p.Definition.ID, err)
	}
	if normalized == nil {
		return Config{}, nil
	}
	return cloneConfig(normalized), nil
}

func pluginContext(p Plugin, runtime *Context) (*Context, error) {
	rt := &Context{}
	if runtime != nil {
		*rt = *runtime
	}
	settings, err := normalizeConfig(p, rt.Settings)
	if err != nil {
		return nil, err
	}
	rt.Settings = settings
	return rt, nil
}

func callHook(ctx context.Context, hook HookFunc, runtime *Context, payload any) (value any, err error) {
	defer func() {
		if recovered := recover(); recovered != nil {
			err = fmt.Errorf("panic: %v", recovered)
		}
	}()
	return hook(ctx, runtime, payload)
}

func clonePlugin(p Plugin) Plugin {
	p.Definition.Defaults = cloneConfig(p.Definition.Defaults)
	if p.Definition.Navigation != nil {
		nav := *p.Definition.Navigation
		p.Definition.Navigation = &nav
	}
	if p.Hooks != nil {
		hooks := make(map[string]HookFunc, len(p.Hooks))
		for name, hook := range p.Hooks {
			hooks[name] = hook
		}
		p.Hooks = hooks
	}
	return p
}

func cloneConfig(in Config) Config {
	if in == nil {
		return nil
	}
	out := make(Config, len(in))
	for key, value := range in {
		out[key] = cloneValue(value)
	}
	return out
}

func cloneValue(value any) any {
	switch typed := value.(type) {
	case Config:
		return cloneConfig(typed)
	case map[string]any:
		return map[string]any(cloneConfig(Config(typed)))
	case []any:
		out := make([]any, len(typed))
		for i, item := range typed {
			out[i] = cloneValue(item)
		}
		return out
	default:
		return value
	}
}
