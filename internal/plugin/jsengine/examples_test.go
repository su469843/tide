package jsengine

import (
	"context"
	"path/filepath"
	"strings"
	"testing"

	"github.com/hk0/tide/internal/plugin"
)

func exampleDir(name string) string {
	return filepath.Join("..", "..", "..", "examples", "plugins", name)
}

func TestExamplesLoad(t *testing.T) {
	loaded, errs := LoadAll(filepath.Join("..", "..", "..", "examples", "plugins"))
	if len(errs) > 0 {
		t.Fatalf("load errors: %v", errs)
	}
	if len(loaded) < 3 {
		t.Fatalf("expected at least 3 examples, got %d", len(loaded))
	}
}

func TestExampleContentGuardBlocks(t *testing.T) {
	p, err := LoadDir(exampleDir("tide_content-guard"))
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	hook := p.Build().Hooks[plugin.HookContentBeforePublish]
	if hook == nil {
		t.Fatal("content.before_publish hook missing")
	}
	rt := &plugin.Context{Settings: plugin.Config{"bannedWords": "外挂,代练", "minLength": 3}}

	out, err := hook(context.Background(), rt, plugin.ContentBeforePublishPayload{Text: "接外挂代练", Kind: "topic"})
	if err != nil {
		t.Fatalf("hook: %v", err)
	}
	decision, ok := out.(plugin.ContentDecision)
	if !ok || !decision.Blocked {
		t.Fatalf("expected blocked decision, got %#v", out)
	}
	if !strings.Contains(decision.Reason, "外挂") {
		t.Fatalf("reason = %q", decision.Reason)
	}

	out, err = hook(context.Background(), rt, plugin.ContentBeforePublishPayload{Text: "你好呀", Kind: "topic"})
	if err != nil {
		t.Fatalf("hook: %v", err)
	}
	if decision, ok := out.(plugin.ContentDecision); !ok || decision.Blocked {
		t.Fatalf("expected pass, got %#v", out)
	}
}

func TestExampleLinkBadgeDecoratesOnlyExternalLinks(t *testing.T) {
	p, err := LoadDir(exampleDir("tide_link-badge"))
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	hook := p.Build().Hooks[plugin.HookContentLinkActions]
	html := `<p><a href="https://example.com/a">外</a><a href="https://bbs.hk0.cc/t/1">内</a><a href="/t/2">相对</a></p>`

	out, err := hook(context.Background(), &plugin.Context{}, plugin.ContentLinkActionsPayload{HTML: html, Host: "bbs.hk0.cc"})
	if err != nil {
		t.Fatalf("hook: %v", err)
	}
	decision, ok := out.(plugin.ContentLinkActionsDecision)
	if !ok || decision.HTML == "" {
		t.Fatalf("expected decorated html, got %#v", out)
	}
	if strings.Count(decision.HTML, "tide-link-badge") != 1 {
		t.Fatalf("expected exactly one badge: %s", decision.HTML)
	}
	if !strings.Contains(decision.HTML, `title="外部链接">example.com`) {
		t.Fatalf("badge host missing: %s", decision.HTML)
	}

	// 幂等：把输出再喂一遍，不应重复插入。
	out, err = hook(context.Background(), &plugin.Context{}, plugin.ContentLinkActionsPayload{HTML: decision.HTML, Host: "bbs.hk0.cc"})
	if err != nil {
		t.Fatalf("hook rerun: %v", err)
	}
	if out != nil {
		t.Fatalf("expected no-op on already decorated html, got %#v", out)
	}
}

func TestExampleMemberLevel(t *testing.T) {
	db := testDB(t)
	u := testUser(t, db, "alice", 50)
	u.Points = 300
	u.TopicCount = 5
	u.PostCount = 2
	if err := db.Save(u).Error; err != nil {
		t.Fatalf("save user: %v", err)
	}
	p, err := LoadDir(exampleDir("tide_member-level"))
	if err != nil {
		t.Fatalf("load: %v", err)
	}

	code, out := call(t, p, db, u, "GET", "/level", "")
	if code != 200 || out["ok"] != true {
		t.Fatalf("level: code=%d out=%v", code, out)
	}
	info := out["data"].(map[string]any)
	// 300 积分 + 5 主题×10 + 2 回复×3 = 356，落在 100–500 区间。
	if info["level"].(float64) != 2 || info["title"] != "涟漪" {
		t.Fatalf("unexpected level: %v", info)
	}
	if info["score"].(float64) != 356 {
		t.Fatalf("score = %v", info["score"])
	}

	code, out = call(t, p, db, u, "GET", "/top?limit=3", "")
	if code != 200 || out["ok"] != true {
		t.Fatalf("top: code=%d out=%v", code, out)
	}
	items, _ := out["data"].([]any)
	if len(items) == 0 {
		t.Fatal("top list empty")
	}

	if got := p.Manifest().Panels; len(got) != 1 || got[0] != "profile" {
		t.Fatalf("panels = %v", got)
	}

	code, out = call(t, p, db, u, "GET", "/profile", "")
	if code != 200 || out["ok"] != true {
		t.Fatalf("profile panel: code=%d out=%v", code, out)
	}
	panel := out["data"].(map[string]any)
	blocks, _ := panel["blocks"].([]any)
	if len(blocks) < 3 {
		t.Fatalf("profile blocks = %v", blocks)
	}
	if blocks[0].(map[string]any)["type"] != "stats" {
		t.Fatalf("first block = %v", blocks[0])
	}

	// 面板接口被直接访问时也不能报错；未登录只给提示。
	code, out = call(t, p, db, nil, "GET", "/profile", "")
	if code != 200 || out["ok"] != true {
		t.Fatalf("anonymous profile: code=%d out=%v", code, out)
	}
}
