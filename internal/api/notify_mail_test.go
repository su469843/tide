package api

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/hk0/tide/internal/store"
)

func TestNotifyMailGateLimitsPerUserPerDay(t *testing.T) {
	gate := &notifyMailGate{counts: map[uint]int{}}
	for i := 0; i < notifyMailDailyLimit; i++ {
		if !gate.allow(7, notifyMailDailyLimit) {
			t.Fatalf("第 %d 封应允许发送", i+1)
		}
	}
	if gate.allow(7, notifyMailDailyLimit) {
		t.Fatal("超过每日上限应拒绝")
	}
	if !gate.allow(8, notifyMailDailyLimit) {
		t.Fatal("其他用户不应受同一计数影响")
	}
}

func TestNotifyMailTypesOnlyWorthReturning(t *testing.T) {
	for _, typ := range []string{"reply", "post_reply", "mention", "message", "chat_reply"} {
		if !notifyMailTypes[typ] {
			t.Fatalf("%s 应该发送邮件", typ)
		}
	}
	for _, typ := range []string{"topic_like", "post_like", "tip", "redpacket", "topic_unlock"} {
		if notifyMailTypes[typ] {
			t.Fatalf("%s 不应发送邮件", typ)
		}
	}
}

func TestNotificationMailBodyEscapesAndLinksSettings(t *testing.T) {
	body := notificationMailBody("潮汐", "a<b>", "提到了你", `标题 & "x"`, "https://x/t/1#p2", "https://x")
	if strings.Contains(body, "<b>") {
		t.Fatalf("昵称应转义: %s", body)
	}
	if !strings.Contains(body, "https://x/t/1#p2") {
		t.Fatalf("正文应包含跳转链接: %s", body)
	}
	if !strings.Contains(body, "https://x/settings") {
		t.Fatalf("正文应包含关闭提醒入口: %s", body)
	}
	if !strings.Contains(body, "标题 &amp;") {
		t.Fatalf("标题应转义: %s", body)
	}
}

func newNotifyTestUser(t *testing.T, verified bool) (*Server, *store.User) {
	t.Helper()
	server, db, _ := newTestServer(t)
	u := store.User{Username: "mailer", Email: "mailer@example.test", PasswordHash: "x", Status: "active", CreatedAt: time.Now(), EmailVerified: verified}
	if err := db.Create(&u).Error; err != nil {
		t.Fatalf("create user: %v", err)
	}
	// EmailVerified 的 default:true 会被 GORM 回填，未验证场景需要显式改回。
	if !verified {
		db.Model(&u).Update("email_verified", false)
		u.EmailVerified = false
	}
	return server, &u
}

func notifyRequest(u *store.User, body string) *http.Request {
	req := httptest.NewRequest("PUT", "/api/auth/email-notify", strings.NewReader(body))
	return req.WithContext(context.WithValue(req.Context(), ctxUserKey, u))
}

func TestUpdateEmailNotifyRequiresVerifiedEmail(t *testing.T) {
	server, u := newNotifyTestUser(t, false)
	w := httptest.NewRecorder()
	server.updateEmailNotify(w, notifyRequest(u, `{"enabled":true}`))
	if w.Code != http.StatusBadRequest {
		t.Fatalf("未验证邮箱应拒绝，got %d body=%s", w.Code, w.Body)
	}
}

func TestUpdateEmailNotifySavesFlag(t *testing.T) {
	server, u := newNotifyTestUser(t, true)
	w := httptest.NewRecorder()
	server.updateEmailNotify(w, notifyRequest(u, `{"enabled":true}`))
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d body=%s", w.Code, w.Body)
	}
	var count int64
	server.DB().Model(&store.User{}).Where("id = ? AND email_notify = ?", u.ID, true).Count(&count)
	if count != 1 {
		t.Fatal("email_notify 未写入")
	}
}
