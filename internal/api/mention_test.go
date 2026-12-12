package api

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/hk0/tide/internal/render"
	"github.com/hk0/tide/internal/store"
)

func TestParseMentionNames(t *testing.T) {
	cases := []struct {
		body string
		want []string
	}{
		{"@alice 你好", []string{"alice"}},
		{"邮箱 a@b.com 不应解析", nil},
		{"@小明你好", []string{"小明你好"}},
		{"@alice @Alice @bob", []string{"alice", "bob"}},
		{"前缀x@alice 不解析", nil},
	}
	for _, c := range cases {
		got := parseMentionNames(c.body)
		if len(got) != len(c.want) {
			t.Fatalf("%q: got %v want %v", c.body, got, c.want)
		}
		for i := range got {
			if got[i] != c.want[i] {
				t.Fatalf("%q: got %v want %v", c.body, got, c.want)
			}
		}
	}
}

func TestParseMentionNamesCapsAtTen(t *testing.T) {
	body := ""
	for _, n := range []string{"a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8", "a9", "a10", "a11"} {
		body += "@" + n + " "
	}
	if got := parseMentionNames(body); len(got) != maxMentionsPerContent {
		t.Fatalf("expected %d mentions, got %d", maxMentionsPerContent, len(got))
	}
}

func TestMentionUsersResolvesLongestName(t *testing.T) {
	server, db, _ := newTestServer(t)
	now := time.Now()
	users := []store.User{
		{Username: "alice", Email: "alice@example.test", Nickname: "Alice", PasswordHash: "x", Status: "active", CreatedAt: now},
		{Username: "小明", Email: "xm@example.test", Nickname: "小明", PasswordHash: "x", Status: "active", CreatedAt: now},
	}
	for i := range users {
		if err := db.Create(&users[i]).Error; err != nil {
			t.Fatalf("create user: %v", err)
		}
	}
	got := server.mentionUsers("@Alice 和 @小明你好，还有 @nobody")
	if len(got) != 2 {
		t.Fatalf("expected 2 users, got %d (%v)", len(got), got)
	}
	names := map[string]bool{}
	for _, u := range got {
		names[u.Username] = true
	}
	if !names["alice"] || !names["小明"] {
		t.Fatalf("unexpected users: %v", names)
	}
}

func TestNotifyMentionsSkipsSelfAndDuplicates(t *testing.T) {
	server, db, _ := newTestServer(t)
	now := time.Now()
	actor := store.User{Username: "actor", Email: "actor@example.test", Nickname: "Actor", PasswordHash: "x", Status: "active", CreatedAt: now}
	target := store.User{Username: "target", Email: "target@example.test", Nickname: "Target", PasswordHash: "x", Status: "active", CreatedAt: now}
	skipped := store.User{Username: "skipped", Email: "skipped@example.test", Nickname: "Skipped", PasswordHash: "x", Status: "active", CreatedAt: now}
	for _, u := range []*store.User{&actor, &target, &skipped} {
		if err := db.Create(u).Error; err != nil {
			t.Fatalf("create user: %v", err)
		}
	}
	server.notifyMentions("", "@target @skipped @actor", actor.ID, 1, 2, map[uint]bool{skipped.ID: true})

	var rows []store.Notification
	db.Where("type = ?", "mention").Find(&rows)
	if len(rows) != 1 {
		t.Fatalf("expected 1 mention notification, got %d", len(rows))
	}
	if rows[0].UserID != target.ID || rows[0].ActorID != actor.ID || rows[0].TopicID == nil || *rows[0].TopicID != 1 || rows[0].PostID != 2 {
		t.Fatalf("unexpected notification: %+v", rows[0])
	}
}

