package plugin_test

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"

	"github.com/hk0/tide/internal/plugin"
)

func registryWithState() (*plugin.Registry, map[string]bool) {
	state := make(map[string]bool)
	registry := plugin.NewRegistry(
		func(id string) bool { return state[id] },
		func(id string, enabled bool) error {
			state[id] = enabled
			return nil
		},
	)
	return registry, state
}

func testPlugin(id string, official bool) plugin.Plugin {
	return plugin.Plugin{
		Definition: plugin.Definition{
			ID:          id,
			Name:        strings.ToUpper(id),
			Version:     "1.0.0",
			Description: "test plugin",
			Official:    official,
			Defaults:    plugin.Config{"default": id},
			Navigation: &plugin.Navigation{
				Label: id,
				Path:  "/apps/" + id,
			},
		},
	}
}

func TestRegistryEmitUsesPluginOwnedConfig(t *testing.T) {
	registry, state := registryWithState()
	echo := testPlugin("echo", true)
	echo.Hooks = map[string]plugin.HookFunc{
		plugin.HookContentBeforePublish: func(_ context.Context, runtime *plugin.Context, _ any) (any, error) {
			return runtime.Settings["scope"], nil
		},
	}
	if err := registry.Register(echo); err != nil {
		t.Fatalf("Register() error = %v", err)
	}
	state["echo"] = true
	registry.SetConfigLoader(func(id string) plugin.Config {
		if id != "echo" {
			t.Fatalf("load config id = %q, want echo", id)
		}
		return plugin.Config{"scope": "plugin:" + id}
	})
	results, err := registry.Emit(context.Background(), &plugin.Context{Settings: plugin.Config{"scope": "host"}}, plugin.HookContentBeforePublish, struct{}{})
	if err != nil {
		t.Fatalf("Emit() error = %v", err)
	}
	if len(results) != 1 || results[0].Value != "plugin:echo" {
		t.Fatalf("Emit() results = %+v, want plugin-owned config", results)
	}
}

func TestRegistryCatalogNavigationAndPersistence(t *testing.T) {
	registry, state := registryWithState()
	for _, id := range []string{"beta", "alpha", "third-party"} {
		if err := registry.Register(testPlugin(id, id != "third-party")); err != nil {
			t.Fatalf("Register(%q) error = %v", id, err)
		}
	}
	state["alpha"] = true
	state["third-party"] = true

	catalog := registry.Catalog()
	if len(catalog) != 2 {
		t.Fatalf("catalog length = %d, want 2", len(catalog))
	}
	if got := []string{catalog[0].ID, catalog[1].ID}; !reflect.DeepEqual(got, []string{"alpha", "beta"}) {
		t.Fatalf("catalog IDs = %v, want [alpha beta]", got)
	}
	if !catalog[0].Enabled || catalog[1].Enabled {
		t.Fatalf("catalog enablement = %+v", catalog)
	}
	navigation := registry.Navigation()
	if len(navigation) != 1 || navigation[0].PluginID != "alpha" || navigation[0].Path != "/apps/alpha" {
		t.Fatalf("navigation = %+v", navigation)
	}

	if err := registry.SetEnabled("beta", true); err != nil {
		t.Fatalf("SetEnabled() error = %v", err)
	}
	if !registry.Enabled("beta") || !state["beta"] {
		t.Fatal("SetEnabled() did not persist enabled state")
	}
	navigation = registry.Navigation()
	if len(navigation) != 2 || navigation[0].PluginID != "alpha" || navigation[1].PluginID != "beta" {
		t.Fatalf("sorted navigation = %+v", navigation)
	}
	if err := registry.SetEnabled("missing", true); !errors.Is(err, plugin.ErrUnknownPlugin) {
		t.Fatalf("missing SetEnabled() error = %v", err)
	}
	if err := registry.SetEnabled("third-party", true); !errors.Is(err, plugin.ErrNotOfficial) {
		t.Fatalf("unofficial SetEnabled() error = %v", err)
	}
	if err := registry.Register(testPlugin("alpha", true)); !errors.Is(err, plugin.ErrDuplicatePlugin) {
		t.Fatalf("duplicate Register() error = %v", err)
	}
	if err := registry.Register(testPlugin("../unsafe", true)); !errors.Is(err, plugin.ErrInvalidPluginID) {
		t.Fatalf("invalid Register() error = %v", err)
	}

	withoutSave := plugin.NewRegistry(func(string) bool { return false }, nil)
	if err := withoutSave.Register(testPlugin("alpha", true)); err != nil {
		t.Fatal(err)
	}
	if err := withoutSave.SetEnabled("alpha", true); !errors.Is(err, plugin.ErrPersistenceUnavailable) {
		t.Fatalf("SetEnabled() without save error = %v", err)
	}
}

