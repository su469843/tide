package appcenter

import (
	"net/http"
	"testing"

	"github.com/hk0/tide/internal/plugin"
)

func testRegistry(t *testing.T, ids ...string) (*plugin.Registry, map[string]bool) {
	t.Helper()
	enabled := map[string]bool{}
	registry := plugin.NewRegistry(
		func(id string) bool { return enabled[id] },
		func(id string, value bool) error { enabled[id] = value; return nil },
	)
	for _, id := range ids {
		if err := registry.Register(plugin.Plugin{Definition: plugin.Definition{ID: id, Official: true}}); err != nil {
			t.Fatal(err)
		}
	}
	return registry, enabled
}

func testRuntimeRegistry(t *testing.T, ids ...string) (*plugin.Registry, map[string]bool) {
	t.Helper()
	enabled := map[string]bool{}
	registry := plugin.NewRegistry(
		func(id string) bool { return enabled[id] },
		func(id string, value bool) error { enabled[id] = value; return nil },
	)
	for _, id := range ids {
		if err := registry.Register(plugin.Plugin{Definition: plugin.Definition{ID: id, Runtime: true}}); err != nil {
			t.Fatal(err)
		}
	}
	return registry, enabled
}

func TestInstallRejectsCompiledFeatureModule(t *testing.T) {
	db := testDB(t)
	admin := testUser(t, db, "admin", "admin")
	registry, _ := testRegistry(t, "demo-plugin")
	svc := &service{cache: map[string]remoteCacheEntry{}}
	runtime := testRuntime(t, db, admin, ModeClient, defaultHubURL)
	runtime.Registry = registry

	rec := request(t, svc, runtime, http.MethodPost, "/apps/demo-plugin/install", nil)
	if rec.Code != http.StatusConflict {
		t.Fatalf("compiled feature module install status = %d, want 409: %s", rec.Code, rec.Body.String())
	}
}

func TestInstallRejectsUnavailableAndUnauthorized(t *testing.T) {
	db := testDB(t)
	admin := testUser(t, db, "admin", "admin")
	member := testUser(t, db, "member", "member")
	registry, _ := testRegistry(t, "demo-plugin")
	svc := &service{cache: map[string]remoteCacheEntry{}}

	adminRT := testRuntime(t, db, admin, ModeClient, defaultHubURL)
	adminRT.Registry = registry
	rec := request(t, svc, adminRT, http.MethodPost, "/apps/not-compiled/install", nil)
	if rec.Code != http.StatusConflict {
		t.Fatalf("unavailable plugin status = %d, want 409: %s", rec.Code, rec.Body.String())
	}

	memberRT := testRuntime(t, db, member, ModeClient, defaultHubURL)
	memberRT.Registry = registry
	rec = request(t, svc, memberRT, http.MethodPost, "/apps/demo-plugin/install", nil)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("member install status = %d, want 403: %s", rec.Code, rec.Body.String())
	}

	anonRT := testRuntime(t, db, nil, ModeClient, defaultHubURL)
	anonRT.Registry = registry
	rec = request(t, svc, anonRT, http.MethodPost, "/apps/demo-plugin/install", nil)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous install status = %d, want 401: %s", rec.Code, rec.Body.String())
	}
}
