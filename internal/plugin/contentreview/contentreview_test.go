package contentreview

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

func TestNormalizeConfig(t *testing.T) {
	cfg, err := normalizeConfig(plugin.Config{})
	if err != nil {
		t.Fatal(err)
	}
	if cfg["enabled"] != false || cfg["endpoint"] != defaultEndpoint || cfg["failOpen"] != true {
		t.Fatalf("defaults = %#v", cfg)
	}
	if _, err := normalizeConfig(plugin.Config{"endpoint": "http://example.com"}); err == nil {
		t.Fatal("expected HTTP endpoint rejection")
	}
	if _, err := normalizeConfig(plugin.Config{"endpoint": "https://user@example.com"}); err == nil {
		t.Fatal("expected credential rejection")
	}
	if _, err := normalizeConfig(plugin.Config{"scene": "unknown"}); err == nil {
		t.Fatal("expected invalid scene rejection")
	}
	got, err := normalizeConfig(plugin.Config{
		"enabled": true, "endpoint": "https://review.example.com/", "failOpen": false,
		"textEnabled": true, "imageEnabled": false, "scene": "article",
	})
	if err != nil {
		t.Fatal(err)
	}
	if got["endpoint"] != "https://review.example.com" || got["enabled"] != true || got["imageEnabled"] != false {
		t.Fatalf("normalized = %#v", got)
	}
}

func TestTextHookUsesGatewayAndBlocks(t *testing.T) {
	var gotPath, gotScene string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotPath = r.URL.Path
		gotScene = r.URL.Query().Get("scene")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"Response": map[string]any{"Suggestion": "Block", "Label": "Ad", "Keywords": []string{"加微信"}},
		})
	}))
	defer server.Close()

	runtime := &plugin.Context{Settings: configFromSettings(Settings{
		Enabled: true, Endpoint: server.URL, FailOpen: false, TextEnabled: true, ImageEnabled: true, Scene: "comment",
	})}
	value, err := reviewText(context.Background(), runtime, plugin.ContentBeforePublishPayload{Text: "加微信领福利", Kind: "topic"})
	if err != nil {
		t.Fatal(err)
	}
	decision := value.(plugin.ContentDecision)
	if !decision.Blocked || decision.Provider != "hk0" || decision.Reason != "加微信" {
		t.Fatalf("decision = %+v", decision)
	}
	if gotPath != "/api/moderation" || gotScene != "comment" {
		t.Fatalf("gateway path = %q scene = %q", gotPath, gotScene)
	}
}

func TestTextHookFailOpenAndDisabled(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "unavailable", http.StatusServiceUnavailable)
	}))
	defer server.Close()

	runtime := &plugin.Context{Settings: configFromSettings(Settings{Enabled: true, Endpoint: server.URL, FailOpen: true, TextEnabled: true})}
	value, err := reviewText(context.Background(), runtime, plugin.ContentBeforePublishPayload{Text: "hello", Kind: "post"})
	if err != nil {
		t.Fatal(err)
	}
	if value.(plugin.ContentDecision).Blocked {
		t.Fatal("fail-open should allow the submission")
	}

	runtime.Settings = configFromSettings(Settings{Enabled: false, Endpoint: server.URL, FailOpen: false, TextEnabled: true})
	value, err = reviewText(context.Background(), runtime, plugin.ContentBeforePublishPayload{Text: "hello", Kind: "post"})
	if err != nil || value.(plugin.ContentDecision).Blocked {
		t.Fatalf("disabled hook = %+v, %v", value, err)
	}
}

func TestImageHookUsesImageGateway(t *testing.T) {
	var gotPath string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotPath = r.URL.Path
		body, _ := io.ReadAll(r.Body)
		if !strings.Contains(string(body), `"image"`) {
			t.Errorf("request body did not contain image: %s", body)
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"Response": map[string]any{"Suggestion": "Review", "Label": "Ad", "Score": 72, "Keywords": []string{"二维码"}},
		})
	}))
	defer server.Close()

	runtime := &plugin.Context{Settings: configFromSettings(Settings{
		Enabled: true, Endpoint: server.URL, FailOpen: false, TextEnabled: true, ImageEnabled: true, Scene: "comment",
	})}
	value, err := reviewImage(context.Background(), runtime, plugin.ImageBeforePublishPayload{Data: []byte("fake-image"), Name: "a.png"})
	if err != nil {
		t.Fatal(err)
	}
	decision := value.(plugin.ImageDecision)
	if !decision.Blocked || decision.Reason != "二维码" {
		t.Fatalf("decision = %+v", decision)
	}
	if gotPath != "/api/imgmod" {
		t.Fatalf("image gateway path = %q", gotPath)
	}
}

func TestPluginRoutesRequireContentPermission(t *testing.T) {
	runtime := &plugin.Context{Settings: configFromSettings(Settings{Enabled: false})}
	handler := routes(runtime)
	req := httptest.NewRequest(http.MethodGet, "/admin/settings", nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("anonymous status = %d %s", rec.Code, rec.Body.String())
	}

	runtime.User = &store.User{Role: "admin"}
	req = httptest.NewRequest(http.MethodGet, "/admin/settings", nil)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("admin status = %d %s", rec.Code, rec.Body.String())
	}
}