func TestRegistryNavigationByHomeSlot(t *testing.T) {
	registry, state := registryWithState()
	homeA := testPlugin("home-a", true)
	homeA.Definition.Navigation.Slot = plugin.NavSlotHome
	homeB := testPlugin("home-b", true)
	homeB.Definition.Navigation.Slot = plugin.NavSlotHome
	header := testPlugin("header-c", true) // 未写 slot，默认 header
	more := testPlugin("more-d", true)
	more.Definition.Navigation.Slot = plugin.NavSlotMore
	for _, p := range []plugin.Plugin{homeA, homeB, header, more} {
		if err := registry.Register(p); err != nil {
			t.Fatalf("Register(%q) error = %v", p.Definition.ID, err)
		}
	}

	// home 槽只返回启用的插件；header/more 槽不应混进来。
	state["home-a"] = true
	state["home-b"] = true
	state["more-d"] = true

	home := registry.NavigationBySlot(plugin.NavSlotHome)
	if len(home) != 2 || home[0].PluginID != "home-a" || home[1].PluginID != "home-b" {
		t.Fatalf("home slot = %+v, want [home-a home-b]", home)
	}
	for _, nav := range home {
		if nav.Slot != plugin.NavSlotHome {
			t.Fatalf("home nav slot = %q, want home", nav.Slot)
		}
	}

	// more 槽只返回 more-d，不混入 home。
	if moreNav := registry.NavigationBySlot(plugin.NavSlotMore); len(moreNav) != 1 || moreNav[0].PluginID != "more-d" {
		t.Fatalf("more slot = %+v, want [more-d]", moreNav)
	}

	// 禁用一个 home 插件后，home 槽只剩一个。
	state["home-a"] = false
	if home = registry.NavigationBySlot(plugin.NavSlotHome); len(home) != 1 || home[0].PluginID != "home-b" {
		t.Fatalf("home slot after disable = %+v, want [home-b]", home)
	}
}

func TestNormalizeNavSlotHomeAndUnknownFallback(t *testing.T) {
	cases := map[string]string{
		"home":    plugin.NavSlotHome,
		" HOME ":  plugin.NavSlotHome,
		"header":  plugin.NavSlotHeader,
		"quick":   plugin.NavSlotQuick,
		"more":    plugin.NavSlotMore,
		"none":    plugin.NavSlotNone,
		"unknown": plugin.NavSlotHeader,
		"":        plugin.NavSlotHeader,
	}
	for raw, want := range cases {
		if got := plugin.NormalizeNavSlot(raw); got != want {
			t.Fatalf("NormalizeNavSlot(%q) = %q, want %q", raw, got, want)
		}
	}
}

func TestRegistrySystemPluginAlwaysEnabled(t *testing.T) {
	registry, state := registryWithState()
	p := testPlugin("system", true)
	p.Definition.System = true
	if err := registry.Register(p); err != nil {
		t.Fatal(err)
	}
	if !registry.Enabled("system") || state["system"] {
		t.Fatalf("system plugin enabled = %v, persisted = %v", registry.Enabled("system"), state["system"])
	}
	navigation := registry.Navigation()
	if len(navigation) != 1 || navigation[0].PluginID != "system" {
		t.Fatalf("system navigation = %+v", navigation)
	}
	if err := registry.SetEnabled("system", false); !errors.Is(err, plugin.ErrSystemPlugin) {
		t.Fatalf("SetEnabled(system) error = %v", err)
	}
	catalog := registry.Catalog()
	if len(catalog) != 1 || !catalog[0].Enabled || !catalog[0].System {
		t.Fatalf("system catalog = %+v", catalog)
	}
}

