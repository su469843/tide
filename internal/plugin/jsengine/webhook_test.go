package jsengine

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

func webhookPlugin(t *testing.T) *Plugin {
	t.Helper()
	p, err := LoadDir(filepath.Join("..", "..", "..", "plugins", "tide_webhook"))
	if err != nil {
		t.Fatalf("load webhook plugin: %v", err)
	}
	return p
}

func TestWebhookPluginLoadsAndRegistersHooks(t *testing.T) {
	p := webhookPlugin(t)
	built := p.Build()
	for _, name := range []string{
		plugin.HookTopicAfterCreate,
		plugin.HookPostAfterCreate,
		plugin.HookUserRegistered,
		plugin.HookCheckinAfter,
	} {
		if built.Hooks[name] == nil {
			t.Fatalf("webhook plugin did not register hook %s", name)
		}
	}
}

func TestWebhookAdminSettingsRequiresAdmin(t *testing.T) {
	p := webhookPlugin(t)
	db := testDB(t)
	member := testUser(t, db, "webhook-member", 0)
	req := httptest.NewRequest(http.MethodGet, "/admin/settings", nil)
	rec := httptest.NewRecorder()
	p.Build().Routes(&plugin.Context{DB: db, User: member}).ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("member should not read webhook settings, got %d", rec.Code)
	}
}

func TestWebhookAdminSettingsValidation(t *testing.T) {
	p := webhookPlugin(t)
	db := testDB(t)
	admin := testUser(t, db, "webhook-admin", 0)
	admin.Role = "admin"
	if err := db.Save(admin).Error; err != nil {
		t.Fatalf("save admin: %v", err)
	}

	// 非法地址被拒绝。
	req := httptest.NewRequest(http.MethodPut, "/admin/settings", bytes.NewBufferString(`{"enabled":true,"url":"http://example.com/hook"}`))
	rec := httptest.NewRecorder()
	p.Build().Routes(&plugin.Context{DB: db, User: admin}).ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("http url should be rejected, got %d", rec.Code)
	}

	// 合法配置保存成功并落库。
	req = httptest.NewRequest(http.MethodPut, "/admin/settings", bytes.NewBufferString(`{"enabled":true,"url":"https://example.com/hook","format":"generic","events":{"topic":true,"post":false,"user":true,"checkin":true}}`))
	rec = httptest.NewRecorder()
	p.Build().Routes(&plugin.Context{DB: db, User: admin}).ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("save webhook settings failed: %d %s", rec.Code, rec.Body.String())
	}
	raw := store.GetSetting(db, "plugin.tide_webhook.config", "")
	if raw == "" || !bytes.Contains([]byte(raw), []byte("example.com/hook")) {
		t.Fatalf("config not persisted: %q", raw)
	}
}

func TestWebhookDisabledHookIsNoop(t *testing.T) {
	p := webhookPlugin(t)
	db := testDB(t)
	hook := p.Build().Hooks[plugin.HookTopicAfterCreate]
	topic := &store.Topic{ID: 42, Title: "禁用时不推送", RawBody: "正文"}
	out, err := hook(context.Background(), &plugin.Context{DB: db, Settings: plugin.Config{}}, plugin.TopicAfterCreatePayload{Topic: topic})
	if err != nil {
		t.Fatalf("disabled hook should not error: %v", err)
	}
	if out != nil {
		t.Fatalf("disabled hook should return nil, got %#v", out)
	}
}

func TestTopicHookPayload(t *testing.T) {
	topic := &store.Topic{ID: 7, Title: "标题", RawBody: "很长很长的正文", CategoryID: 3, UserID: 9}
	raw, err := hookPayloadJSON(plugin.HookTopicAfterCreate, plugin.TopicAfterCreatePayload{Topic: topic})
	if err != nil {
		t.Fatalf("payload: %v", err)
	}
	var payload map[string]any
	if err := json.Unmarshal([]byte(raw), &payload); err != nil {
		t.Fatalf("decode payload: %v", err)
	}
	if payload["title"] != "标题" || payload["id"].(float64) != 7 {
		t.Fatalf("topic payload = %v", payload)
	}
}
