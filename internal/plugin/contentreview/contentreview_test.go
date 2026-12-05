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
	if cfg["mode"] != "normal" || cfg["trustLLM"] != true || cfg["blockOnReview"] != true || cfg["stripLinks"] != true {
		t.Fatalf("review policy defaults = %#v", cfg)
	}
	if _, err := normalizeConfig(plugin.Config{"mode": "weird"}); err == nil {
		t.Fatal("expected invalid mode rejection")
	}
	if _, err := normalizeConfig(plugin.Config{"categories": "porn,bogus"}); err == nil {
		t.Fatal("expected invalid category rejection")
	}
	policy, err := normalizeConfig(plugin.Config{"mode": "loose", "categories": "Porn, url，ad", "trustLLM": false, "blockOnReview": false, "stripLinks": false})
	if err != nil {
		t.Fatal(err)
	}
	if policy["mode"] != "loose" || policy["categories"] != "porn,url,ad" || policy["trustLLM"] != false || policy["blockOnReview"] != false || policy["stripLinks"] != false {
		t.Fatalf("normalized review policy = %#v", policy)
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

func TestTextHookReviewAndLLMPass(t *testing.T) {
	cases := []struct {
		name          string
		suggestion    string
		extra         string
		trustLLM      bool
		blockOnReview bool
		wantBlocked   bool
	}{
		{"review with llm pass is allowed", "Review", `{"llm":{"used":true,"level":"pass"}}`, true, true, false},
		{"block with llm pass is allowed", "Block", `{"llm":{"used":true,"level":"pass"}}`, true, true, false},
		{"review stays blocked when model also reviews", "Review", `{"llm":{"used":true,"level":"review"}}`, true, true, true},
		{"review allowed when blockOnReview off", "Review", `{"llm":{"used":true,"level":"review"}}`, true, false, false},
		{"block stays when trustLLM off", "Block", `{"llm":{"used":true,"level":"pass"}}`, false, true, true},
		{"keyword block stays when llm unavailable", "Block", `{"llm":{"used":false,"error":"rules_confident"}}`, true, true, true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			var gotScene, gotMode, gotCategories string
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				gotScene = r.URL.Query().Get("scene")
				gotMode = r.URL.Query().Get("mode")
				gotCategories = r.URL.Query().Get("categories")
				_ = json.NewEncoder(w).Encode(map[string]any{
					"Response": map[string]any{
						"Suggestion": tc.suggestion, "Label": "Polity",
						"Keywords": []string{"youtube"}, "Extra": tc.extra,
					},
				})
			}))
			defer server.Close()

			runtime := &plugin.Context{Settings: configFromSettings(Settings{
				Enabled: true, Endpoint: server.URL, FailOpen: false, TextEnabled: true,
				Mode: "loose", Scene: "article", Categories: "porn,ad,politics",
				TrustLLM: tc.trustLLM, BlockOnReview: tc.blockOnReview,
			})}
			value, err := reviewText(context.Background(), runtime, plugin.ContentBeforePublishPayload{Text: "hello", Kind: "topic"})
			if err != nil {
				t.Fatal(err)
			}
			if got := value.(plugin.ContentDecision).Blocked; got != tc.wantBlocked {
				t.Fatalf("blocked = %v, want %v", got, tc.wantBlocked)
			}
			if gotScene != "article" || gotMode != "loose" || gotCategories != "porn,ad,politics" {
				t.Fatalf("query scene=%q mode=%q categories=%q", gotScene, gotMode, gotCategories)
			}
		})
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
		Enabled: true, Endpoint: server.URL, FailOpen: false, TextEnabled: true, ImageEnabled: true,
		Scene: "comment", Mode: "normal", BlockOnReview: true,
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

func TestTextHookStripsLinksBeforeReview(t *testing.T) {
	var gotText string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotText = r.URL.Query().Get("text")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"Response": map[string]any{
				"Suggestion": "Block", "Label": "Polity", "Keywords": []string{"youtube"},
				"Extra": `{"llm":{"used":true,"level":"pass"}}`,
			},
		})
	}))
	defer server.Close()

	settings := Settings{
		Enabled: true, Endpoint: server.URL, FailOpen: false, TextEnabled: true,
		Mode: "normal", Scene: "comment", TrustLLM: true, BlockOnReview: true, StripLinks: true,
	}
	runtime := &plugin.Context{Settings: configFromSettings(settings)}
	payload := plugin.ContentBeforePublishPayload{
		Text: "[video](https://pan.example/1.mp4)\n[music](qishui:123)\nB 站、YouTube 仍可嵌入",
		Kind: "topic",
	}
	value, err := reviewText(context.Background(), runtime, payload)
	if err != nil {
		t.Fatal(err)
	}
	if value.(plugin.ContentDecision).Blocked {
		t.Fatalf("llm-pass keyword hit should be allowed, got %+v", value)
	}
	if strings.Contains(gotText, "http") || strings.Contains(gotText, "qishui:") {
		t.Fatalf("link targets should be stripped, gateway saw %q", gotText)
	}
	if !strings.Contains(gotText, "video") || !strings.Contains(gotText, "YouTube") {
		t.Fatalf("visible text should be preserved, gateway saw %q", gotText)
	}

	settings.StripLinks = false
	runtime.Settings = configFromSettings(settings)
	if _, err := reviewText(context.Background(), runtime, payload); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(gotText, "https://pan.example/1.mp4") {
		t.Fatalf("stripLinks off should keep link targets, gateway saw %q", gotText)
	}
}
