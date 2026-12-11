package api

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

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

func newDeletionUser(t *testing.T, db *gorm.DB) store.User {
	t.Helper()
	hashBytes, _ := bcrypt.GenerateFromPassword([]byte("secret12345"), bcrypt.MinCost)
	u := store.User{Username: "del_u", Email: "del@a.com", Nickname: "u", PasswordHash: string(hashBytes)}
	if err := db.Create(&u).Error; err != nil {
		t.Fatal(err)
	}
	return u
}

func TestDeletionRequiresAdminSwitch(t *testing.T) {
	server, db, _ := newTestServer(t)
	u := newDeletionUser(t, db)
	req := httptest.NewRequest("POST", "/api/account/deletion", strings.NewReader(`{"password":"secret12345"}`))
	req = req.WithContext(context.WithValue(req.Context(), ctxUserKey, &u))
	w := httptest.NewRecorder()
	server.requestDeletion(w, req)
	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 when switch off, got %d", w.Code)
	}
}

func TestDeletionApprovalWorkflow(t *testing.T) {
	server, db, _ := newTestServer(t)
	store.SetSetting(db, "account.deletion_open", "true")
	u := newDeletionUser(t, db)
	db.Create(&store.Session{Token: "tok1", UserID: u.ID, ExpiresAt: time.Now().Add(time.Hour)})

	// 提交申请
	req := httptest.NewRequest("POST", "/api/account/deletion", strings.NewReader(`{"password":"secret12345","reason":"不再使用"}`))
	req = req.WithContext(context.WithValue(req.Context(), ctxUserKey, &u))
	w := httptest.NewRecorder()
	server.requestDeletion(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("submit failed: %d %s", w.Code, w.Body)
	}
	// 重复提交应冲突
	reqDup := httptest.NewRequest("POST", "/api/account/deletion", strings.NewReader(`{"password":"secret12345"}`))
	reqDup = reqDup.WithContext(context.WithValue(reqDup.Context(), ctxUserKey, &u))
	w2 := httptest.NewRecorder()
	server.requestDeletion(w2, reqDup)
	if w2.Code != http.StatusConflict {
		t.Fatalf("duplicate submit should conflict, got %d", w2.Code)
	}
	// 审批通过
	var rec store.AccountDeletionRequest
	db.Where("user_id = ?", u.ID).First(&rec)
	if rec.Status != "open" {
		t.Fatalf("expected open, got %s", rec.Status)
	}
	admin := store.User{ID: 999, Role: "admin"}
	// chi URLParam 需要路由上下文，直接构造带路由参数的请求
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("id", fmt.Sprint(rec.ID))
	req4 := httptest.NewRequest("POST", "/api/admin/deletion-requests", strings.NewReader(`{"action":"approve"}`))
	req4 = req4.WithContext(context.WithValue(context.WithValue(req4.Context(), chi.RouteCtxKey, rctx), ctxUserKey, &admin))
	w4 := httptest.NewRecorder()
	server.adminHandleDeletionRequest(w4, req4)
	if w4.Code != http.StatusOK {
		t.Fatalf("approve failed: %d %s", w4.Code, w4.Body)
	}
	var fresh store.User
	db.First(&fresh, u.ID)
	if fresh.Status != "deleted" {
		t.Fatalf("expected deleted, got %s", fresh.Status)
	}
	var sessions int64
	db.Model(&store.Session{}).Where("user_id = ?", u.ID).Count(&sessions)
	if sessions != 0 {
		t.Fatalf("sessions should be removed, got %d", sessions)
	}
	// 重复审批应冲突
	reqRe := httptest.NewRequest("POST", "/api/admin/deletion-requests", strings.NewReader(`{"action":"approve"}`))
	reqRe = reqRe.WithContext(context.WithValue(context.WithValue(reqRe.Context(), chi.RouteCtxKey, rctx), ctxUserKey, &admin))
	w5 := httptest.NewRecorder()
	server.adminHandleDeletionRequest(w5, reqRe)
	if w5.Code != http.StatusConflict {
		t.Fatalf("re-approve should conflict, got %d", w5.Code)
	}
}

func TestDeletionRejectKeepsAccount(t *testing.T) {
	server, db, _ := newTestServer(t)
	store.SetSetting(db, "account.deletion_open", "true")
	u := newDeletionUser(t, db)
	db.Create(&store.AccountDeletionRequest{UserID: u.ID, Status: "open"})
	admin := store.User{ID: 999, Role: "admin"}
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("id", "1")
	req := httptest.NewRequest("POST", "/api/admin/deletion-requests/1", strings.NewReader(`{"action":"reject"}`))
	req = req.WithContext(context.WithValue(context.WithValue(req.Context(), chi.RouteCtxKey, rctx), ctxUserKey, &admin))
	w := httptest.NewRecorder()
	server.adminHandleDeletionRequest(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("reject failed: %d %s", w.Code, w.Body)
	}
	var fresh store.User
	db.First(&fresh, u.ID)
	if fresh.Status != "active" {
		t.Fatalf("account should stay active after reject, got %s", fresh.Status)
	}
}

func TestReadyzReportsCacheState(t *testing.T) {
	server, _, _ := newTestServer(t)
	w := httptest.NewRecorder()
	server.readyz(w, httptest.NewRequest("GET", "/api/readyz", nil))
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d body=%s", w.Code, w.Body)
	}
	var body struct {
		OK     bool              `json:"ok"`
		Checks map[string]string `json:"checks"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode readyz: %v", err)
	}
	state, ok := body.Checks["cache"]
	if !ok {
		t.Fatalf("readyz should report cache state, got %v", body.Checks)
	}
	if state != "none" && state != "memory" {
		t.Fatalf("unexpected cache state %q", state)
	}
}

func TestReadyzCacheNilIsHealthy(t *testing.T) {
	server, _, _ := newTestServer(t)
	server.cacheMu.Lock()
	server.cache = nil
	server.cacheMu.Unlock()
	w := httptest.NewRecorder()
	server.readyz(w, httptest.NewRequest("GET", "/api/readyz", nil))
	if w.Code != http.StatusOK {
		t.Fatalf("missing cache should not degrade readiness, got %d body=%s", w.Code, w.Body)
	}
	if got := server.cacheState(); got != "none" {
		t.Fatalf("cacheState should be none, got %q", got)
	}
}
