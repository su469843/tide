package api

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/hk0/tide/internal/cache"
	"github.com/hk0/tide/internal/config"
	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

type queryCounter struct {
	mu sync.Mutex
	n  int
}

func (q *queryCounter) Printf(string, ...interface{}) {
	q.mu.Lock()
	q.n++
	q.mu.Unlock()
}

func (q *queryCounter) reset() {
	q.mu.Lock()
	q.n = 0
	q.mu.Unlock()
}

func (q *queryCounter) count() int {
	q.mu.Lock()
	defer q.mu.Unlock()
	return q.n
}

func newTestServer(t *testing.T) (*Server, *gorm.DB, *queryCounter) {
	t.Helper()
	q := &queryCounter{}
	dsn := fmt.Sprintf("file:%s?mode=memory&cache=shared", strings.NewReplacer("/", "_", " ", "_").Replace(t.Name()))
	db, err := gorm.Open(sqlite.Open(dsn), &gorm.Config{
		Logger: logger.New(q, logger.Config{
			SlowThreshold:             time.Second,
			LogLevel:                  logger.Info,
			IgnoreRecordNotFoundError: true,
		}),
	})
	if err != nil {
		t.Fatalf("open test db: %v", err)
	}
	if err := store.Migrate(db); err != nil {
		t.Fatalf("migrate test db: %v", err)
	}
	q.reset()
	return New(config.Default(), db), db, q
}

func TestLoadUserIsLazyAndCachedPerRequest(t *testing.T) {
	server, db, q := newTestServer(t)
	var adminGroup store.UserGroup
	if err := db.Where("slug = ?", "admin").First(&adminGroup).Error; err != nil {
		t.Fatalf("load admin group: %v", err)
	}
	admin := store.User{
		Username: "admin", Email: "admin@example.test", Nickname: "Admin",
		PasswordHash: "x", Role: "admin", GroupID: adminGroup.ID, Status: "active",
		CreatedAt: time.Now(), LastSeenAt: time.Now(),
	}
	if err := db.Create(&admin).Error; err != nil {
		t.Fatalf("create admin: %v", err)
	}
	if err := db.Create(&store.Session{Token: "token-1", UserID: admin.ID, ExpiresAt: time.Now().Add(time.Hour)}).Error; err != nil {
		t.Fatalf("create session: %v", err)
	}
	q.reset()

	var got *store.User
	var permitted bool
	handler := server.loadUser(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		first := currentUser(r)
		second := currentUser(r)
		sessionA := currentSession(r)
		sessionB := currentSession(r)
		got = first
		permitted = second != nil && second.HasPermission(store.PermAdminAccess)
		if sessionA == nil || sessionB != sessionA {
			t.Errorf("session should be cached across calls")
		}
	}))
	req := httptest.NewRequest(http.MethodGet, "/api/topics", nil)
	req.AddCookie(&http.Cookie{Name: sessionCookie, Value: "token-1"})
	handler.ServeHTTP(httptest.NewRecorder(), req)

	if got == nil || got.ID != admin.ID {
		t.Fatalf("current user = %+v, want id %d", got, admin.ID)
	}
	if got.Group == nil || got.Group.ID != adminGroup.ID {
		t.Fatalf("group was not joined: %+v", got.Group)
	}
	if !permitted {
		t.Fatal("admin permission check failed")
	}
	if n := q.count(); n != 2 {
		t.Fatalf("query count = %d, want 2 (session + user/group join)", n)
	}
}

func TestLoadUserSkipsDBWhenUserUnused(t *testing.T) {
	server, _, q := newTestServer(t)
	q.reset()

	handler := server.loadUser(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {}))
	req := httptest.NewRequest(http.MethodGet, "/api/categories", nil)
	req.AddCookie(&http.Cookie{Name: sessionCookie, Value: "token-unused"})
	handler.ServeHTTP(httptest.NewRecorder(), req)

	if n := q.count(); n != 0 {
		t.Fatalf("query count = %d, want 0 when the route never reads the user", n)
	}
}

