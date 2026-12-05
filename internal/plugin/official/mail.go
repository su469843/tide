//go:build official

package official

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	htmltemplate "html/template"
	"net/http"
	"strings"
	texttemplate "text/template"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

const (
	mailTemplateID      = "mail-template"
	mailTemplateVersion = "0.1.0"
)

var mailKinds = map[string]bool{
	"welcome":        true,
	"verify":         true,
	"password-reset": true,
	"notification":   true,
	"test":           true,
}

var mailVars = map[string][]string{
	"welcome":        {"siteName", "nickname", "username", "url"},
	"verify":         {"siteName", "nickname", "code", "url"},
	"password-reset": {"siteName", "nickname", "url"},
	"notification":   {"siteName", "nickname", "topicTitle", "url"},
	"test":           {"siteName", "url"},
}

type mailSettings struct {
	Enabled  bool              `json:"enabled"`
	Subjects map[string]string `json:"subjects"`
	Bodies   map[string]string `json:"bodies"`
}

func mailDefaults() mailSettings {
	return mailSettings{
		Subjects: map[string]string{
			"welcome":        "欢迎加入 {{.siteName}}",
			"verify":         "验证你在 {{.siteName}} 的邮箱",
			"password-reset": "重置你在 {{.siteName}} 的密码",
			"notification":   "{{.siteName}} 新消息：{{.topicTitle}}",
			"test":           "{{.siteName}} SMTP 测试邮件",
		},
		Bodies: map[string]string{
			"welcome": `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;line-height:1.7;color:#111">` +
				`<h2 style="margin:0 0 12px">欢迎加入 {{.siteName}}</h2>` +
				`<p>{{.nickname}}，你的账号 <strong>{{.username}}</strong> 已创建成功。</p>` +
				`<p><a href="{{.url}}" style="color:#111">{{.url}}</a></p>` +
				`<p style="color:#888;font-size:12px">如果这不是你的操作，请忽略此邮件。</p></div>`,
			"verify": `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;line-height:1.7;color:#111">` +
				`<p>{{.nickname}}，请点击下方链接验证邮箱。</p>` +
				`<p><a href="{{.url}}" style="color:#111">验证邮箱</a></p>` +
				`<p style="color:#888;font-size:12px">链接 24 小时内有效，请勿转发。</p></div>`,
			"password-reset": `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;line-height:1.7;color:#111">` +
				`<p>{{.nickname}}，请点击下方链接设置新密码。</p>` +
				`<p><a href="{{.url}}" style="color:#111">重置密码</a></p>` +
				`<p style="color:#888;font-size:12px">链接 1 小时内有效。若非本人操作，请忽略此邮件。</p></div>`,
			"notification": `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;line-height:1.7;color:#111">` +
				`<p>{{.nickname}}，你关注的「{{.topicTitle}}」有新动态。</p>` +
				`<p><a href="{{.url}}" style="color:#111">前往查看</a></p></div>`,
			"test": `<div style="font-family:sans-serif;line-height:1.7">` +
				`<p>这是一封来自 <strong>{{.siteName}}</strong> 的测试邮件，说明 SMTP 配置可用。</p></div>`,
		},
	}
}

func mailConfig(cfg mailSettings) plugin.Config {
	return plugin.Config{
		"enabled":  cfg.Enabled,
		"subjects": cfg.Subjects,
		"bodies":   cfg.Bodies,
	}
}

func newMailTemplate() plugin.Plugin {
	cfg := mailDefaults()
	return plugin.Plugin{
		Definition: plugin.Definition{
			ID:          mailTemplateID,
			Name:        "邮件发信模板",
			Version:     mailTemplateVersion,
			Description: "覆盖欢迎、验证、密码找回、通知和测试邮件模板，变量白名单校验并自动 HTML 转义。",
			Official:    true,
			Defaults:    mailConfig(cfg),
		},
		Routes: func(runtime *plugin.Context) http.Handler { return mailRoutes(runtime) },
		Hooks: map[string]plugin.HookFunc{
			plugin.HookMailRender: renderMailTemplate,
		},
		NormalizeConfig: normalizeMailConfig,
	}
}

