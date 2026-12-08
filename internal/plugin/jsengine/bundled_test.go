package jsengine

import (
	"bytes"
	"context"
	"image"
	"image/color"
	"image/png"
	"path/filepath"
	"strings"
	"testing"

	"github.com/hk0/tide/internal/plugin"
)

func bundledDir(name string) string {
	return filepath.Join("..", "..", "..", "plugins", name)
}

func TestBundledPluginsLoad(t *testing.T) {
	loaded, errs := LoadAll(filepath.Join("..", "..", "..", "plugins"))
	if len(errs) > 0 {
		t.Fatalf("load errors: %v", errs)
	}
	got := make(map[string]bool, len(loaded))
	for _, p := range loaded {
		got[p.Manifest().ID] = true
	}
	for _, want := range []string{"tide_image-optimizer", "tide_mail-template", "tide_domain-whois", "tide_music-search"} {
		if !got[want] {
			t.Fatalf("missing bundled plugin %s (loaded %v)", want, got)
		}
	}
}

func TestBundledMusicPlatformsRoute(t *testing.T) {
	p, err := LoadDir(bundledDir("tide_music-search"))
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	code, out := call(t, p, nil, nil, "GET", "/platforms", "")
	if code != 200 {
		t.Fatalf("status = %d out = %v", code, out)
	}
	data, _ := out["data"].(map[string]any)
	items, _ := data["items"].([]any)
	if len(items) != 6 {
		t.Fatalf("platform count = %d", len(items))
	}
}

func TestBundledImageHookOptimizes(t *testing.T) {
	p, err := LoadDir(bundledDir("tide_image-optimizer"))
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	src := image.NewRGBA(image.Rect(0, 0, 800, 400))
	for y := 0; y < 400; y++ {
		for x := 0; x < 800; x++ {
			src.Set(x, y, color.RGBA{R: uint8(x % 255), G: uint8(y % 255), B: 80, A: 255})
		}
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, src); err != nil {
		t.Fatal(err)
	}
	rt := &plugin.Context{Settings: plugin.Config{"enabled": true, "maxWidth": 400, "maxHeight": 400, "quality": 80}}
	value, err := p.callHook(context.Background(), rt, plugin.HookImageBeforePublish, plugin.ImageBeforePublishPayload{Data: buf.Bytes(), Name: "big.png"})
	if err != nil {
		t.Fatalf("hook: %v", err)
	}
	decision, ok := value.(plugin.ImageDecision)
	if !ok || len(decision.Data) == 0 {
		t.Fatalf("decision = %#v", value)
	}
}

func TestBundledWhoisHookDecorates(t *testing.T) {
	p, err := LoadDir(bundledDir("tide_domain-whois"))
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	rt := &plugin.Context{Settings: plugin.Config{"enabled": true}}
	value, err := p.callHook(context.Background(), rt, plugin.HookContentLinkActions, plugin.ContentLinkActionsPayload{
		HTML: `<p><a href="https://example.com/a">x</a></p>`,
		Host: "bbs.hk0.cc",
	})
	if err != nil {
		t.Fatalf("hook: %v", err)
	}
	decision, ok := value.(plugin.ContentLinkActionsDecision)
	if !ok || !strings.Contains(decision.HTML, "tide-whois-btn") {
		t.Fatalf("decision = %#v", value)
	}
}

func TestBundledMailHookRenders(t *testing.T) {
	p, err := LoadDir(bundledDir("tide_mail-template"))
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	rt := &plugin.Context{Settings: plugin.Config{"enabled": true}}
	value, err := p.callHook(context.Background(), rt, plugin.HookMailRender, plugin.MailRenderPayload{
		Kind: "welcome",
		Vars: map[string]string{"siteName": "Tide", "nickname": "Ann", "username": "ann", "url": "https://bbs.hk0.cc"},
	})
	if err != nil {
		t.Fatalf("hook: %v", err)
	}
	decision, ok := value.(plugin.MailDecision)
	if !ok || decision.Subject == "" || decision.HTML == "" {
		t.Fatalf("decision = %#v", value)
	}
}
