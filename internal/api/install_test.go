package api

import (
	"bytes"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sync"
	"testing"

	"github.com/hk0/tide/internal/config"
	"github.com/hk0/tide/internal/store"
)

func validInstallRequest() installReq {
	req := installReq{}
	req.Driver = "sqlite"
	req.Site.Name = "Test Site"
	req.Site.Tagline = "Test Tagline"
	req.Admin.Username = "admin"
	req.Admin.Email = "admin@example.com"
	req.Admin.Password = "password123"
	return req
}

func installRequest(t *testing.T, server *Server, method, path string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var payload bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&payload).Encode(body); err != nil {
			t.Fatal(err)
		}
	}
	req := httptest.NewRequest(method, path, &payload)
	req.Header.Set("Content-Type", "application/json")
	recorder := httptest.NewRecorder()
	server.Router().ServeHTTP(recorder, req)
	return recorder
}

func TestNormalizeInstallDefaults(t *testing.T) {
	req := validInstallRequest()
	req.Driver = " SQLite "
	req.Path = ""
	req.Site.Name = "  "
	req.Admin.Username = "  "
	req.Admin.Email = " ADMIN@EXAMPLE.COM "

	if err := normalizeInstall(&req); err != nil {
		t.Fatalf("normalizeInstall() error = %v", err)
	}
	if req.Driver != "sqlite" || req.Path != filepath.Join("data", "tide.db") {
		t.Fatalf("database defaults = %+v", req.dbReq)
	}
	if req.Site.Name != "潮汐社区" || req.Admin.Username != "admin" {
		t.Fatalf("install defaults = %+v", req)
	}
	if req.Admin.Email != "admin@example.com" {
		t.Fatalf("admin email = %q", req.Admin.Email)
	}
}

func TestNormalizeInstallValidation(t *testing.T) {
	tests := []struct {
		name   string
		mutate func(*installReq)
	}{
		{"database driver", func(req *installReq) { req.Driver = "unknown" }},
		{"database fields", func(req *installReq) { req.Driver = "mysql" }},
		{"admin username", func(req *installReq) { req.Admin.Username = "!" }},
		{"admin email", func(req *installReq) { req.Admin.Email = "invalid" }},
		{"admin password", func(req *installReq) { req.Admin.Password = "short" }},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			req := validInstallRequest()
			tt.mutate(&req)
			if err := normalizeInstall(&req); !errors.Is(err, errInvalidInstall) {
				t.Fatalf("normalizeInstall() error = %v, want errInvalidInstall", err)
			}
		})
	}
}

func TestInstallRunSQLiteAndDuplicate(t *testing.T) {
	t.Chdir(t.TempDir())
	server := New(config.Default(), nil)
	req := validInstallRequest()

	recorder := installRequest(t, server, http.MethodPost, "/api/install/run", req)
	if recorder.Code != http.StatusOK {
		t.Fatalf("install status = %d, body = %s", recorder.Code, recorder.Body.String())
	}
	if !server.installed() || server.DB() == nil {
		t.Fatal("server did not publish installed state")
	}
	var admin store.User
	if err := server.DB().Where("username = ?", "admin").First(&admin).Error; err != nil {
		t.Fatalf("installed admin query: %v", err)
	}
	saved := config.Load()
	if !saved.Installed || saved.SiteName != req.Site.Name || saved.DB.DSN != req.dsn() {
		t.Fatalf("saved config = %+v", saved)
	}

	for _, path := range []string{"/api/install/test", "/api/install/run"} {
		recorder = installRequest(t, server, http.MethodPost, path, req)
		if recorder.Code != http.StatusConflict {
			t.Errorf("duplicate %s status = %d, want %d", path, recorder.Code, http.StatusConflict)
		}
	}
}

