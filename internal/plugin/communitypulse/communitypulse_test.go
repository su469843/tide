package communitypulse_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/plugin/communitypulse"
	"github.com/hk0/tide/internal/store"
)

func newRegistry(t *testing.T) (*plugin.Registry, map[string]bool) {
	t.Helper()
	state := make(map[string]bool)
	registry := plugin.NewRegistry(
		func(id string) bool { return state[id] },
		func(id string, enabled bool) error {
			state[id] = enabled
			return nil
		},
	)
	if err := communitypulse.Register(registry); err != nil {
		t.Fatalf("Register() error = %v", err)
	}
	return registry, state
}

func newDatabase(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open("file:communitypulse?mode=memory&cache=shared"), &gorm.Config{
		Logger:                                   logger.Default.LogMode(logger.Silent),
		DisableForeignKeyConstraintWhenMigrating: true,
	})
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("database handle: %v", err)
	}
	sqlDB.SetMaxOpenConns(1)
	t.Cleanup(func() { _ = sqlDB.Close() })
	if err := db.AutoMigrate(&store.User{}, &store.Category{}, &store.Topic{}, &store.Post{}); err != nil {
		t.Fatalf("migrate database: %v", err)
	}
	return db
}

func TestDefinitionAndConfiguration(t *testing.T) {
	registry, _ := newRegistry(t)
	catalog := registry.Catalog()
	if len(catalog) != 1 {
		t.Fatalf("Catalog() length = %d", len(catalog))
	}
	definition := catalog[0].Definition
	if definition.ID != communitypulse.ID || definition.Version != communitypulse.Version || !definition.Official {
		t.Fatalf("definition = %+v", definition)
	}
	if definition.Navigation == nil || definition.Navigation.Path != communitypulse.NavigationPath {
		t.Fatalf("navigation = %+v", definition.Navigation)
	}
	if catalog[0].Enabled {
		t.Fatal("community-pulse should default to disabled without persisted state")
	}

	got, err := registry.NormalizeConfig(communitypulse.ID, plugin.Config{"recentLimit": float64(0), "unknown": true})
	if err != nil {
		t.Fatalf("NormalizeConfig() error = %v", err)
	}
	if !reflect.DeepEqual(got, plugin.Config{"recentLimit": 0}) {
		t.Fatalf("NormalizeConfig() = %#v", got)
	}
	defaults, err := registry.NormalizeConfig(communitypulse.ID, nil)
	if err != nil || defaults["recentLimit"] != 3 {
		t.Fatalf("default config = %+v, %v", defaults, err)
	}
	for _, invalid := range []any{-1, 11, 1.5, "3", nil} {
		if _, err := registry.NormalizeConfig(communitypulse.ID, plugin.Config{"recentLimit": invalid}); err == nil {
			t.Errorf("NormalizeConfig(%v) error = nil", invalid)
		}
	}
}

