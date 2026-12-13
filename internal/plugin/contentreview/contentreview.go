// Package contentreview implements Tide's optional third-party content review
// plugin. The core keeps its built-in local keyword filter; this plugin only
// adds remote text and image checks through the configured HTTPS gateway.
package contentreview

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"

	"github.com/hk0/tide/internal/moderation"
	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

const (
	ID      = "content-review"
	Version = "0.1.0"

	defaultEndpoint = "https://api.hk0.cc"
	maxImageBytes   = 10 << 20
)

var validScenes = map[string]bool{
	"comment":  true,
	"nickname": true,
	"profile":  true,
	"article":  true,
}

var validModes = map[string]bool{
	"loose":  true,
	"normal": true,
	"strict": true,
}

var validCategories = map[string]bool{
	"porn":     true,
	"ad":       true,
	"politics": true,
	"violence": true,
	"illegal":  true,
	"contact":  true,
	"url":      true,
	"misc":     true,
}

// Settings is the plugin-owned configuration. No secret is required by the
// default hk0-compatible gateway, so the saved JSON is safe to return to an
// authorized administrator.
type Settings struct {
	Enabled       bool   `json:"enabled"`
	Endpoint      string `json:"endpoint"`
	FailOpen      bool   `json:"failOpen"`
	TextEnabled   bool   `json:"textEnabled"`
	ImageEnabled  bool   `json:"imageEnabled"`
	Scene         string `json:"scene"`
	Mode          string `json:"mode"`
	Categories    string `json:"categories"`
	TrustLLM      bool   `json:"trustLLM"`
	BlockOnReview bool   `json:"blockOnReview"`
	StripLinks    bool   `json:"stripLinks"`
}

func defaults() Settings {
	return Settings{
		Enabled:       false,
		Endpoint:      defaultEndpoint,
		FailOpen:      true,
		TextEnabled:   true,
		ImageEnabled:  true,
		Scene:         "comment",
		Mode:          "normal",
		Categories:    "",
		TrustLLM:      true,
		BlockOnReview: true,
		StripLinks:    true,
	}
}

var (
	mdLinkPattern = regexp.MustCompile(`\[([^\]]*)\]\([^)]*\)`)
	rawURLPattern = regexp.MustCompile(`https?://\S+`)
)

// sanitizeForReview drops link targets and bare URLs before moderation. Media
// links and platform IDs are normal forum content but match the gateway's ad
// and url keyword libraries, which can make the rules stage "confident" and
// skip the model stage, producing false blocks.
func sanitizeForReview(text string) string {
	text = mdLinkPattern.ReplaceAllString(text, "$1")
	text = rawURLPattern.ReplaceAllString(text, "")
	return strings.TrimSpace(text)
}

func New() plugin.Plugin {
	return plugin.Plugin{
		Definition: plugin.Definition{
			ID:             ID,
			Name:           "第三方内容审核",
			Version:        Version,
			Description:    "可选接入 HTTPS 内容安全网关，对主题、回复和图片做云端增强审核；停用时仅保留核心本地敏感词。",
			Official:       true,
			DefaultEnabled: true,
			Defaults:       configFromSettings(defaults()),
		},
		Routes: func(runtime *plugin.Context) http.Handler { return routes(runtime) },
		Hooks: map[string]plugin.HookFunc{
			plugin.HookContentBeforePublish: reviewText,
			plugin.HookImageBeforePublish:   reviewImage,
		},
		NormalizeConfig: normalizeConfig,
	}
}

// Register explicitly adds the compiled official plugin to a registry.
func Register(registry *plugin.Registry) error {
	return registry.Register(New())
}

