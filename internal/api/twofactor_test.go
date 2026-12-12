package api

import (
	"context"
	"encoding/base32"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"github.com/go-chi/chi/v5"
	"github.com/hk0/tide/internal/store"
)

// RFC 6238 附录 B 的 SHA1 测试密钥（ASCII "12345678901234567890"）。
var rfcSecret = base32.StdEncoding.WithPadding(base32.NoPadding).EncodeToString([]byte("12345678901234567890"))

func TestTOTPCodeRFC6238Vectors(t *testing.T) {
	cases := []struct {
		unix int64
		code string
	}{
		{59, "94287082"},
		{1111111109, "07081804"},
		{1111111111, "14050471"},
		{1234567890, "89005924"},
		{2000000000, "69279037"},
		{20000000000, "65353130"},
	}
	for _, tc := range cases {
		got, err := totpCode(rfcSecret, time.Unix(tc.unix, 0), 8)
		if err != nil {
			t.Fatalf("t=%d: %v", tc.unix, err)
		}
		if got != tc.code {
			t.Errorf("t=%d: got %s want %s", tc.unix, got, tc.code)
		}
	}
	six, err := TOTPCode(rfcSecret, time.Unix(59, 0))
	if err != nil || six != "287082" {
		t.Fatalf("6-digit code = %s err=%v", six, err)
	}
	if !VerifyTOTP(rfcSecret, "287082", time.Unix(59, 0)) {
		t.Fatal("valid code rejected")
	}
	if VerifyTOTP(rfcSecret, "287083", time.Unix(59, 0)) {
		t.Fatal("invalid code accepted")
	}
	if !VerifyTOTP(rfcSecret, "287082", time.Unix(59+30, 0)) {
		t.Fatal("code inside +1 window should pass")
	}
	if VerifyTOTP(rfcSecret, "287082", time.Unix(59+90, 0)) {
		t.Fatal("stale code accepted")
	}
}

