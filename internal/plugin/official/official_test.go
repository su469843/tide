//go:build official

package official

import (
	"bytes"
	"context"
	"image"
	"image/color"
	"image/png"
	"strings"
	"testing"

	"github.com/hk0/tide/internal/plugin"
)

func TestImageOptimizerResizesPNG(t *testing.T) {
	src := image.NewRGBA(image.Rect(0, 0, 2400, 1200))
	for y := 0; y < 1200; y++ {
		for x := 0; x < 2400; x++ {
			src.Set(x, y, color.RGBA{R: uint8(x % 255), G: uint8(y % 255), B: 120, A: 255})
		}
	}
	var encoded bytes.Buffer
	if err := png.Encode(&encoded, src); err != nil {
		t.Fatal(err)
	}
	cfg := imageDefaults()
	cfg.Enabled = true
	cfg.MaxWidth = 1000
	cfg.MaxHeight = 1000
	value, err := optimizeImage(context.Background(), &plugin.Context{Settings: imageConfig(cfg)}, plugin.ImageBeforePublishPayload{
		Data: encoded.Bytes(), Name: "large.png",
	})
	if err != nil {
		t.Fatal(err)
	}
	decision := value.(plugin.ImageDecision)
	if len(decision.Data) == 0 || decision.Extension != "png" {
		t.Fatalf("decision = %+v", decision)
	}
	out, err := png.Decode(bytes.NewReader(decision.Data))
	if err != nil {
		t.Fatal(err)
	}
	if out.Bounds().Dx() != 1000 || out.Bounds().Dy() != 500 {
		t.Fatalf("resized = %dx%d", out.Bounds().Dx(), out.Bounds().Dy())
	}
}

func TestImageOptimizerDisabledLeavesDataUntouched(t *testing.T) {
	cfg := imageConfig(imageDefaults())
	value, err := optimizeImage(context.Background(), &plugin.Context{Settings: cfg}, plugin.ImageBeforePublishPayload{Data: []byte("not-an-image")})
	if err != nil {
		t.Fatal(err)
	}
	if decision := value.(plugin.ImageDecision); decision.Blocked || len(decision.Data) != 0 {
		t.Fatalf("decision = %+v", decision)
	}
}

func TestMailTemplateRenderingAndValidation(t *testing.T) {
	cfg := mailDefaults()
	cfg.Enabled = true
	cfg.Subjects["welcome"] = "欢迎 {{.nickname}}"
	cfg.Bodies["welcome"] = `<p>{{.nickname}} 加入 {{.siteName}}</p>`
	value, err := renderMailTemplate(context.Background(), &plugin.Context{Settings: mailConfig(cfg)}, plugin.MailRenderPayload{
		Kind: "welcome", Vars: map[string]string{"nickname": "<script>alert(1)</script>", "siteName": "Tide"},
	})
	if err != nil {
		t.Fatal(err)
	}
	decision := value.(plugin.MailDecision)
	if decision.Subject != "欢迎 <script>alert(1)</script>" {
		t.Fatalf("subject = %q", decision.Subject)
	}
	if strings.Contains(decision.HTML, "<script>") || !strings.Contains(decision.HTML, "&lt;script&gt;") {
		t.Fatalf("html not escaped: %s", decision.HTML)
	}
	if _, err := normalizeMailConfig(mailConfig(mailSettings{
		Subjects: map[string]string{"welcome": "{{.secret}}"},
		Bodies:   mailDefaults().Bodies,
	})); err == nil {
		t.Fatal("unknown template variable should fail validation")
	}
}

func TestPasswordResetMailTemplateRendersLink(t *testing.T) {
	cfg := mailDefaults()
	cfg.Enabled = true
	value, err := renderMailTemplate(context.Background(), &plugin.Context{Settings: mailConfig(cfg)}, plugin.MailRenderPayload{
		Kind: "password-reset",
		Vars: map[string]string{"siteName": "Tide", "nickname": "Member", "url": "https://example.test/reset-password?token=abc"},
	})
	if err != nil {
		t.Fatal(err)
	}
	decision := value.(plugin.MailDecision)
	if !strings.Contains(decision.HTML, `href="https://example.test/reset-password?token=abc"`) {
		t.Fatalf("password reset link missing: %s", decision.HTML)
	}
}

func TestWhoisActionsOnlyExposeRegistrableDomains(t *testing.T) {
	htmlBody := `<p><a href="https://sub.example.co.uk/path">示例</a> ` +
		`<a href="http://127.0.0.1/admin">本地</a> ` +
		`<a href="https://bbs.hk0.cc/topic/1">站内</a></p>`
	value, err := addWhoisActions(context.Background(), &plugin.Context{Settings: plugin.Config{"enabled": true}}, plugin.ContentLinkActionsPayload{
		HTML: htmlBody, Host: "bbs.hk0.cc",
	})
	if err != nil {
		t.Fatal(err)
	}
	out := value.(plugin.ContentLinkActionsDecision).HTML
	if !strings.Contains(out, `data-domain="example.co.uk"`) {
		t.Fatalf("missing whois domain: %s", out)
	}
	if strings.Contains(out, `data-domain="127.0.0.1"`) {
		t.Fatalf("ip should not get whois button: %s", out)
	}
	if strings.Contains(out, "bbs.hk0.cc") && strings.Count(out, "tide-whois-btn") != 1 {
		t.Fatalf("whois buttons = %d: %s", strings.Count(out, "tide-whois-btn"), out)
	}
	if !strings.Contains(out, `class="tide-whois-btn"`) {
		t.Fatalf("missing whois button: %s", out)
	}
}