func TestListTopicsBatchesRelationsAndTrimsBody(t *testing.T) {
	server, db, q := newTestServer(t)
	var group store.UserGroup
	if err := db.Where("slug = ?", "member").First(&group).Error; err != nil {
		t.Fatalf("load member group: %v", err)
	}
	author := store.User{
		Username: "author", Email: "author@example.test", Nickname: "Author",
		PasswordHash: "x", Role: "member", GroupID: group.ID, Status: "active",
		CreatedAt: time.Now(), LastSeenAt: time.Now(),
	}
	if err := db.Create(&author).Error; err != nil {
		t.Fatalf("create author: %v", err)
	}
	cat := store.Category{Slug: "general", Name: "General"}
	if err := db.Create(&cat).Error; err != nil {
		t.Fatalf("create category: %v", err)
	}
	body := strings.Repeat("long body content ", 200)
	topics := make([]store.Topic, 0, 60)
	for i := 0; i < 60; i++ {
		topics = append(topics, store.Topic{
			CategoryID: cat.ID, UserID: author.ID, Title: fmt.Sprintf("Topic %02d", i),
			RawBody: "![cover](/uploads/cover.png) " + body, BodyHTML: "<p>" + body + "</p>",
			Visibility: "public", LastPostAt: time.Now(), CreatedAt: time.Now(), UpdatedAt: time.Now(),
		})
	}
	topics[0].LastPostAt = time.Now().Add(time.Minute)
	if err := db.Create(&topics).Error; err != nil {
		t.Fatalf("create topics: %v", err)
	}
	tag := store.Tag{Name: "Go", Slug: "go"}
	if err := db.Create(&tag).Error; err != nil {
		t.Fatalf("create tag: %v", err)
	}
	if err := db.Model(&topics[0]).Association("Tags").Append(&tag); err != nil {
		t.Fatalf("attach tag: %v", err)
	}
	q.reset()

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/topics?size=500", nil)
	server.listTopics(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body = %s", rec.Code, rec.Body.String())
	}
	var resp struct {
		OK   bool `json:"ok"`
		Data struct {
			Items []store.Topic `json:"items"`
			Total int64         `json:"total"`
			Page  int           `json:"page"`
			Size  int           `json:"size"`
		} `json:"data"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if !resp.OK || resp.Data.Total != 60 || len(resp.Data.Items) != 50 || resp.Data.Size != 50 {
		t.Fatalf("unexpected page = ok:%v total:%d items:%d size:%d",
			resp.OK, resp.Data.Total, len(resp.Data.Items), resp.Data.Size)
	}
	var tagged bool
	for _, item := range resp.Data.Items {
		if item.BodyHTML != "" {
			t.Fatalf("topic %d leaked bodyHtml", item.ID)
		}
		if len([]rune(item.RawBody)) > topicListBodyLimit+1 {
			t.Fatalf("topic %d rawBody not trimmed: %d runes", item.ID, len([]rune(item.RawBody)))
		}
		if item.User == nil || item.User.ID != author.ID {
			t.Fatalf("topic %d missing joined user", item.ID)
		}
		if item.Category == nil || item.Category.ID != cat.ID {
			t.Fatalf("topic %d missing joined category", item.ID)
		}
		if item.Cover != "/uploads/cover.png" {
			t.Fatalf("topic %d cover = %q", item.ID, item.Cover)
		}
		if item.ID == topics[0].ID && len(item.Tags) == 1 {
			tagged = true
		}
	}
	if !tagged {
		t.Fatal("tagged topic was not preloaded with its tag")
	}
	if n := q.count(); n > 4 {
		t.Fatalf("query count = %d, want <= 4 (count + joined topics + many2many tags)", n)
	}

	adminReq := httptest.NewRequest(http.MethodGet, "/api/topics?size=500", nil)
	adminReq = adminReq.WithContext(context.WithValue(adminReq.Context(), ctxUserKey, &store.User{Role: "admin"}))
	adminRec := httptest.NewRecorder()
	server.listTopics(adminRec, adminReq)
	var adminResp struct {
		Data struct {
			Items []store.Topic `json:"items"`
		} `json:"data"`
	}
	if err := json.Unmarshal(adminRec.Body.Bytes(), &adminResp); err != nil {
		t.Fatalf("decode admin response: %v", err)
	}
	if len(adminResp.Data.Items) == 0 {
		t.Fatal("admin response has no items")
	}
	if len([]rune(adminResp.Data.Items[0].RawBody)) <= topicListBodyLimit {
		t.Fatal("content manager should receive the full raw body for editing")
	}
	if adminResp.Data.Items[0].BodyHTML != "" {
		t.Fatal("content manager response should still omit bodyHtml")
	}
}

func TestSiteInfoIgnoresStaleVersionCache(t *testing.T) {
	server, _, _ := newTestServer(t)
	c, err := cache.New(cache.Config{Driver: "memory", TTL: 60, Prefix: "tide:"})
	if err != nil {
		t.Fatalf("cache: %v", err)
	}
	server.cacheMu.Lock()
	server.cache = c
	server.cacheMu.Unlock()
	t.Cleanup(func() {
		server.cacheMu.Lock()
		server.cache = nil
		server.cacheMu.Unlock()
	})

	old := appVersion
	appVersion = "0.13.10"
	t.Cleanup(func() { appVersion = old })

	c.Set(context.Background(), "site:info", []byte(`{"name":"stale-cache","version":"0.13.9"}`), time.Minute)

	w := httptest.NewRecorder()
	server.siteInfo(w, httptest.NewRequest("GET", "/api/site", nil))
	var body struct {
		Data struct {
			Name    string `json:"name"`
			Version string `json:"version"`
		} `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if body.Data.Version != "0.13.10" {
		t.Fatalf("stale cache should be rebuilt, got version %q", body.Data.Version)
	}
	if body.Data.Name == "stale-cache" {
		t.Fatalf("stale cache should not be served after upgrade")
	}
}

// TestSiteInfoPluginHomeSlot 校验 /api/site 的 pluginHome 只返回 slot=home 的
// 启用插件导航，且不混入 header 槽的存量入口。
func TestSiteInfoPluginHomeSlot(t *testing.T) {
	server, _, _ := newTestServer(t)

	register := func(id, label, path, slot string) {
		t.Helper()
		if err := server.plugins.Register(plugin.Plugin{
			Definition: plugin.Definition{
				ID:       id,
				Name:     label,
				Version:  "1.0.0",
				Official: true,
				Defaults: plugin.Config{},
				Navigation: &plugin.Navigation{
					Label: label,
					Path:  path,
					Slot:  slot,
				},
			},
		}); err != nil {
			t.Fatalf("register %s: %v", id, err)
		}
		if err := server.plugins.SetEnabled(id, true); err != nil {
			t.Fatalf("enable %s: %v", id, err)
		}
	}
	register("home-one", "首页入口一", "/apps/home-one", plugin.NavSlotHome)
	register("home-two", "首页入口二", "/apps/home-two", plugin.NavSlotHome)
	register("head-one", "顶部入口", "/apps/head-one", "")

	w := httptest.NewRecorder()
	server.siteInfo(w, httptest.NewRequest("GET", "/api/site", nil))
	var body struct {
		Data struct {
			PluginHome []struct {
				PluginID string `json:"pluginId"`
				Label    string `json:"label"`
				Path     string `json:"path"`
				Slot     string `json:"slot"`
			} `json:"pluginHome"`
			PluginNav []struct {
				PluginID string `json:"pluginId"`
				Slot     string `json:"slot"`
			} `json:"pluginNav"`
		} `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if len(body.Data.PluginHome) != 2 {
		t.Fatalf("pluginHome = %+v, want 2 entries", body.Data.PluginHome)
	}
	if body.Data.PluginHome[0].PluginID != "home-one" || body.Data.PluginHome[1].PluginID != "home-two" {
		t.Fatalf("pluginHome order = %+v, want [home-one home-two]", body.Data.PluginHome)
	}
	for _, nav := range body.Data.PluginHome {
		if nav.Slot != plugin.NavSlotHome {
			t.Fatalf("pluginHome slot = %q, want home", nav.Slot)
		}
	}
	// home 槽入口不能混进顶部导航 / 悬浮菜单（pluginNav），否则既占 tab 又重复。
	for _, nav := range body.Data.PluginNav {
		if nav.PluginID == "home-one" || nav.PluginID == "home-two" {
			t.Fatalf("pluginNav must exclude home slot plugin %q", nav.PluginID)
		}
	}
}