func normalizeMailConfig(raw plugin.Config) (plugin.Config, error) {
	cfg := mailDefaults()
	encoded, err := json.Marshal(raw)
	if err != nil {
		return nil, errors.New("invalid mail template configuration")
	}
	if err := json.Unmarshal(encoded, &cfg); err != nil {
		return nil, errors.New("invalid mail template configuration")
	}
	if cfg.Subjects == nil {
		cfg.Subjects = map[string]string{}
	}
	if cfg.Bodies == nil {
		cfg.Bodies = map[string]string{}
	}
	for kind := range mailKinds {
		if strings.TrimSpace(cfg.Subjects[kind]) == "" {
			cfg.Subjects[kind] = mailDefaults().Subjects[kind]
		}
		if strings.TrimSpace(cfg.Bodies[kind]) == "" {
			cfg.Bodies[kind] = mailDefaults().Bodies[kind]
		}
		if kind == "verify" {
			cfg.Bodies[kind] = ensureVerificationLink(cfg.Bodies[kind])
		}
		if err := validateMailTemplate(kind, cfg.Subjects[kind], cfg.Bodies[kind]); err != nil {
			return nil, fmt.Errorf("%s template: %w", kind, err)
		}
	}
	return mailConfig(cfg), nil
}

func mailSettingsFromConfig(raw plugin.Config) mailSettings {
	cfg := mailDefaults()
	encoded, err := json.Marshal(raw)
	if err == nil {
		_ = json.Unmarshal(encoded, &cfg)
	}
	if cfg.Subjects == nil {
		cfg.Subjects = map[string]string{}
	}
	if cfg.Bodies == nil {
		cfg.Bodies = map[string]string{}
	}
	defaults := mailDefaults()
	for kind := range mailKinds {
		if strings.TrimSpace(cfg.Subjects[kind]) == "" {
			cfg.Subjects[kind] = defaults.Subjects[kind]
		}
		if strings.TrimSpace(cfg.Bodies[kind]) == "" {
			cfg.Bodies[kind] = defaults.Bodies[kind]
		}
		if kind == "verify" {
			cfg.Bodies[kind] = ensureVerificationLink(cfg.Bodies[kind])
		}
	}
	return cfg
}

func ensureVerificationLink(body string) string {
	if strings.Contains(body, "{{.url}}") {
		return body
	}
	return body + `<p><a href="{{.url}}">点击此处验证邮箱</a></p>`
}

func validateMailTemplate(kind, subject, body string) error {
	vars := map[string]string{}
	for _, key := range mailVars[kind] {
		vars[key] = "x"
	}
	if _, err := texttemplate.New(kind + "-subject").Option("missingkey=error").Parse(subject); err != nil {
		return err
	}
	if _, err := htmltemplate.New(kind + "-body").Option("missingkey=error").Parse(body); err != nil {
		return err
	}
	if _, err := executeMailText(kind+"-subject", subject, vars); err != nil {
		return err
	}
	if _, err := executeMailHTML(kind+"-body", body, vars); err != nil {
		return err
	}
	return nil
}

func renderMailTemplate(_ context.Context, runtime *plugin.Context, raw any) (any, error) {
	payload, ok := raw.(plugin.MailRenderPayload)
	if !ok {
		return nil, errors.New("mail.render requires plugin.MailRenderPayload")
	}
	cfg := mailSettingsFromConfig(runtime.Settings)
	if !cfg.Enabled || !mailKinds[payload.Kind] {
		return plugin.MailDecision{}, nil
	}
	vars := map[string]string{}
	for _, key := range mailVars[payload.Kind] {
		vars[key] = payload.Vars[key]
	}
	subject := cfg.Subjects[payload.Kind]
	body := cfg.Bodies[payload.Kind]
	if strings.TrimSpace(subject) == "" {
		subject = payload.Subject
	}
	if strings.TrimSpace(body) == "" {
		body = payload.HTML
	}
	renderedSubject, err := executeMailText(payload.Kind+"-subject", subject, vars)
	if err != nil {
		return plugin.MailDecision{}, err
	}
	renderedBody, err := executeMailHTML(payload.Kind+"-body", body, vars)
	if err != nil {
		return plugin.MailDecision{}, err
	}
	return plugin.MailDecision{Subject: renderedSubject, HTML: renderedBody}, nil
}