func TestRegistryNormalizeConfigIsolatedFromInputs(t *testing.T) {
	registry := plugin.NewRegistry(nil, nil)
	nested := map[string]any{"value": "definition"}
	p := testPlugin("config", true)
	p.Definition.Defaults = plugin.Config{"nested": nested, "preserved": true}
	p.Definition.Navigation = nil
	if err := registry.Register(p); err != nil {
		t.Fatal(err)
	}
	nested["value"] = "mutated after registration"

	rawNested := map[string]any{"raw": "original"}
	raw := plugin.Config{"nested": rawNested, "added": "value"}
	got, err := registry.NormalizeConfig("config", raw)
	if err != nil {
		t.Fatalf("NormalizeConfig() error = %v", err)
	}
	if got["preserved"] != true || got["added"] != "value" {
		t.Fatalf("NormalizeConfig() = %+v", got)
	}
	gotNested := got["nested"].(map[string]any)
	if gotNested["raw"] != "original" {
		t.Fatalf("raw nested config = %+v", gotNested)
	}
	rawNested["raw"] = "mutated"
	gotNested["value"] = "mutated result"

	again, err := registry.NormalizeConfig("config", nil)
	if err != nil {
		t.Fatal(err)
	}
	againNested := again["nested"].(map[string]any)
	if againNested["value"] != "definition" {
		t.Fatalf("definition defaults were mutated: %+v", againNested)
	}
	if _, err := registry.NormalizeConfig("missing", nil); !errors.Is(err, plugin.ErrUnknownPlugin) {
		t.Fatalf("missing NormalizeConfig() error = %v", err)
	}
}

func TestRegistryEmitOrderingErrorsAndDisabledSafety(t *testing.T) {
	registry, state := registryWithState()
	sequence := make([]string, 0)
	registerHook := func(id string, fn plugin.HookFunc) {
		p := testPlugin(id, true)
		p.Definition.Navigation = nil
		p.Hooks = map[string]plugin.HookFunc{"test.event": fn}
		if err := registry.Register(p); err != nil {
			t.Fatal(err)
		}
		state[id] = true
	}
	registerHook("charlie", func(context.Context, *plugin.Context, any) (any, error) {
		sequence = append(sequence, "charlie")
		return "charlie result", nil
	})
	registerHook("alpha", func(_ context.Context, _ *plugin.Context, payload any) (any, error) {
		sequence = append(sequence, "alpha")
		return payload, nil
	})
	registerHook("bravo", func(context.Context, *plugin.Context, any) (any, error) {
		sequence = append(sequence, "bravo")
		return nil, errors.New("expected failure")
	})
	registerHook("panic", func(context.Context, *plugin.Context, any) (any, error) {
		sequence = append(sequence, "panic")
		panic("expected panic")
	})
	registerHook("zulu", func(context.Context, *plugin.Context, any) (any, error) {
		sequence = append(sequence, "zulu")
		return "zulu result", nil
	})
	registerHook("disabled", func(context.Context, *plugin.Context, any) (any, error) {
		sequence = append(sequence, "disabled")
		return nil, nil
	})
	state["disabled"] = false

	results, err := registry.Emit(context.Background(), nil, "test.event", "payload")
	if err == nil || !strings.Contains(err.Error(), "expected failure") || !strings.Contains(err.Error(), "expected panic") {
		t.Fatalf("Emit() error = %v", err)
	}
	wantSequence := []string{"alpha", "bravo", "charlie", "panic", "zulu"}
	if !reflect.DeepEqual(sequence, wantSequence) {
		t.Fatalf("hook sequence = %v, want %v", sequence, wantSequence)
	}
	if len(results) != 3 || results[0].PluginID != "alpha" || results[0].Value != "payload" ||
		results[1].PluginID != "charlie" || results[2].PluginID != "zulu" {
		t.Fatalf("hook results = %+v", results)
	}
}

