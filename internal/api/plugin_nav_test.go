//go:build tidehub

package api

import (
	"testing"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/plugin/appcenter"
	"github.com/hk0/tide/internal/store"
)

// The app center is an admin-facing surface on self-hosted instances: its
// public menu entry must stay hidden unless the instance runs as the Hub.
func TestPublicPluginNavHidesAppCenterUnlessHub(t *testing.T) {
	server, db, _ := newTestServer(t)

	// Default config is client mode, so the app-center menu entry is hidden.
	for _, nav := range server.publicPluginNav() {
		if nav.PluginID == appcenter.ID {
			t.Fatalf("app-center nav should be hidden in client mode: %+v", nav)
		}
	}

	// Switching the instance to hub mode exposes the entry again.
	store.SetSetting(db, "plugin."+appcenter.ID+".config", `{"mode":"hub","hubUrl":"https://hub.example.test"}`)
	found := false
	for _, nav := range server.publicPluginNav() {
		if nav.PluginID == appcenter.ID && nav.Path == appcenter.NavigationPath {
			found = true
		}
	}
	if !found {
		t.Fatal("app-center nav should be visible in hub mode")
	}
}

// 只有 header 槽的插件进入顶部导航与悬浮菜单，其余槽位各归其位。
func TestPublicPluginNavOnlyHeaderSlot(t *testing.T) {
	server, _, _ := newTestServer(t)
	register := func(id, label, path, slot string) {
		t.Helper()
		if err := server.plugins.Register(plugin.Plugin{
			Definition: plugin.Definition{
				ID: id, Name: label, Version: "1.0.0", Official: true, Defaults: plugin.Config{},
				Navigation: &plugin.Navigation{Label: label, Path: path, Slot: slot},
			},
		}); err != nil {
			t.Fatalf("register %s: %v", id, err)
		}
		if err := server.plugins.SetEnabled(id, true); err != nil {
			t.Fatalf("enable %s: %v", id, err)
		}
	}
	register("head-one", "顶部入口", "/p/head-one", plugin.NavSlotHeader)
	register("more-one", "更多入口", "/p/more-one", plugin.NavSlotMore)
	register("home-one", "首页入口", "/p/home-one", plugin.NavSlotHome)
	register("quick-one", "快捷入口", "/p/quick-one", plugin.NavSlotQuick)

	ids := map[string]bool{}
	for _, nav := range server.publicPluginNav() {
		ids[nav.PluginID] = true
	}
	if !ids["head-one"] {
		t.Fatal("header slot plugin should appear in publicPluginNav")
	}
	for _, id := range []string{"more-one", "home-one", "quick-one"} {
		if ids[id] {
			t.Fatalf("non-header slot plugin %s must not appear in publicPluginNav", id)
		}
	}
}
