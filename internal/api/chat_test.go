package api

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/hk0/tide/internal/store"
)

func chatTestUser(t *testing.T, s *Server, name string) (*store.User, *http.Cookie) {
	t.Helper()
	db := s.DB()
	u := &store.User{
		Username: name, Email: name + "@example.test", Nickname: name,
		PasswordHash: "x", Role: "member", Status: "active",
		CreatedAt: time.Now(), LastSeenAt: time.Now(),
	}
	if err := db.Create(u).Error; err != nil {
		t.Fatalf("create user: %v", err)
	}
	session, err := s.createSession(httptest.NewRecorder(), httptest.NewRequest(http.MethodPost, "/api/auth/login", nil), u.ID, u.AuthVersion)
	if err != nil {
		t.Fatalf("create session: %v", err)
	}
	return u, &http.Cookie{Name: sessionCookie, Value: session.Token}
}

func sendChat(t *testing.T, s *Server, cookie *http.Cookie, body string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(http.MethodPost, "/api/chat/messages", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.AddCookie(cookie)
	rec := httptest.NewRecorder()
	s.Router().ServeHTTP(rec, req)
	return rec
}

func TestSendChatMessageWithoutReply(t *testing.T) {
	s, db, _ := newTestServer(t)
	u, cookie := chatTestUser(t, s, "chatter")

	rec := sendChat(t, s, cookie, `{"body":"hello"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("send status=%d body=%s", rec.Code, rec.Body.String())
	}
	var msg store.ChatMessage
	if err := db.Where("user_id = ?", u.ID).Last(&msg).Error; err != nil {
		t.Fatalf("load message: %v", err)
	}
	if msg.ReplyToID != nil {
		t.Fatalf("reply_to_id should be NULL, got %v", *msg.ReplyToID)
	}
}

func TestSendChatMessageWithReply(t *testing.T) {
	s, db, _ := newTestServer(t)
	_, cookie := chatTestUser(t, s, "replier")

	first := sendChat(t, s, cookie, `{"body":"first"}`)
	if first.Code != http.StatusOK {
		t.Fatalf("first status=%d body=%s", first.Code, first.Body.String())
	}
	var root store.ChatMessage
	if err := db.Last(&root).Error; err != nil {
		t.Fatalf("load root: %v", err)
	}

	rec := sendChat(t, s, cookie, fmt.Sprintf(`{"body":"second","replyToId":%d}`, root.ID))
	if rec.Code != http.StatusOK {
		t.Fatalf("reply status=%d body=%s", rec.Code, rec.Body.String())
	}
	var reply store.ChatMessage
	if err := db.Last(&reply).Error; err != nil {
		t.Fatalf("load reply: %v", err)
	}
	if reply.ReplyToID == nil || *reply.ReplyToID != root.ID {
		t.Fatalf("reply_to_id = %v, want %d", reply.ReplyToID, root.ID)
	}
}

func TestSendChatMessageRejectsUnknownReply(t *testing.T) {
	s, _, _ := newTestServer(t)
	_, cookie := chatTestUser(t, s, "ghostreply")

	rec := sendChat(t, s, cookie, `{"body":"second","replyToId":999999}`)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d, want 400 body=%s", rec.Code, rec.Body.String())
	}
}