func TestInstallRunRejectsInvalidInput(t *testing.T) {
	t.Chdir(t.TempDir())
	server := New(config.Default(), nil)
	tests := []struct {
		name string
		body any
	}{
		{"malformed JSON", "{"},
		{"unsupported driver", map[string]any{"driver": "unknown"}},
		{"invalid username", map[string]any{"admin": map[string]any{"username": "!", "email": "admin@example.com", "password": "password123"}}},
		{"invalid email", map[string]any{"admin": map[string]any{"username": "admin", "email": "invalid", "password": "password123"}}},
		{"short password", map[string]any{"admin": map[string]any{"username": "admin", "email": "admin@example.com", "password": "short"}}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			body := tt.body
			if raw, ok := body.(string); ok {
				req := httptest.NewRequest(http.MethodPost, "/api/install/run", bytes.NewBufferString(raw))
				recorder := httptest.NewRecorder()
				server.installRun(recorder, req)
				if recorder.Code != http.StatusBadRequest {
					t.Fatalf("status = %d, want %d", recorder.Code, http.StatusBadRequest)
				}
				return
			}
			recorder := installRequest(t, server, http.MethodPost, "/api/install/run", body)
			if recorder.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want %d", recorder.Code, http.StatusBadRequest)
			}
		})
	}
	if server.installed() || server.DB() != nil {
		t.Fatal("invalid input changed installed state")
	}
}

func TestInstallGuardsUseSameInstalledState(t *testing.T) {
	db, err := store.Open(config.DBConfig{Driver: "sqlite", DSN: ":memory:"})
	if err != nil {
		t.Fatal(err)
	}
	server := New(&config.Config{Installed: true}, db)
	for _, path := range []string{"/api/install/test", "/api/install/run"} {
		recorder := installRequest(t, server, http.MethodPost, path, validInstallRequest())
		if recorder.Code != http.StatusConflict {
			t.Errorf("%s status = %d, want %d", path, recorder.Code, http.StatusConflict)
		}
	}
}

func TestPerformInstallConfigSaveFailureKeepsState(t *testing.T) {
	t.Chdir(t.TempDir())
	if err := os.MkdirAll(config.File, 0o755); err != nil {
		t.Fatal(err)
	}
	cfg := config.Default()
	server := New(cfg, nil)
	req := validInstallRequest()

	if err := server.performInstall(&req); err == nil {
		t.Fatal("performInstall() succeeded with an unwritable config target")
	}
	if cfg.Installed || cfg.SiteName != "潮汐社区" || server.DB() != nil || server.installed() {
		t.Fatalf("failed install published state: cfg = %+v, db = %v", cfg, server.DB())
	}
}

func TestPerformInstallRejectsConcurrentDuplicate(t *testing.T) {
	t.Chdir(t.TempDir())
	server := New(config.Default(), nil)
	req := validInstallRequest()
	start := make(chan struct{})
	errs := make(chan error, 2)
	var wg sync.WaitGroup
	for range 2 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-start
			request := req
			errs <- server.performInstall(&request)
		}()
	}
	close(start)
	wg.Wait()
	close(errs)

	var succeeded, duplicated int
	for err := range errs {
		switch {
		case err == nil:
			succeeded++
		case errors.Is(err, errAlreadyInstalled):
			duplicated++
		default:
			t.Fatalf("performInstall() error = %v", err)
		}
	}
	if succeeded != 1 || duplicated != 1 {
		t.Fatalf("succeeded = %d, duplicated = %d, want 1 each", succeeded, duplicated)
	}
}

func TestAutoInstallUsesSharedValidation(t *testing.T) {
	server := New(config.Default(), nil)
	if err := server.AutoInstall("Test", "", "admin", "invalid", "password123"); !errors.Is(err, errInvalidInstall) {
		t.Fatalf("AutoInstall() error = %v, want errInvalidInstall", err)
	}
}

func TestInstallFailureDoesNotExposeDatabasePassword(t *testing.T) {
	server := New(config.Default(), nil)
	recorder := installRequest(t, server, http.MethodPost, "/api/install/test", dbReq{
		Driver: "mysql", Host: "127.0.0.1", Port: "1", Database: "tide", Username: "tide", Password: "secret-db-password",
	})
	if recorder.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want %d", recorder.Code, http.StatusBadRequest)
	}
	if bytes.Contains(recorder.Body.Bytes(), []byte("secret-db-password")) {
		t.Fatal("database password leaked in installation error")
	}
}