func TestSearchUsersReturnsUsername(t *testing.T) {
	server, db, _ := newTestServer(t)
	now := time.Now()
	db.Create(&store.User{Username: "wave", Email: "wave@example.test", Nickname: "小浪", PasswordHash: "x", Status: "active", CreatedAt: now})
	req := httptest.NewRequest("GET", "/api/users/search?q=wa", nil)
	w := httptest.NewRecorder()
	server.searchUsers(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d body=%s", w.Code, w.Body)
	}
	var body struct {
		Data struct {
			Items []struct {
				Username string `json:"username"`
				Nickname string `json:"nickname"`
			} `json:"items"`
		} `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if len(body.Data.Items) != 1 || body.Data.Items[0].Username != "wave" {
		t.Fatalf("unexpected items: %+v", body.Data.Items)
	}
}

func TestSearchUsersMatchesNickname(t *testing.T) {
	server, db, _ := newTestServer(t)
	now := time.Now()
	db.Create(&store.User{Username: "wave", Email: "wave@example.test", Nickname: "小浪", PasswordHash: "x", Status: "active", CreatedAt: now})
	req := httptest.NewRequest("GET", "/api/users/search?q=%E5%B0%8F%E6%B5%AA", nil) // 小浪
	w := httptest.NewRecorder()
	server.searchUsers(w, req)
	var body struct {
		Data struct {
			Items []struct {
				Username string `json:"username"`
			} `json:"items"`
		} `json:"data"`
	}
	json.Unmarshal(w.Body.Bytes(), &body)
	if len(body.Data.Items) != 1 || body.Data.Items[0].Username != "wave" {
		t.Fatalf("unexpected items: %+v", body.Data.Items)
	}
}

func TestRenderMentionDisplayUsesNickname(t *testing.T) {
	server, db, _ := newTestServer(t)
	now := time.Now()
	db.Create(&store.User{Username: "alice", Email: "alice@example.test", Nickname: "爱丽丝", PasswordHash: "x", Status: "active", CreatedAt: now})
	db.Create(&store.User{Username: "bob", Email: "bob@example.test", Nickname: "", PasswordHash: "x", Status: "active", CreatedAt: now})
	db.Create(&store.User{Username: "xiaoming", Email: "xm@example.test", Nickname: "明明", PasswordHash: "x", Status: "active", CreatedAt: now})

	cases := []struct {
		body string
		want string
	}{
		{"@alice 你好", "@爱丽丝 你好"},
		{"@bob 你好", "@bob 你好"},
		{"@xiaoming你好", "@明明你好"},
		{"邮箱 a@b.com 不该被替换", "邮箱 a@b.com 不该被替换"},
		{"@Alice 大小写", "@爱丽丝 大小写"},
	}
	for _, c := range cases {
		if got := server.renderMentionDisplay(c.body); got != c.want {
			t.Fatalf("body %q: got %q want %q", c.body, got, c.want)
		}
	}
}

func TestRenderMentionDisplaySkipsCodeBlock(t *testing.T) {
	server, db, _ := newTestServer(t)
	db.Create(&store.User{Username: "alice", Email: "alice@example.test", Nickname: "爱丽丝", PasswordHash: "x", Status: "active", CreatedAt: time.Now()})
	body := "正文 @alice\n\n```\ncurl -H 'x: @alice'\n```\n\n结尾 @alice"
	want := "正文 @爱丽丝\n\n```\ncurl -H 'x: @alice'\n```\n\n结尾 @爱丽丝"
	if got := server.renderMentionDisplay(body); got != want {
		t.Fatalf("got %q want %q", got, want)
	}
}

func TestRenderMentionDisplayEscapesMarkdown(t *testing.T) {
	server, db, _ := newTestServer(t)
	db.Create(&store.User{Username: "star", Email: "star@example.test", Nickname: "a*b_c", PasswordHash: "x", Status: "active", CreatedAt: time.Now()})
	if got, want := server.renderMentionDisplay("hi @star"), `hi @a\*b\_c`; got != want {
		t.Fatalf("got %q want %q", got, want)
	}
}

func TestRenderStoredHTMLShowsNicknameOnly(t *testing.T) {
	server, db, _ := newTestServer(t)
	db.Create(&store.User{Username: "alice", Email: "alice@example.test", Nickname: "爱丽丝", PasswordHash: "x", Status: "active", CreatedAt: time.Now()})
	html := server.renderStoredHTML("你好 @alice", "", render.Options{LoggedIn: true, CanViewReply: true, Owner: true})
	if !strings.Contains(html, "@爱丽丝") {
		t.Fatalf("rendered html should show nickname, got %s", html)
	}
	if strings.Contains(html, "alice") {
		t.Fatalf("rendered html should not expose username, got %s", html)
	}
}
