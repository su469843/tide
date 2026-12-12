//go:build tidehub

package api

import (
	"testing"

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