func executeMailText(name, source string, vars map[string]string) (string, error) {
	tmpl, err := texttemplate.New(name).Option("missingkey=error").Parse(source)
	if err != nil {
		return "", err
	}
	var out bytes.Buffer
	if err := tmpl.Execute(&out, vars); err != nil {
		return "", err
	}
	return out.String(), nil
}

func executeMailHTML(name, source string, vars map[string]string) (string, error) {
	tmpl, err := htmltemplate.New(name).Option("missingkey=error").Parse(source)
	if err != nil {
		return "", err
	}
	var out bytes.Buffer
	if err := tmpl.Execute(&out, vars); err != nil {
		return "", err
	}
	return out.String(), nil
}

func mailRoutes(runtime *plugin.Context) http.Handler {
	r := chi.NewRouter()
	r.Use(mailAdminOnly(runtime))
	r.Get("/admin/settings", func(w http.ResponseWriter, req *http.Request) {
		plugin.OK(w, mailSettingsFromConfig(runtime.Settings))
	})
	r.Put("/admin/settings", func(w http.ResponseWriter, req *http.Request) {
		var input mailSettings
		if err := json.NewDecoder(req.Body).Decode(&input); err != nil {
			plugin.Fail(w, http.StatusBadRequest, "请求格式错误")
			return
		}
		settings, err := normalizeMailConfig(mailConfig(input))
		if err != nil {
			plugin.Fail(w, http.StatusBadRequest, err.Error())
			return
		}
		encoded, err := json.Marshal(settings)
		if err != nil {
			plugin.Fail(w, http.StatusInternalServerError, "邮件模板保存失败")
			return
		}
		if runtime.DB == nil {
			plugin.Fail(w, http.StatusServiceUnavailable, "邮件模板暂不可用")
			return
		}
		store.SetSetting(runtime.DB, "plugin."+mailTemplateID+".config", string(encoded))
		mailAudit(runtime, "mail_template.settings", "更新邮件模板设置")
		plugin.OK(w, mailSettingsFromConfig(settings))
	})
	r.Post("/admin/preview", func(w http.ResponseWriter, req *http.Request) {
		var input struct {
			Kind string            `json:"kind"`
			Vars map[string]string `json:"vars"`
		}
		if err := json.NewDecoder(req.Body).Decode(&input); err != nil {
			plugin.Fail(w, http.StatusBadRequest, "请求格式错误")
			return
		}
		input.Kind = strings.ToLower(strings.TrimSpace(input.Kind))
		if !mailKinds[input.Kind] {
			plugin.Fail(w, http.StatusBadRequest, "邮件类型无效")
			return
		}
		cfg := mailSettingsFromConfig(runtime.Settings)
		vars := map[string]string{}
		for _, key := range mailVars[input.Kind] {
			vars[key] = input.Vars[key]
		}
		subject, err := executeMailText(input.Kind+"-subject", cfg.Subjects[input.Kind], vars)
		if err != nil {
			plugin.Fail(w, http.StatusBadRequest, "主题模板变量无效")
			return
		}
		body, err := executeMailHTML(input.Kind+"-body", cfg.Bodies[input.Kind], vars)
		if err != nil {
			plugin.Fail(w, http.StatusBadRequest, "正文模板变量无效")
			return
		}
		plugin.OK(w, map[string]string{"subject": subject, "html": body})
	})
	return r
}

func mailAdminOnly(runtime *plugin.Context) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
			if runtime == nil || runtime.User == nil || !runtime.User.HasPermission(store.PermSettings) {
				plugin.Fail(w, http.StatusForbidden, "缺少设置管理权限")
				return
			}
			next.ServeHTTP(w, req)
		})
	}
}

func mailAudit(runtime *plugin.Context, action, detail string) {
	if runtime == nil || runtime.DB == nil || runtime.User == nil {
		return
	}
	_ = runtime.DB.Create(&store.AuditLog{
		ActorID: runtime.User.ID, Action: action, TargetType: "plugin",
		Detail: detail, CreatedAt: time.Now(),
	}).Error
}
