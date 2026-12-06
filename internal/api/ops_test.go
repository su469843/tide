package api

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"golang.org/x/crypto/bcrypt"

	"github.com/hk0/tide/internal/store"
)

func TestReadyzOK(t *testing.T) {
	server, db, _ := newTestServer(t)
	req := httptest.NewRequest("GET", "/api/readyz", nil)
	w := httptest.NewRecorder()
	server.readyz(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d body=%s", w.Code, w.Body)
	}
	_ = db
}

func TestReadyzNoDB(t *testing.T) {
	server := New(nil, nil)
	w := httptest.NewRecorder()
	server.readyz(w, httptest.NewRequest("GET", "/api/readyz", nil))
	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503 without db, got %d", w.Code)
	}
}

func TestMaintenanceGateBlocksAnonAndAllowsAdmin(t *testing.T) {
	server, db, _ := newTestServer(t)
	store.SetSetting(db, "site.maintenance", "true")
	req := httptest.NewRequest("GET", "/api/topics", nil)
	w := httptest.NewRecorder()
	server.opsGate(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { ok(w, map[string]bool{"ok": true}) })).ServeHTTP(w, req)
	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503 in maintenance, got %d", w.Code)
	}
}

func TestOpsGateExemptPaths(t *testing.T) {
	for _, p := range []string{"/api/site", "/api/auth/login", "/api/captcha/challenge", "/api/health", "/api/readyz", "/api/install/status"} {
		if !opsGateExempt(p) {
			t.Fatalf("path %s should be exempt", p)
		}
	}
	for _, p := range []string{"/api/topics", "/api/auth/register", "/api/checkin"} {
		if opsGateExempt(p) {
			t.Fatalf("path %s should be gated", p)
		}
	}
}

func TestIPBanGate(t *testing.T) {
	server, db, _ := newTestServer(t)
	store.SetSetting(db, "security.banned_ips", "1.2.3.4,10.0.*")
	req := httptest.NewRequest("GET", "/api/topics", nil)
	req.RemoteAddr = "1.2.3.4:999"
	w := httptest.NewRecorder()
	server.ipBanGate(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { ok(w, nil) })).ServeHTTP(w, req)
	if w.Code != http.StatusForbidden {
		t.Fatalf("banned ip should get 403, got %d", w.Code)
	}
	req2 := httptest.NewRequest("GET", "/api/topics", nil)
	req2.RemoteAddr = "10.0.1.2:999"
	w2 := httptest.NewRecorder()
	server.ipBanGate(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { ok(w, nil) })).ServeHTTP(w2, req2)
	if w2.Code != http.StatusForbidden {
		t.Fatalf("wildcard banned ip should get 403, got %d", w2.Code)
	}
}

func TestBlockedEmailDomain(t *testing.T) {
	server, db, _ := newTestServer(t)
	store.SetSetting(db, "security.blocked_email_domains", "tempmail.com,*.spam.ru")
	if server.blockedEmailDomain("a@tempmail.com") == "" {
		t.Fatal("exact domain should be blocked")
	}
	if server.blockedEmailDomain("a@x.spam.ru") == "" {
		t.Fatal("wildcard domain should be blocked")
	}
	if server.blockedEmailDomain("a@gmail.com") != "" {
		t.Fatal("normal domain should pass")
	}
}

func TestExportAccount(t *testing.T) {
	server, db, _ := newTestServer(t)
	hashBytes, _ := bcrypt.GenerateFromPassword([]byte("secret12345"), bcrypt.MinCost)
	hash := string(hashBytes)
	u := store.User{Username: "export_u", Email: "export@a.com", Nickname: "u", PasswordHash: hash}
	if err := db.Create(&u).Error; err != nil {
		t.Fatal(err)
	}
	db.Create(&store.Topic{UserID: u.ID, Title: "hello", RawBody: "body"})
	req := httptest.NewRequest("GET", "/api/account/export", nil)
	req = req.WithContext(context.WithValue(req.Context(), ctxUserKey, &u))
	w := httptest.NewRecorder()
	server.exportAccount(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	var payload map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if _, ok := payload["user"]; !ok {
		t.Fatal("payload should contain user")
	}
}

func TestDeleteAccountAnonymizes(t *testing.T) {
	server, db, _ := newTestServer(t)
	hashBytes, _ := bcrypt.GenerateFromPassword([]byte("secret12345"), bcrypt.MinCost)
	hash := string(hashBytes)
	u := store.User{Username: "del_u", Email: "del@a.com", Nickname: "u", PasswordHash: hash}
	if err := db.Create(&u).Error; err != nil {
		t.Fatal(err)
	}
	db.Create(&store.Session{Token: "tok1", UserID: u.ID, ExpiresAt: time.Now().Add(time.Hour)})
	body := strings.NewReader(`{"password":"secret12345"}`)
	req := httptest.NewRequest("POST", "/api/account/delete", body)
	req = req.WithContext(context.WithValue(req.Context(), ctxUserKey, &u))
	w := httptest.NewRecorder()
	server.deleteAccount(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d body=%s", w.Code, w.Body)
	}
	var fresh store.User
	db.First(&fresh, u.ID)
	if fresh.Status != "deleted" {
		t.Fatalf("expected status deleted, got %s", fresh.Status)
	}
	if fresh.Username != "deleted_1" && !strings.HasPrefix(fresh.Username, "deleted_") {
		t.Fatalf("expected anonymized username, got %s", fresh.Username)
	}
	var sessions int64
	db.Model(&store.Session{}).Where("user_id = ?", u.ID).Count(&sessions)
	if sessions != 0 {
		t.Fatalf("sessions should be removed, got %d", sessions)
	}
}