func TestRegistryHandlerEnablementAndPaths(t *testing.T) {
	registry, _ := registryWithState()
	p := testPlugin("routes", true)
	p.Definition.Navigation = nil
	p.Routes = func(runtime *plugin.Context) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path != "/ping" {
				plugin.Fail(w, http.StatusNotFound, "missing")
				return
			}
			plugin.OK(w, map[string]any{"setting": runtime.Settings["default"]})
		})
	}
	if err := registry.Register(p); err != nil {
		t.Fatal(err)
	}
	handler := registry.Handler("routes", nil)

	disabled := httptest.NewRecorder()
	handler.ServeHTTP(disabled, httptest.NewRequest(http.MethodGet, "/api/plugins/routes/ping", nil))
	if disabled.Code != http.StatusNotFound || !strings.Contains(disabled.Body.String(), `"ok":false`) {
		t.Fatalf("disabled response = %d %s", disabled.Code, disabled.Body.String())
	}
	if err := registry.SetEnabled("routes", true); err != nil {
		t.Fatal(err)
	}
	enabled := httptest.NewRecorder()
	handler.ServeHTTP(enabled, httptest.NewRequest(http.MethodGet, "/api/plugins/routes/ping", nil))
	if enabled.Code != http.StatusOK {
		t.Fatalf("enabled response = %d %s", enabled.Code, enabled.Body.String())
	}
	var envelope struct {
		OK   bool           `json:"ok"`
		Data map[string]any `json:"data"`
	}
	if err := json.Unmarshal(enabled.Body.Bytes(), &envelope); err != nil {
		t.Fatal(err)
	}
	if !envelope.OK || envelope.Data["setting"] != "routes" {
		t.Fatalf("enabled envelope = %+v", envelope)
	}

	wrongPrefix := httptest.NewRecorder()
	handler.ServeHTTP(wrongPrefix, httptest.NewRequest(http.MethodGet, "/other/routes/ping", nil))
	if wrongPrefix.Code != http.StatusNotFound {
		t.Fatalf("wrong-prefix status = %d", wrongPrefix.Code)
	}
	unknown := httptest.NewRecorder()
	registry.Handler("missing", nil).ServeHTTP(unknown, httptest.NewRequest(http.MethodGet, "/api/plugins/missing/ping", nil))
	if unknown.Code != http.StatusNotFound {
		t.Fatalf("unknown-plugin status = %d", unknown.Code)
	}
}

func TestRegistryEmptyAndNilSafety(t *testing.T) {
	var nilRegistry *plugin.Registry
	if got := nilRegistry.Catalog(); len(got) != 0 {
		t.Fatalf("nil Catalog() = %+v", got)
	}
	if got := nilRegistry.Navigation(); len(got) != 0 {
		t.Fatalf("nil Navigation() = %+v", got)
	}
	if results, err := nilRegistry.Emit(context.Background(), nil, "event", nil); err != nil || len(results) != 0 {
		t.Fatalf("nil Emit() = %+v, %v", results, err)
	}
	if nilRegistry.Enabled("anything") {
		t.Fatal("nil registry reported an enabled plugin")
	}
	response := httptest.NewRecorder()
	nilRegistry.Handler("missing", nil).ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/plugins/missing/", nil))
	if response.Code != http.StatusNotFound {
		t.Fatalf("nil Handler() status = %d", response.Code)
	}

	var zero plugin.Registry
	if err := zero.Register(testPlugin("zero", true)); err != nil {
		t.Fatalf("zero-value Register() error = %v", err)
	}
	if err := zero.SetEnabled("zero", true); !errors.Is(err, plugin.ErrPersistenceUnavailable) {
		t.Fatalf("zero-value SetEnabled() error = %v", err)
	}
}

func TestRegistryPersistenceErrorIsWrapped(t *testing.T) {
	persistenceErr := errors.New("disk unavailable")
	registry := plugin.NewRegistry(nil, func(string, bool) error { return persistenceErr })
	if err := registry.Register(testPlugin("alpha", true)); err != nil {
		t.Fatal(err)
	}
	err := registry.SetEnabled("alpha", true)
	if !errors.Is(err, persistenceErr) {
		t.Fatalf("SetEnabled() error = %v", err)
	}
	if got := fmt.Sprintf("%v", err); !strings.Contains(got, "alpha") {
		t.Fatalf("SetEnabled() error lacks plugin ID: %q", got)
	}
}