func TestSummaryAndTopicAfterCreateHook(t *testing.T) {
	db := newDatabase(t)
	now := time.Now().UTC()
	users := []store.User{
		{Username: "active", Email: "active@example.com", PasswordHash: "test", LastSeenAt: now},
		{Username: "old", Email: "old@example.com", PasswordHash: "test", LastSeenAt: now.AddDate(0, 0, -8)},
	}
	if err := db.Create(&users).Error; err != nil {
		t.Fatal(err)
	}
	category := store.Category{Slug: "general", Name: "General"}
	if err := db.Create(&category).Error; err != nil {
		t.Fatal(err)
	}
	topics := []store.Topic{
		{CategoryID: category.ID, UserID: users[0].ID, Title: "Public topic", Visibility: "public", CreatedAt: now.Add(-time.Hour)},
		{CategoryID: category.ID, UserID: users[0].ID, Title: "Login topic", Visibility: "login", CreatedAt: now},
		{CategoryID: category.ID, UserID: users[0].ID, Title: "Deleted topic", Visibility: "public", Deleted: true, CreatedAt: now.Add(time.Hour)},
	}
	if err := db.Create(&topics).Error; err != nil {
		t.Fatal(err)
	}
	posts := []store.Post{
		{TopicID: topics[0].ID, UserID: users[0].ID, RawBody: "public", CreatedAt: now},
		{TopicID: topics[0].ID, UserID: users[0].ID, RawBody: "deleted", Deleted: true, CreatedAt: now},
	}
	if err := db.Create(&posts).Error; err != nil {
		t.Fatal(err)
	}

	registry, _ := newRegistry(t)
	if err := registry.SetEnabled(communitypulse.ID, true); err != nil {
		t.Fatal(err)
	}
	navigation := registry.Navigation()
	if len(navigation) != 1 || navigation[0].PluginID != communitypulse.ID {
		t.Fatalf("enabled navigation = %+v", navigation)
	}

	results, err := registry.Emit(context.Background(), &plugin.Context{DB: db}, plugin.HookTopicAfterCreate, plugin.TopicAfterCreatePayload{Topic: &topics[0]})
	if err != nil {
		t.Fatalf("Emit() error = %v", err)
	}
	if len(results) != 1 || results[0].PluginID != communitypulse.ID {
		t.Fatalf("Emit() results = %+v", results)
	}
	hookResult, ok := results[0].Value.(communitypulse.TopicAfterCreateResult)
	if !ok || hookResult.ObservedTopics != 1 {
		t.Fatalf("hook result = %#v", results[0].Value)
	}
	if invalidResults, err := registry.Emit(context.Background(), nil, plugin.HookTopicAfterCreate, &topics[0]); err == nil || len(invalidResults) != 0 {
		t.Fatalf("invalid-payload Emit() = %+v, %v", invalidResults, err)
	}

	response := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodGet, "/api/plugins/community-pulse/summary", nil)
	registry.Handler(communitypulse.ID, &plugin.Context{DB: db}).ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("GET summary status = %d, body = %s", response.Code, response.Body.String())
	}
	if contentType := response.Header().Get("Content-Type"); contentType != "application/json; charset=utf-8" {
		t.Fatalf("Content-Type = %q", contentType)
	}
	var envelope struct {
		OK    bool                   `json:"ok"`
		Data  communitypulse.Summary `json:"data"`
		Error string                 `json:"error"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &envelope); err != nil {
		t.Fatalf("decode summary: %v", err)
	}
	if !envelope.OK || envelope.Error != "" {
		t.Fatalf("summary envelope = %+v", envelope)
	}
	summary := envelope.Data
	if summary.Users != 2 || summary.Topics != 2 || summary.Posts != 1 || summary.Categories != 1 || summary.ActiveUsers7d != 1 {
		t.Fatalf("summary counts = %+v", summary)
	}
	if len(summary.RecentTopics) != 1 || summary.RecentTopics[0].Title != "Public topic" {
		t.Fatalf("recent public topics = %+v", summary.RecentTopics)
	}
	if summary.ObservedTopics != 1 || summary.LastCreatedAt == nil || !summary.LastCreatedAt.Equal(topics[0].CreatedAt) {
		t.Fatalf("hook observations = %+v", summary)
	}

	if err := registry.SetEnabled(communitypulse.ID, false); err != nil {
		t.Fatal(err)
	}
	disabledResults, err := registry.Emit(context.Background(), nil, plugin.HookTopicAfterCreate, plugin.TopicAfterCreatePayload{Topic: &topics[0]})
	if err != nil || len(disabledResults) != 0 {
		t.Fatalf("disabled Emit() = %+v, %v", disabledResults, err)
	}
	disabledResponse := httptest.NewRecorder()
	registry.Handler(communitypulse.ID, &plugin.Context{DB: db}).ServeHTTP(disabledResponse, request)
	if disabledResponse.Code != http.StatusNotFound || !strings.Contains(disabledResponse.Body.String(), `"ok":false`) {
		t.Fatalf("disabled GET summary = %d %s", disabledResponse.Code, disabledResponse.Body.String())
	}
}

func TestSummaryRouteConfigurationAndErrors(t *testing.T) {
	db := newDatabase(t)
	if err := db.Create(&store.Topic{Title: "Visible", Visibility: "public", CreatedAt: time.Now().UTC()}).Error; err != nil {
		t.Fatal(err)
	}
	registry, _ := newRegistry(t)
	if err := registry.SetEnabled(communitypulse.ID, true); err != nil {
		t.Fatal(err)
	}

	zeroLimit := httptest.NewRecorder()
	registry.Handler(communitypulse.ID, &plugin.Context{DB: db, Settings: plugin.Config{"recentLimit": float64(0)}}).
		ServeHTTP(zeroLimit, httptest.NewRequest(http.MethodGet, "/api/plugins/community-pulse/summary", nil))
	if zeroLimit.Code != http.StatusOK || !strings.Contains(zeroLimit.Body.String(), `"recentTopics":[]`) {
		t.Fatalf("zero-limit response = %d %s", zeroLimit.Code, zeroLimit.Body.String())
	}

	invalidConfig := httptest.NewRecorder()
	registry.Handler(communitypulse.ID, &plugin.Context{DB: db, Settings: plugin.Config{"recentLimit": "invalid"}}).
		ServeHTTP(invalidConfig, httptest.NewRequest(http.MethodGet, "/api/plugins/community-pulse/summary", nil))
	if invalidConfig.Code != http.StatusInternalServerError {
		t.Fatalf("invalid-config status = %d", invalidConfig.Code)
	}

	noDatabase := httptest.NewRecorder()
	registry.Handler(communitypulse.ID, nil).
		ServeHTTP(noDatabase, httptest.NewRequest(http.MethodGet, "/api/plugins/community-pulse/summary", nil))
	if noDatabase.Code != http.StatusServiceUnavailable {
		t.Fatalf("nil-database status = %d", noDatabase.Code)
	}

	methodNotAllowed := httptest.NewRecorder()
	registry.Handler(communitypulse.ID, &plugin.Context{DB: db}).
		ServeHTTP(methodNotAllowed, httptest.NewRequest(http.MethodPost, "/api/plugins/community-pulse/summary", nil))
	if methodNotAllowed.Code != http.StatusMethodNotAllowed || methodNotAllowed.Header().Get("Allow") != http.MethodGet ||
		!strings.Contains(methodNotAllowed.Body.String(), `"ok":false`) {
		t.Fatalf("POST summary = %d %s", methodNotAllowed.Code, methodNotAllowed.Body.String())
	}

	notFound := httptest.NewRecorder()
	registry.Handler(communitypulse.ID, &plugin.Context{DB: db}).
		ServeHTTP(notFound, httptest.NewRequest(http.MethodGet, "/api/plugins/community-pulse/other", nil))
	if notFound.Code != http.StatusNotFound {
		t.Fatalf("unknown-route status = %d", notFound.Code)
	}
}