func normalizeConfig(raw plugin.Config) (plugin.Config, error) {
	cfg := defaults()
	if value, ok := raw["enabled"]; ok {
		parsed, err := boolValue(value)
		if err != nil {
			return nil, errors.New("enabled must be a boolean")
		}
		cfg.Enabled = parsed
	}
	if value, ok := raw["failOpen"]; ok {
		parsed, err := boolValue(value)
		if err != nil {
			return nil, errors.New("failOpen must be a boolean")
		}
		cfg.FailOpen = parsed
	}
	if value, ok := raw["textEnabled"]; ok {
		parsed, err := boolValue(value)
		if err != nil {
			return nil, errors.New("textEnabled must be a boolean")
		}
		cfg.TextEnabled = parsed
	}
	if value, ok := raw["imageEnabled"]; ok {
		parsed, err := boolValue(value)
		if err != nil {
			return nil, errors.New("imageEnabled must be a boolean")
		}
		cfg.ImageEnabled = parsed
	}
	if value, ok := raw["endpoint"].(string); ok {
		cfg.Endpoint = strings.TrimRight(strings.TrimSpace(value), "/")
	}
	if cfg.Endpoint == "" {
		cfg.Endpoint = defaultEndpoint
	}
	u, err := url.Parse(cfg.Endpoint)
	if err != nil || !strings.EqualFold(u.Scheme, "https") || u.Host == "" || u.User != nil {
		return nil, errors.New("endpoint must be an HTTPS URL without credentials")
	}
	if value, ok := raw["scene"].(string); ok {
		cfg.Scene = strings.ToLower(strings.TrimSpace(value))
	}
	if cfg.Scene == "" {
		cfg.Scene = "comment"
	}
	if !validScenes[cfg.Scene] {
		return nil, errors.New("scene must be comment, nickname, profile, or article")
	}
	if value, ok := raw["mode"].(string); ok {
		cfg.Mode = strings.ToLower(strings.TrimSpace(value))
	}
	if cfg.Mode == "" {
		cfg.Mode = "normal"
	}
	if !validModes[cfg.Mode] {
		return nil, errors.New("mode must be loose, normal, or strict")
	}
	if value, ok := raw["categories"].(string); ok {
		normalized, err := normalizeCategories(value)
		if err != nil {
			return nil, err
		}
		cfg.Categories = normalized
	}
	if value, ok := raw["trustLLM"]; ok {
		parsed, err := boolValue(value)
		if err != nil {
			return nil, errors.New("trustLLM must be a boolean")
		}
		cfg.TrustLLM = parsed
	}
	if value, ok := raw["blockOnReview"]; ok {
		parsed, err := boolValue(value)
		if err != nil {
			return nil, errors.New("blockOnReview must be a boolean")
		}
		cfg.BlockOnReview = parsed
	}
	if value, ok := raw["stripLinks"]; ok {
		parsed, err := boolValue(value)
		if err != nil {
			return nil, errors.New("stripLinks must be a boolean")
		}
		cfg.StripLinks = parsed
	}
	return configFromSettings(cfg), nil
}

func normalizeCategories(raw string) (string, error) {
	parts := strings.FieldsFunc(raw, func(r rune) bool {
		return r == ',' || r == '，' || r == ' ' || r == '\t' || r == '\n'
	})
	seen := map[string]bool{}
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		key := strings.ToLower(strings.TrimSpace(part))
		if key == "" || seen[key] {
			continue
		}
		if !validCategories[key] {
			return "", errors.New("categories must be a subset of porn, ad, politics, violence, illegal, contact, url, misc")
		}
		seen[key] = true
		out = append(out, key)
	}
	return strings.Join(out, ","), nil
}

func settingsFromConfig(raw plugin.Config) Settings {
	cfg := defaults()
	if encoded, err := json.Marshal(raw); err == nil {
		_ = json.Unmarshal(encoded, &cfg)
	}
	if cfg.Endpoint == "" {
		cfg.Endpoint = defaultEndpoint
	}
	if cfg.Scene == "" {
		cfg.Scene = "comment"
	}
	return cfg
}

func configFromSettings(cfg Settings) plugin.Config {
	return plugin.Config{
		"enabled":       cfg.Enabled,
		"endpoint":      cfg.Endpoint,
		"failOpen":      cfg.FailOpen,
		"textEnabled":   cfg.TextEnabled,
		"imageEnabled":  cfg.ImageEnabled,
		"scene":         cfg.Scene,
		"mode":          cfg.Mode,
		"categories":    cfg.Categories,
		"trustLLM":      cfg.TrustLLM,
		"blockOnReview": cfg.BlockOnReview,
		"stripLinks":    cfg.StripLinks,
	}
}