func createAuthTestUser(t *testing.T, db *gorm.DB, name string) store.User {
	t.Helper()
	hash, err := bcrypt.GenerateFromPassword([]byte("pass-word-123"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	user := store.User{
		Username: name, Email: name + "@example.test", Nickname: name,
		PasswordHash: string(hash), Role: "member", Status: "active", EmailVerified: true,
		AuthVersion: 1, CreatedAt: time.Now(), LastSeenAt: time.Now(),
	}
	if err := db.Create(&user).Error; err != nil {
		t.Fatal(err)
	}
	return user
}

func enableTwoFactorForTest(t *testing.T, db *gorm.DB, userID uint, secret, recoveryJSON string) {
	t.Helper()
	now := time.Now()
	if err := db.Create(&store.TwoFactor{
		UserID: userID, Secret: secret, Enabled: true, RecoveryCodes: recoveryJSON,
		ConfirmedAt: &now, CreatedAt: now,
	}).Error; err != nil {
		t.Fatal(err)
	}
}

func authedRequest(s *Server, method, target, body, token string) *http.Request {
	var reader *strings.Reader
	if body == "" {
		reader = strings.NewReader("")
	} else {
		reader = strings.NewReader(body)
	}
	req := httptest.NewRequest(method, target, reader)
	req.AddCookie(&http.Cookie{Name: sessionCookie, Value: token})
	uc := &userContext{s: s, token: token}
	return req.WithContext(context.WithValue(req.Context(), ctxUserKey, uc))
}

func withChiParam(req *http.Request, key, value string) *http.Request {
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add(key, value)
	return req.WithContext(context.WithValue(req.Context(), chi.RouteCtxKey, rctx))
}

type testEnvelope struct {
	OK    bool            `json:"ok"`
	Data  json.RawMessage `json:"data"`
	Error string          `json:"error"`
}

func decodeEnvelope(t *testing.T, rec *httptest.ResponseRecorder) testEnvelope {
	t.Helper()
	var env testEnvelope
	if err := json.Unmarshal(rec.Body.Bytes(), &env); err != nil {
		t.Fatalf("decode body %q: %v", rec.Body.String(), err)
	}
	return env
}

func TestLoginRequiresTwoFactorBeforeSession(t *testing.T) {
	s, db, _ := newTestServer(t)
	user := createAuthTestUser(t, db, "tf-user")
	enableTwoFactorForTest(t, db, user.ID, rfcSecret, "")

	req := httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(`{"identity":"tf-user","password":"pass-word-123"}`))
	rec := httptest.NewRecorder()
	s.login(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("login status=%d body=%s", rec.Code, rec.Body.String())
	}
	var payload struct {
		TwoFactorRequired bool   `json:"twoFactorRequired"`
		Challenge         string `json:"challenge"`
		ExpiresIn         int    `json:"expiresIn"`
	}
	env := decodeEnvelope(t, rec)
	if err := json.Unmarshal(env.Data, &payload); err != nil {
		t.Fatal(err)
	}
	if !payload.TwoFactorRequired || payload.Challenge == "" || payload.ExpiresIn != int(twoFactorChallengeTTL.Seconds()) {
		t.Fatalf("unexpected payload %+v", payload)
	}
	var count int64
	db.Model(&store.Session{}).Where("user_id = ?", user.ID).Count(&count)
	if count != 0 {
		t.Fatalf("session must not be created before 2FA, got %d", count)
	}

	code, err := TOTPCode(rfcSecret, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	verifyReq := httptest.NewRequest(http.MethodPost, "/api/auth/2fa/verify",
		strings.NewReader(`{"challenge":"`+payload.Challenge+`","code":"`+code+`"}`))
	verifyRec := httptest.NewRecorder()
	s.twoFactorVerify(verifyRec, verifyReq)
	if verifyRec.Code != http.StatusOK {
		t.Fatalf("verify status=%d body=%s", verifyRec.Code, verifyRec.Body.String())
	}
	db.Model(&store.Session{}).Where("user_id = ?", user.ID).Count(&count)
	if count != 1 {
		t.Fatalf("session count after verify = %d", count)
	}
	if len(verifyRec.Result().Cookies()) == 0 {
		t.Fatal("verify should set the session cookie")
	}

	// 挑战被篡改时应拒绝。
	tampered := payload.Challenge[:len(payload.Challenge)-2] + "xy"
	badReq := httptest.NewRequest(http.MethodPost, "/api/auth/2fa/verify",
		strings.NewReader(`{"challenge":"`+tampered+`","code":"`+code+`"}`))
	badRec := httptest.NewRecorder()
	s.twoFactorVerify(badRec, badReq)
	if badRec.Code != http.StatusUnauthorized {
		t.Fatalf("tampered challenge status=%d", badRec.Code)
	}
}

func TestRecoveryCodeWorksOnlyOnce(t *testing.T) {
	s, db, _ := newTestServer(t)
	user := createAuthTestUser(t, db, "recovery-user")
	hash, err := bcrypt.GenerateFromPassword([]byte("abcdefgh"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	raw, _ := json.Marshal([]string{string(hash)})
	enableTwoFactorForTest(t, db, user.ID, rfcSecret, string(raw))

	challenge, err := s.issueTwoFactorChallenge(&user)
	if err != nil {
		t.Fatal(err)
	}
	body := `{"challenge":"` + challenge + `","code":"abcd-efgh"}`
	first := httptest.NewRecorder()
	s.twoFactorVerify(first, httptest.NewRequest(http.MethodPost, "/api/auth/2fa/verify", strings.NewReader(body)))
	if first.Code != http.StatusOK {
		t.Fatalf("first recovery verify status=%d body=%s", first.Code, first.Body.String())
	}
	var tf store.TwoFactor
	if err := db.First(&tf, "user_id = ?", user.ID).Error; err != nil {
		t.Fatal(err)
	}
	if strings.TrimSpace(tf.RecoveryCodes) != "[]" {
		t.Fatalf("recovery codes should be consumed, got %s", tf.RecoveryCodes)
	}

	second := httptest.NewRecorder()
	s.twoFactorVerify(second, httptest.NewRequest(http.MethodPost, "/api/auth/2fa/verify", strings.NewReader(body)))
	if second.Code != http.StatusUnauthorized {
		t.Fatalf("reused recovery code status=%d body=%s", second.Code, second.Body.String())
	}
}

func TestSessionListHidesTokensAndRevokeOthersKeepsCurrent(t *testing.T) {
	s, db, _ := newTestServer(t)
	user := createAuthTestUser(t, db, "session-user")
	tokens := []string{"token-aaaa", "token-bbbb", "token-cccc"}
	for _, token := range tokens {
		if err := db.Create(&store.Session{
			Token: token, UserID: user.ID, AuthVersion: user.AuthVersion,
			ExpiresAt: time.Now().Add(time.Hour), IP: "10.0.0.1", UserAgent: "test-agent",
			CreatedAt: time.Now(),
		}).Error; err != nil {
			t.Fatal(err)
		}
	}

	rec := httptest.NewRecorder()
	s.listSessions(rec, authedRequest(s, http.MethodGet, "/api/auth/sessions", "", tokens[0]))
	if rec.Code != http.StatusOK {
		t.Fatalf("list status=%d body=%s", rec.Code, rec.Body.String())
	}
	var views []sessionView
	env := decodeEnvelope(t, rec)
	if err := json.Unmarshal(env.Data, &views); err != nil {
		t.Fatal(err)
	}
	if len(views) != 3 {
		t.Fatalf("session count = %d", len(views))
	}
	for _, v := range views {
		if len(v.ID) != 16 {
			t.Fatalf("session id %q is not 16 hex chars", v.ID)
		}
		if strings.Contains(rec.Body.String(), "token-") {
			t.Fatal("session list leaked raw token")
		}
		if v.Current != (v.ID == sessionID(tokens[0])) {
			t.Fatalf("current flag mismatch for %s", v.ID)
		}
	}

	revokeRec := httptest.NewRecorder()
	s.revokeOtherSessions(revokeRec, authedRequest(s, http.MethodPost, "/api/auth/sessions/revoke-others", "", tokens[0]))
	if revokeRec.Code != http.StatusOK {
		t.Fatalf("revoke-others status=%d body=%s", revokeRec.Code, revokeRec.Body.String())
	}
	var left []store.Session
	db.Where("user_id = ?", user.ID).Find(&left)
	if len(left) != 1 || left[0].Token != tokens[0] {
		t.Fatalf("remaining sessions = %+v", left)
	}

	// 不能删除当前会话。
	delReq := authedRequest(s, http.MethodDelete, "/api/auth/sessions/"+sessionID(tokens[0]), "", tokens[0])
	delReq = withChiParam(delReq, "id", sessionID(tokens[0]))
	delRec := httptest.NewRecorder()
	s.deleteSession(delRec, delReq)
	if delRec.Code != http.StatusBadRequest {
		t.Fatalf("delete current status=%d body=%s", delRec.Code, delRec.Body.String())
	}
}

func TestChangePasswordInvalidatesOtherSessions(t *testing.T) {
	s, db, _ := newTestServer(t)
	user := createAuthTestUser(t, db, "pw-user")
	tokens := []string{"token-current", "token-other"}
	for _, token := range tokens {
		if err := db.Create(&store.Session{
			Token: token, UserID: user.ID, AuthVersion: user.AuthVersion,
			ExpiresAt: time.Now().Add(time.Hour), CreatedAt: time.Now(),
		}).Error; err != nil {
			t.Fatal(err)
		}
	}
	req := authedRequest(s, http.MethodPut, "/api/auth/password",
		`{"oldPassword":"pass-word-123","newPassword":"new-pass-456"}`, tokens[0])
	rec := httptest.NewRecorder()
	s.changePassword(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("change password status=%d body=%s", rec.Code, rec.Body.String())
	}
	var sessions []store.Session
	db.Where("user_id = ?", user.ID).Find(&sessions)
	if len(sessions) != 1 || sessions[0].Token != tokens[0] {
		t.Fatalf("remaining sessions = %+v", sessions)
	}
	var refreshed store.User
	db.First(&refreshed, user.ID)
	if refreshed.AuthVersion != user.AuthVersion+1 {
		t.Fatalf("auth version = %d", refreshed.AuthVersion)
	}
	if sessions[0].AuthVersion != refreshed.AuthVersion {
		t.Fatalf("current session auth version = %d", sessions[0].AuthVersion)
	}
	if bcrypt.CompareHashAndPassword([]byte(refreshed.PasswordHash), []byte("new-pass-456")) != nil {
		t.Fatal("password hash was not updated")
	}
}
