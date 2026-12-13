package appcenter

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

func testDB(t *testing.T) *gorm.DB {
	t.Helper()
	dsn := "file:" + strings.ReplaceAll(t.Name(), "/", "-") + "?mode=memory&cache=shared"
	db, err := gorm.Open(sqlite.Open(dsn), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	if err := store.Migrate(db); err != nil {
		t.Fatal(err)
	}
	return db
}

func testUser(t *testing.T, db *gorm.DB, name, role string) *store.User {
	t.Helper()
	user := store.User{
		Username: name, Nickname: name, Email: name + "@example.com",
		PasswordHash: "hash", Role: role, Status: "active",
	}
	if err := db.Create(&user).Error; err != nil {
		t.Fatal(err)
	}
	user.Hydrate()
	return &user
}

// testHostVersion 模拟 VERSION 注入的站点版本（api.appVersion）。
const testHostVersion = "0.30.0"

func testRuntime(t *testing.T, db *gorm.DB, user *store.User, mode, hub string) *plugin.Context {
	t.Helper()
	settings, err := normalizeConfig(plugin.Config{ConfigMode: mode, ConfigHubURL: hub, ConfigCacheMinutes: 10})
	if err != nil {
		t.Fatal(err)
	}
	return &plugin.Context{DB: db, Settings: settings, User: user, AppVersion: testHostVersion}
}

// runtimeFromDB 按数据库里持久化的应用中心配置构造请求上下文，用于验证
// 「PUT 设置切换模式后，下一个请求看到新模式」的真实链路。
func runtimeFromDB(t *testing.T, db *gorm.DB, user *store.User) *plugin.Context {
	t.Helper()
	var raw plugin.Config
	if stored := store.GetSetting(db, "plugin."+ID+".config", ""); stored != "" {
		if err := json.Unmarshal([]byte(stored), &raw); err != nil {
			t.Fatalf("decode stored app-center config: %v", err)
		}
	}
	settings, err := normalizeConfig(raw)
	if err != nil {
		t.Fatalf("normalize stored app-center config: %v", err)
	}
	return &plugin.Context{DB: db, Settings: settings, User: user, AppVersion: testHostVersion}
}

func request(t *testing.T, svc *service, runtime *plugin.Context, method, path string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var payload *bytes.Reader
	if body == nil {
		payload = bytes.NewReader(nil)
	} else {
		encoded, err := json.Marshal(body)
		if err != nil {
			t.Fatal(err)
		}
		payload = bytes.NewReader(encoded)
	}
	req := httptest.NewRequest(method, path, payload)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	svc.routes(runtime).ServeHTTP(rec, req)
	return rec
}

func responseData(t *testing.T, rec *httptest.ResponseRecorder) map[string]any {
	t.Helper()
	var envelope struct {
		OK    bool           `json:"ok"`
		Data  map[string]any `json:"data"`
		Error string         `json:"error"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &envelope); err != nil {
		t.Fatalf("decode response: %v: %s", err, rec.Body.String())
	}
	if rec.Code != http.StatusOK || !envelope.OK {
		t.Fatalf("response = %d %s", rec.Code, rec.Body.String())
	}
	return envelope.Data
}

func responseError(t *testing.T, rec *httptest.ResponseRecorder) string {
	t.Helper()
	var envelope struct {
		Error string `json:"error"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &envelope); err != nil {
		t.Fatalf("decode error response: %v: %s", err, rec.Body.String())
	}
	return envelope.Error
}

// TestClientModeReadOnlyRouting 覆盖 P5：client 模式不是「路由不存在」，
// 而是「路由存在但只读」。Hub 构建里管理接口始终挂载，除设置入口外返回
// 403 当前为只读模式；开源客户端构建仍不含这些实现，保持 404。
func TestClientModeReadOnlyRouting(t *testing.T) {
	db := testDB(t)
	member := testUser(t, db, "reader", "member")
	svc := &service{cache: map[string]remoteCacheEntry{}}
	runtime := testRuntime(t, db, member, ModeClient, "https://hub.invalid")

	// 公开浏览接口在任何构建、任何模式下都可用（测试里 Hub 不可达，故为 503）。
	if rec := request(t, svc, runtime, http.MethodGet, "/catalog", nil); rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("client catalog status = %d %s", rec.Code, rec.Body.String())
	}
	if rec := request(t, svc, runtime, http.MethodGet, "/me", nil); rec.Code != http.StatusOK {
		t.Fatalf("client me status = %d %s", rec.Code, rec.Body.String())
	}

	app := App{OwnerID: member.ID, Slug: "readonly-app", Kind: KindPlugin, Name: "只读应用", Status: AppDraft}
	if err := db.Create(&app).Error; err != nil {
		t.Fatal(err)
	}
	writes := []struct {
		method string
		path   string
		body   any
	}{
		{http.MethodPost, "/developers/apply", map[string]any{
			"displayName": "只读用户", "realName": "李四", "contact": "reader@example.com",
			"experience": "这是用于测试只读模式的一段开发者经历说明。",
		}},
		{http.MethodPost, "/apps", map[string]any{"name": "不可发布", "slug": "not-allowed"}},
		{http.MethodPut, fmt.Sprintf("/apps/%d", app.ID), map[string]any{"name": "改名", "slug": "renamed"}},
		{http.MethodPost, fmt.Sprintf("/apps/%d/versions", app.ID), map[string]any{"version": "1.0.1"}},
		{http.MethodPost, fmt.Sprintf("/apps/%d/submit", app.ID), map[string]any{}},
		{http.MethodPost, fmt.Sprintf("/apps/%d/archive", app.ID), map[string]any{}},
	}
	for _, write := range writes {
		rec := request(t, svc, runtime, write.method, write.path, write.body)
		if Edition == "hub" {
			// Hub 构建：路由已挂载，只读模式下由 handler 回 403。
			if rec.Code != http.StatusForbidden {
				t.Fatalf("client %s %s status = %d %s", write.method, write.path, rec.Code, rec.Body.String())
			}
			continue
		}
		// 开源客户端构建：Hub 实现不在二进制里。PUT /apps/{id} 与公开详情
		// GET /apps/{slug} 同路径，未挂载写路由时 chi 报 405；其余为 404。
		if rec.Code != http.StatusNotFound && rec.Code != http.StatusMethodNotAllowed {
			t.Fatalf("client %s %s status = %d %s", write.method, write.path, rec.Code, rec.Body.String())
		}
	}

	admin := testUser(t, db, "clientadmin", "admin")
	adminRT := testRuntime(t, db, admin, ModeClient, "https://hub.invalid")
	adminPaths := []struct {
		method string
		path   string
		body   any
	}{
		{http.MethodGet, "/admin/overview", nil},
		{http.MethodGet, "/admin/extensions", nil},
		{http.MethodPut, fmt.Sprintf("/admin/extensions/%s", app.Slug), map[string]any{"enabled": true}},
		{http.MethodGet, "/admin/apps", nil},
		{http.MethodPut, fmt.Sprintf("/admin/apps/%d/review", app.ID), map[string]any{"action": "approve"}},
	}
	if Edition == "hub" {
		// 只读模式下其余管理接口是 403 而不是 404。
		for _, write := range adminPaths {
			rec := request(t, svc, adminRT, write.method, write.path, write.body)
			if rec.Code != http.StatusForbidden {
				t.Fatalf("client %s %s status = %d %s", write.method, write.path, rec.Code, rec.Body.String())
			}
			if message := responseError(t, rec); message != readOnlyMessage {
				t.Fatalf("client %s %s error = %q, want %q", write.method, write.path, message, readOnlyMessage)
			}
		}
		if rec := request(t, svc, runtime, http.MethodGet, "/hub/catalog", nil); rec.Code != http.StatusForbidden {
			t.Fatalf("client hub catalog status = %d %s", rec.Code, rec.Body.String())
		}
		// 设置入口在只读模式下仍可读写，否则实例会被永久锁在 client 模式。
		if rec := request(t, svc, adminRT, http.MethodGet, "/admin/settings", nil); rec.Code != http.StatusOK {
			t.Fatalf("client admin settings read = %d %s", rec.Code, rec.Body.String())
		}
		if rec := request(t, svc, adminRT, http.MethodPut, "/admin/settings", map[string]any{
			"mode": ModeHub, "hubUrl": "https://hub.invalid", "cacheMinutes": 10,
		}); rec.Code != http.StatusOK {
			t.Fatalf("client admin settings write = %d %s", rec.Code, rec.Body.String())
		}
		return
	}

	for _, write := range adminPaths {
		rec := request(t, svc, adminRT, write.method, write.path, write.body)
		if rec.Code != http.StatusNotFound {
			t.Fatalf("client %s %s status = %d %s", write.method, write.path, rec.Code, rec.Body.String())
		}
	}
	if rec := request(t, svc, runtime, http.MethodGet, "/hub/catalog", nil); rec.Code != http.StatusNotFound {
		t.Fatalf("client hub catalog status = %d %s", rec.Code, rec.Body.String())
	}
}

func TestNormalizeConfig(t *testing.T) {
	settings, err := normalizeConfig(plugin.Config{})
	if err != nil {
		t.Fatal(err)
	}
	if settings[ConfigMode] != ModeClient || settings[ConfigHubURL] != defaultHubURL {
		t.Fatalf("default settings = %+v", settings)
	}
	if _, err := normalizeConfig(plugin.Config{ConfigMode: "invalid"}); err == nil {
		t.Fatal("expected invalid mode error")
	}
	if _, err := normalizeConfig(plugin.Config{ConfigHubURL: "http://example.com"}); err == nil {
		t.Fatal("expected insecure hub URL error")
	}
	if _, err := normalizeConfig(plugin.Config{ConfigCacheMinutes: 0}); err == nil {
		t.Fatal("expected cache minutes error")
	}
}
