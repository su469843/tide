package api

import (
	"context"
	"errors"
	"fmt"
	"html"
	"log"
	"net/http"
	"strconv"
	"strings"

	"gorm.io/gorm"

	"github.com/hk0/tide/internal/mailer"
	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

type smtpSettings struct {
	Enabled     bool   `json:"enabled"`
	Host        string `json:"host"`
	Port        int    `json:"port"`
	Username    string `json:"username"`
	Password    string `json:"password,omitempty"`
	HasPassword bool   `json:"hasPassword"`
	From        string `json:"from"`
	FromName    string `json:"fromName"`
	Encryption  string `json:"encryption"`
}

type emailAuthSettings struct {
	RegistrationVerification bool `json:"registrationVerification"`
	PasswordReset            bool `json:"passwordReset"`
}

func readEmailAuthSettings(db *gorm.DB) emailAuthSettings {
	if db == nil {
		return emailAuthSettings{}
	}
	return emailAuthSettings{
		RegistrationVerification: store.GetSetting(db, "mail.require_verification", "false") == "true",
		PasswordReset:            store.GetSetting(db, "mail.password_reset", "false") == "true",
	}
}

func defaultSMTPSettings() smtpSettings {
	return smtpSettings{Port: 465, Encryption: "ssl", FromName: "Tide"}
}

func readSMTPSettings(db *gorm.DB) smtpSettings {
	port, _ := strconv.Atoi(store.GetSetting(db, "mail.port", "465"))
	if port < 1 || port > 65535 {
		port = 465
	}
	enc := strings.ToLower(store.GetSetting(db, "mail.encryption", "ssl"))
	switch enc {
	case "ssl", "starttls", "none":
	default:
		enc = "ssl"
	}
	return smtpSettings{
		Enabled:    store.GetSetting(db, "mail.enabled", "false") == "true",
		Host:       store.GetSetting(db, "mail.host", ""),
		Port:       port,
		Username:   store.GetSetting(db, "mail.username", ""),
		Password:   store.GetSetting(db, "mail.password", ""),
		From:       store.GetSetting(db, "mail.from", ""),
		FromName:   store.GetSetting(db, "mail.from_name", "Tide"),
		Encryption: enc,
	}
}

func publicSMTP(db *gorm.DB) smtpSettings {
	s := readSMTPSettings(db)
	s.HasPassword = s.Password != ""
	s.Password = ""
	return s
}

func validateSMTP(in smtpSettings) (smtpSettings, error) {
	in.Host = strings.TrimSpace(in.Host)
	in.Username = strings.TrimSpace(in.Username)
	in.From = strings.TrimSpace(in.From)
	in.FromName = strings.TrimSpace(in.FromName)
	in.Encryption = strings.ToLower(strings.TrimSpace(in.Encryption))
	if in.Encryption == "" {
		in.Encryption = "ssl"
	}
	switch in.Encryption {
	case "ssl", "starttls", "none":
	default:
		return in, errors.New("请选择有效的加密方式")
	}
	if in.Port == 0 {
		if in.Encryption == "ssl" {
			in.Port = 465
		} else {
			in.Port = 587
		}
	}
	if in.Port < 1 || in.Port > 65535 {
		return in, errors.New("SMTP 端口需为 1-65535")
	}
	if len([]rune(in.FromName)) > 40 {
		return in, errors.New("发件人名称不能超过 40 字")
	}
	if in.Host != "" {
		if strings.ContainsAny(in.Host, " /\\") {
			return in, errors.New("SMTP 服务器地址格式不正确")
		}
		from := in.From
		if from == "" {
			from = in.Username
		}
		if !emailRe.MatchString(from) {
			return in, errors.New("发件邮箱格式不正确")
		}
	}
	if in.Enabled && in.Host == "" {
		return in, errors.New("启用发信前请填写 SMTP 服务器")
	}
	return in, nil
}

func saveSMTPSettings(db *gorm.DB, in smtpSettings) {
	store.SetSetting(db, "mail.enabled", boolStr(in.Enabled))
	store.SetSetting(db, "mail.host", in.Host)
	store.SetSetting(db, "mail.port", strconv.Itoa(in.Port))
	store.SetSetting(db, "mail.username", in.Username)
	if in.Password != "" {
		store.SetSetting(db, "mail.password", in.Password)
	}
	store.SetSetting(db, "mail.from", in.From)
	store.SetSetting(db, "mail.from_name", in.FromName)
	store.SetSetting(db, "mail.encryption", in.Encryption)
}

func (s *Server) mailerConfig() (mailer.Config, bool) {
	cfg := readSMTPSettings(s.DB())
	if !cfg.Enabled || cfg.Host == "" {
		return mailer.Config{}, false
	}
	from := cfg.From
	if from == "" {
		from = cfg.Username
	}
	return mailer.Config{
		Host:       cfg.Host,
		Port:       cfg.Port,
		Username:   cfg.Username,
		Password:   cfg.Password,
		From:       from,
		FromName:   cfg.FromName,
		Encryption: cfg.Encryption,
	}, true
}

func saveEmailAuthSettings(db *gorm.DB, cfg emailAuthSettings) {
	store.SetSetting(db, "mail.require_verification", boolStr(cfg.RegistrationVerification))
	store.SetSetting(db, "mail.password_reset", boolStr(cfg.PasswordReset))
}

// renderMail lets enabled mail plugins replace the subject and HTML. Rendering
// runs before the asynchronous send so the request context and current user are
// available to the plugin.
func (s *Server) renderMail(ctx context.Context, user *store.User, kind, subject, htmlBody string, vars map[string]string) (string, string) {
	results, err := s.plugins.Emit(ctx, s.pluginRuntime("", user), plugin.HookMailRender, plugin.MailRenderPayload{
		Kind: kind, Subject: subject, HTML: htmlBody, Vars: vars,
	})
	if err != nil {
		return subject, htmlBody
	}
	for _, result := range results {
		decision, ok := result.Value.(plugin.MailDecision)
		if !ok {
			continue
		}
		if strings.TrimSpace(decision.Subject) != "" {
			subject = decision.Subject
		}
		if decision.HTML != "" {
			htmlBody = decision.HTML
		}
	}
	return subject, htmlBody
}

// sendMailAsync never blocks the request path; failures are silent so a broken
// mail server cannot stop registrations or moderation actions.
func (s *Server) sendMailAsync(r *http.Request, userID uint, kind string, to []string, subject, htmlBody string, vars map[string]string) {
	cfg, ok := s.mailerConfig()
	if !ok || len(to) == 0 {
		return
	}
	subject, htmlBody = s.renderMail(r.Context(), currentUser(r), kind, subject, htmlBody, vars)
	go func() {
		err := mailer.Send(cfg, to, subject, htmlBody)
		if err != nil {
			log.Printf("mail delivery failed kind=%s", kind)
		}
		s.recordMailLog(userID, to, kind, subject, err)
	}()
}

func (s *Server) sendWelcomeMail(r *http.Request, user store.User) {
	base := s.siteBaseURL(r)
	name := store.GetSetting(s.DB(), "site.name", s.cfg.SiteName)
	body := fmt.Sprintf(
		`<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;line-height:1.7;color:#111">`+
			`<h2 style="margin:0 0 12px">欢迎加入 %s</h2>`+
			`<p>%s，你的账号 <strong>%s</strong> 已创建成功。</p>`+
			`<p><a href="%s" style="color:#111">%s</a></p>`+
			`<p style="color:#888;font-size:12px">如果这不是你的操作，请忽略此邮件。</p></div>`,
		html.EscapeString(name), html.EscapeString(user.Nickname), html.EscapeString(user.Username),
		html.EscapeString(base), html.EscapeString(base),
	)
	s.sendMailAsync(r, user.ID, "welcome", []string{user.Email}, "欢迎加入 "+name, body, map[string]string{
		"siteName": name,
		"nickname": user.Nickname,
		"username": user.Username,
		"url":      base,
	})
}

func (s *Server) testMail(w http.ResponseWriter, r *http.Request) {
	var req struct {
		To string `json:"to"`
	}
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	to := strings.TrimSpace(req.To)
	if to == "" {
		to = currentUser(r).Email
	}
	if !emailRe.MatchString(to) {
		fail(w, http.StatusBadRequest, "收件邮箱格式不正确")
		return
	}
	cfg, ready := s.mailerConfig()
	if !ready {
		fail(w, http.StatusBadRequest, "请先启用并填写 SMTP 服务器")
		return
	}
	name := store.GetSetting(s.DB(), "site.name", s.cfg.SiteName)
	body := fmt.Sprintf(`<div style="font-family:sans-serif;line-height:1.7"><p>这是一封来自 <strong>%s</strong> 的测试邮件，说明 SMTP 配置可用。</p></div>`, html.EscapeString(name))
	subject, body := s.renderMail(r.Context(), currentUser(r), "test", "SMTP 测试邮件", body, map[string]string{
		"siteName": name,
		"url":      s.siteBaseURL(r),
	})
	if err := mailer.Send(cfg, []string{to}, subject, body); err != nil {
		s.recordMailLog(currentUser(r).ID, []string{to}, "test", subject, err)
		fail(w, http.StatusBadGateway, "发送失败："+err.Error())
		return
	}
	s.recordMailLog(currentUser(r).ID, []string{to}, "test", subject, nil)
	ok(w, map[string]any{"sent": true})
}