func boolValue(value any) (bool, error) {
	switch typed := value.(type) {
	case bool:
		return typed, nil
	case string:
		switch strings.ToLower(strings.TrimSpace(typed)) {
		case "true", "1", "on", "yes":
			return true, nil
		case "false", "0", "off", "no":
			return false, nil
		}
	}
	return false, errors.New("not a boolean")
}

func reviewText(ctx context.Context, runtime *plugin.Context, raw any) (any, error) {
	payload, ok := raw.(plugin.ContentBeforePublishPayload)
	if !ok {
		return nil, errors.New("content.before_publish requires plugin.ContentBeforePublishPayload")
	}
	cfg := settingsFromConfig(runtime.Settings)
	if !cfg.Enabled || !cfg.TextEnabled || strings.TrimSpace(payload.Text) == "" {
		return plugin.ContentDecision{}, nil
	}
	text := payload.Text
	if cfg.StripLinks {
		text = sanitizeForReview(text)
	}
	if strings.TrimSpace(text) == "" {
		return plugin.ContentDecision{}, nil
	}
	res, err := moderation.Check(ctx, options(cfg), text)
	if err != nil {
		logReviewError(runtime, "text", err)
		if cfg.FailOpen {
			return plugin.ContentDecision{}, nil
		}
		return plugin.ContentDecision{Blocked: true, Provider: "hk0", Reason: "第三方审核暂不可用，请稍后再试"}, nil
	}
	if res.LLMPass && cfg.TrustLLM {
		return plugin.ContentDecision{}, nil
	}
	blocked := res.Blocked || (cfg.BlockOnReview && res.Review)
	return plugin.ContentDecision{Blocked: blocked, Provider: res.Provider, Reason: res.Reason}, nil
}

func reviewImage(ctx context.Context, runtime *plugin.Context, raw any) (any, error) {
	payload, ok := raw.(plugin.ImageBeforePublishPayload)
	if !ok {
		return nil, errors.New("image.before_publish requires plugin.ImageBeforePublishPayload")
	}
	cfg := settingsFromConfig(runtime.Settings)
	if !cfg.Enabled || !cfg.ImageEnabled || len(payload.Data) == 0 {
		return plugin.ImageDecision{}, nil
	}
	res, err := moderation.CheckImage(ctx, options(cfg), payload.Data)
	if err != nil {
		logReviewError(runtime, "image", err)
		if cfg.FailOpen {
			return plugin.ImageDecision{}, nil
		}
		return plugin.ImageDecision{Blocked: true, Provider: "hk0", Reason: "图片审核暂不可用，请稍后再试"}, nil
	}
	blocked := res.Blocked || (cfg.BlockOnReview && res.Review)
	return plugin.ImageDecision{Blocked: blocked, Provider: res.Provider, Reason: res.Reason}, nil
}

func options(cfg Settings) moderation.Options {
	return moderation.Options{
		Enabled:  true,
		Provider: "hk0",
		HK0: moderation.HK0Options{
			Endpoint:   cfg.Endpoint,
			Scene:      cfg.Scene,
			Mode:       cfg.Mode,
			Categories: splitCategories(cfg.Categories),
		},
	}
}

func splitCategories(raw string) []string {
	if strings.TrimSpace(raw) == "" {
		return nil
	}
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		if key := strings.TrimSpace(part); key != "" {
			out = append(out, key)
		}
	}
	return out
}

func logReviewError(runtime *plugin.Context, kind string, err error) {
	if runtime != nil && runtime.Log != nil {
		runtime.Log.Warn("content review unavailable", "kind", kind, "error", err)
	}
}

