package jsengine

import (
	"context"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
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

func TestExampleWelcomePack(t *testing.T) {
	db := testDB(t)
	u := testUser(t, db, "welcome", 0)
	p, err := LoadDir(exampleDir("tide_welcome-pack"))
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	rt := &plugin.Context{DB: db, Settings: plugin.Config{"registerCoins": 50, "firstPostCoins": 20, "checkinBonus": 5, "checkinEvery": 7}}
	hooks := p.Build().Hooks

	if _, err := hooks[plugin.HookUserRegistered](context.Background(), rt, plugin.UserRegisteredPayload{UserID: u.ID, Username: "welcome"}); err != nil {
		t.Fatalf("register hook: %v", err)
	}
	var fresh store.User
	db.First(&fresh, u.ID)
	if fresh.Coins != 50 {
		t.Fatalf("register coins = %d, want 50", fresh.Coins)
	}

	if err := db.Model(&store.User{}).Where("id = ?", u.ID).UpdateColumn("post_count", 1).Error; err != nil {
		t.Fatalf("bump post count: %v", err)
	}
	if _, err := hooks[plugin.HookPostAfterCreate](context.Background(), rt, plugin.PostAfterCreatePayload{TopicID: 1, PostID: 1, UserID: u.ID}); err != nil {
		t.Fatalf("post hook: %v", err)
	}
	db.First(&fresh, u.ID)
	if fresh.Coins != 70 {
		t.Fatalf("first post coins = %d, want 70", fresh.Coins)
	}

	if _, err := hooks[plugin.HookCheckinAfter](context.Background(), rt, plugin.CheckinAfterPayload{UserID: u.ID, Streak: 7}); err != nil {
		t.Fatalf("checkin hook: %v", err)
	}
	db.First(&fresh, u.ID)
	if fresh.Coins != 75 {
		t.Fatalf("checkin coins = %d, want 75", fresh.Coins)
	}

	var ledger int64
	db.Model(&store.CoinLedger{}).Where("user_id = ?", u.ID).Count(&ledger)
	if ledger != 3 {
		t.Fatalf("ledger rows = %d, want 3", ledger)
	}
	var audits int64
	db.Model(&store.AuditLog{}).Where("action = ?", "plugin.coins.grant").Count(&audits)
	if audits != 3 {
		t.Fatalf("audit rows = %d, want 3", audits)
	}
}

func TestGrantCoinsDailyQuota(t *testing.T) {
	db := testDB(t)
	p, err := LoadDir(exampleDir("tide_welcome-pack"))
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	// 单次 1000，每天 5000：前 5 个用户成功，第 6 个被额度拦住。
	rt := &plugin.Context{DB: db, Settings: plugin.Config{"registerCoins": 1000}}
	hook := p.Build().Hooks[plugin.HookUserRegistered]
	for i := 0; i < 5; i++ {
		u := testUser(t, db, "quota"+strconv.Itoa(i), 0)
		if _, err := hook(context.Background(), rt, plugin.UserRegisteredPayload{UserID: u.ID}); err != nil {
			t.Fatalf("grant %d: %v", i, err)
		}
	}
	over := testUser(t, db, "quota-over", 0)
	if _, err := hook(context.Background(), rt, plugin.UserRegisteredPayload{UserID: over.ID}); err != nil {
		t.Fatalf("quota hook should swallow error: %v", err)
	}
	var fresh store.User
	db.First(&fresh, over.ID)
	if fresh.Coins != 0 {
		t.Fatalf("over-quota user coins = %d, want 0", fresh.Coins)
	}
}

func TestExampleHello(t *testing.T) {
	p, err := LoadDir(exampleDir("tide_hello"))
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	db := testDB(t)
	u := testUser(t, db, "hello-user", 10)

	code, out := call(t, p, db, u, "GET", "/ping", "")
	if code != 200 || out["ok"] != true {
		t.Fatalf("ping: code=%d out=%v", code, out)
	}
	data := out["data"].(map[string]any)
	if data["pong"] != true || data["loggedIn"] != true {
		t.Fatalf("ping data = %v", data)
	}

	code, out = call(t, p, db, u, "GET", "/page", "")
	if code != 200 || out["ok"] != true {
		t.Fatalf("page: code=%d out=%v", code, out)
	}
	page := out["data"].(map[string]any)
	blocks, ok := page["blocks"].([]any)
	if !ok || len(blocks) == 0 {
		t.Fatalf("page blocks = %v", page["blocks"])
	}

	code, out = call(t, p, db, u, "GET", "/missing", "")
	if code != 404 {
		t.Fatalf("unknown route: code=%d out=%v", code, out)
	}
}
