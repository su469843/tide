package api

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/hk0/tide/internal/config"
	"github.com/hk0/tide/internal/store"
)

func TestPluginRoutesSurviveNestedRouterContext(t *testing.T) {
	db, err := gorm.Open(sqlite.Open("file:plugin-route?mode=memory&cache=shared"), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	if err := store.Migrate(db); err != nil {
		t.Fatal(err)
	}
	server := New(config.Default(), db)
	router := server.Router()

	for _, path := range []string{
		"/api/plugins/app-center/meta",
		"/api/plugins/app-center/catalog",
	} {
		recorder := httptest.NewRecorder()
		router.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, path, nil))
		if recorder.Code == http.StatusNotFound && recorder.Header().Get("Content-Type") == "text/plain; charset=utf-8" {
			t.Fatalf("%s fell through to the SPA 404 handler (body %q)", path, recorder.Body.String())
		}
	}

	recorder := httptest.NewRecorder()
	router.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/plugins/app-center/meta", nil))
	if recorder.Code != http.StatusOK {
		t.Fatalf("meta status = %d, want %d (body %q)", recorder.Code, http.StatusOK, recorder.Body.String())
	}
}