func routes(runtime *plugin.Context) http.Handler {
	r := chi.NewRouter()
	r.Use(adminOnly(runtime))
	r.Get("/admin/settings", func(w http.ResponseWriter, req *http.Request) {
		plugin.OK(w, settingsFromConfig(runtime.Settings))
	})
	r.Put("/admin/settings", func(w http.ResponseWriter, req *http.Request) {
		var raw Settings
		if err := json.NewDecoder(req.Body).Decode(&raw); err != nil {
			plugin.Fail(w, http.StatusBadRequest, "请求格式错误")
			return
		}
		settings, err := normalizeConfig(configFromSettings(raw))
		if err != nil {
			plugin.Fail(w, http.StatusBadRequest, err.Error())
			return
		}
		encoded, err := json.Marshal(settings)
		if err != nil {
			plugin.Fail(w, http.StatusInternalServerError, "审核设置保存失败")
			return
		}
		if runtime.DB == nil {
			plugin.Fail(w, http.StatusServiceUnavailable, "审核设置暂不可用")
			return
		}
		store.SetSetting(runtime.DB, "plugin."+ID+".config", string(encoded))
		audit(runtime, "content_review.settings", "更新第三方内容审核设置")
		plugin.OK(w, settingsFromConfig(settings))
	})
	r.Post("/admin/test", func(w http.ResponseWriter, req *http.Request) {
		var input struct {
			Text string `json:"text"`
		}
		if err := json.NewDecoder(req.Body).Decode(&input); err != nil {
			plugin.Fail(w, http.StatusBadRequest, "请求格式错误")
			return
		}
		input.Text = strings.TrimSpace(input.Text)
		if input.Text == "" || utf8.RuneCountInString(input.Text) > 2000 {
			plugin.Fail(w, http.StatusBadRequest, "测试文本需为 1-2000 字")
			return
		}
		cfg := settingsFromConfig(runtime.Settings)
		text := input.Text
		if cfg.StripLinks {
			text = sanitizeForReview(text)
		}
		if text == "" {
			plugin.OK(w, map[string]any{"blocked": false, "review": false, "llmPass": false, "provider": "hk0"})
			return
		}
		res, err := moderation.Check(req.Context(), options(cfg), text)
		if err != nil {
			plugin.Fail(w, http.StatusBadGateway, err.Error())
			return
		}
		plugin.OK(w, map[string]any{
			"blocked": res.Blocked, "review": res.Review, "llmPass": res.LLMPass,
			"reason": res.Reason, "provider": res.Provider,
		})
	})
	r.Post("/admin/test-image", func(w http.ResponseWriter, req *http.Request) {
		req.Body = http.MaxBytesReader(w, req.Body, maxImageBytes+(1<<20))
		if err := req.ParseMultipartForm(maxImageBytes); err != nil {
			plugin.Fail(w, http.StatusBadRequest, "图片不能超过 10MB")
			return
		}
		file, header, err := req.FormFile("file")
		if err != nil {
			plugin.Fail(w, http.StatusBadRequest, "请选择要检测的图片")
			return
		}
		defer file.Close()
		data, err := io.ReadAll(io.LimitReader(file, maxImageBytes+1))
		if err != nil || len(data) == 0 || len(data) > maxImageBytes {
			plugin.Fail(w, http.StatusBadRequest, "图片不能超过 10MB")
			return
		}
		contentType := strings.Split(http.DetectContentType(data), ";")[0]
		if !strings.HasPrefix(contentType, "image/") {
			plugin.Fail(w, http.StatusBadRequest, "请选择有效的图片文件")
			return
		}
		cfg := settingsFromConfig(runtime.Settings)
		res, err := moderation.CheckImage(req.Context(), options(cfg), data)
		if err != nil {
			plugin.Fail(w, http.StatusBadGateway, err.Error())
			return
		}
		plugin.OK(w, map[string]any{
			"blocked": res.Blocked, "review": res.Review, "reason": res.Reason, "provider": res.Provider,
			"label": res.Label, "score": res.Score, "name": header.Filename,
		})
	})
	return r
}

func adminOnly(runtime *plugin.Context) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
			if runtime == nil || runtime.User == nil || !runtime.User.HasPermission(store.PermContent) {
				plugin.Fail(w, http.StatusForbidden, "缺少内容管理权限")
				return
			}
			next.ServeHTTP(w, req)
		})
	}
}

func audit(runtime *plugin.Context, action, detail string) {
	if runtime == nil || runtime.DB == nil || runtime.User == nil {
		return
	}
	entry := store.AuditLog{
		ActorID: store.PtrUint(runtime.User.ID), Action: action, TargetType: "plugin",
		Detail: detail, CreatedAt: time.Now(),
	}
	_ = runtime.DB.Create(&entry).Error
}
