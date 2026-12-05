package api

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/hk0/tide/internal/store"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func createEmailTestUser(t *testing.T, db *gorm.DB, email string) store.User {
	t.Helper()
	hash, err := bcrypt.GenerateFromPassword([]byte("old-password-123"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	user := store.User{
		Username: "member-" + strings.Split(email, "@")[0], Email: email, Nickname: "Member",
		PasswordHash: string(hash), Role: "member", Status: "active", EmailVerified: true, AuthVersion: 1,
		CreatedAt: time.Now(), LastSeenAt: time.Now(),
	}
	if err := db.Create(&user).Error; err != nil {
		t.Fatal(err)
	}
	return user
}

func TestRegistrationVerificationCreatesPendingAccountWithoutSession(t *testing.T) {
	s, db, _ := newTestServer(t)
	store.SetSetting(db, "mail.require_verification", "true")
	body := `{"username":"new-member","nickname":"New Member","email":"new@example.test","password":"password-123"}`
	req := httptest.NewRequest(http.MethodPost, "/api/auth/register", strings.NewReader(body))
	rec := httptest.NewRecorder()
	s.register(rec, req)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"verificationRequired":true`) {
		t.Fatalf("registration status=%d response=%s", rec.Code, rec.Body.String())
	}
	var user store.User
	if err := db.Where("email = ?", "new@example.test").First(&user).Error; err != nil {
		t.Fatal(err)
	}
	if user.EmailVerified {
		t.Fatal("new account should remain unverified")
	}
	var sessions int64
	db.Model(&store.Session{}).Where("user_id = ?", user.ID).Count(&sessions)
	if sessions != 0 {
		t.Fatalf("session count = %d", sessions)
	}
	var token store.EmailToken
	if err := db.Where("user_id = ? AND purpose = ?", user.ID, emailTokenVerification).First(&token).Error; err != nil {
		t.Fatal(err)
	}
	if len(token.TokenHash) != 64 || token.ExpiresAt.Sub(token.CreatedAt) != verificationTokenTTL {
		t.Fatalf("token record = %+v", token)
	}
}

func TestRegistrationWithoutVerificationCreatesVerifiedAccount(t *testing.T) {
	s, db, _ := newTestServer(t)
	body := `{"username":"new-member","nickname":"New Member","email":"New@Example.Test","password":"password-123"}`
	req := httptest.NewRequest(http.MethodPost, "/api/auth/register", strings.NewReader(body))
	rec := httptest.NewRecorder()
	s.register(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("registration status=%d response=%s", rec.Code, rec.Body.String())
	}
	var user store.User
	if err := db.Where("username = ?", "new-member").First(&user).Error; err != nil {
		t.Fatal(err)
	}
	if !user.EmailVerified || user.Email != "new@example.test" {
		t.Fatalf("new account email=%q verified=%v", user.Email, user.EmailVerified)
	}
}

func TestMigrationMarksExistingAccountsVerified(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(fmt.Sprintf("file:%s?mode=memory&cache=shared", t.Name())), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := db.Exec(`CREATE TABLE users (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		username TEXT NOT NULL,
		email TEXT NOT NULL,
		password_hash TEXT NOT NULL,
		role TEXT NOT NULL DEFAULT 'member',
		status TEXT NOT NULL DEFAULT 'active'
	)`).Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Exec("INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)", "legacy", "legacy@example.test", "hash").Error; err != nil {
		t.Fatal(err)
	}
	if err := store.Migrate(db); err != nil {
		t.Fatal(err)
	}
	var legacy store.User
	if err := db.Where("email = ?", "legacy@example.test").First(&legacy).Error; err != nil {
		t.Fatal(err)
	}
	if !legacy.EmailVerified {
		t.Fatal("existing account should migrate as verified")
	}
}

func TestMigratePreservesUnverifiedAccountAfterEmailChange(t *testing.T) {
	_, db, _ := newTestServer(t)
	user := createEmailTestUser(t, db, "restart@example.test")
	if err := db.Exec("UPDATE users SET email_verified = ? WHERE id = ?", false, user.ID).Error; err != nil {
		t.Fatal(err)
	}
	if err := store.Migrate(db); err != nil {
		t.Fatal(err)
	}
	if err := db.First(&user, user.ID).Error; err != nil {
		t.Fatal(err)
	}
	if user.EmailVerified {
		t.Fatal("re-running migration must not re-verify a pending account")
	}
}

func TestEmailTokenPurposeExpiryAndSingleUse(t *testing.T) {
	_, db, _ := newTestServer(t)
	user := createEmailTestUser(t, db, "token@example.test")
	now := time.Now()
	verification, err := issueEmailToken(db, user.ID, emailTokenVerification, now)
	if err != nil {
		t.Fatal(err)
	}
	var record store.EmailToken
	if err := db.Where("user_id = ?", user.ID).First(&record).Error; err != nil {
		t.Fatal(err)
	}
	if record.TokenHash != emailTokenDigest(verification) || record.TokenHash == verification || record.Email != user.Email {
		t.Fatal("database must store only the token digest")
	}
	apply := func(_ *gorm.DB, _ store.EmailToken) error { return nil }
	if err := consumeEmailToken(db, verification, emailTokenPasswordReset, now, apply); !errors.Is(err, errInvalidEmailToken) {
		t.Fatalf("wrong-purpose token error = %v", err)
	}
	if err := consumeEmailToken(db, verification, emailTokenVerification, now.Add(verificationTokenTTL), apply); !errors.Is(err, errInvalidEmailToken) {
		t.Fatalf("expired token error = %v", err)
	}
	if err := consumeEmailToken(db, verification, emailTokenVerification, now, apply); err != nil {
		t.Fatal(err)
	}
	if err := consumeEmailToken(db, verification, emailTokenVerification, now, apply); !errors.Is(err, errInvalidEmailToken) {
		t.Fatalf("replay error = %v", err)
	}
}

func TestEmailTokenConsumptionRollsBackWhenAccountUpdateFails(t *testing.T) {
	_, db, _ := newTestServer(t)
	user := createEmailTestUser(t, db, "rollback@example.test")
	token, err := issueEmailToken(db, user.ID, emailTokenVerification, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	applyErr := errors.New("account update failed")
	if err := consumeEmailToken(db, token, emailTokenVerification, time.Now(), func(*gorm.DB, store.EmailToken) error {
		return applyErr
	}); !errors.Is(err, applyErr) {
		t.Fatalf("consume error = %v", err)
	}
	var record store.EmailToken
	if err := db.Where("user_id = ? AND purpose = ?", user.ID, emailTokenVerification).First(&record).Error; err != nil {
		t.Fatal(err)
	}
	if record.UsedAt != nil {
		t.Fatal("token consumption should roll back with account update")
	}
}

func TestConfirmEmailVerificationAndRejectReplay(t *testing.T) {
	s, db, _ := newTestServer(t)
	user := createEmailTestUser(t, db, "verify@example.test")
	if err := db.Model(&user).Update("email_verified", false).Error; err != nil {
		t.Fatal(err)
	}
	token, err := issueEmailToken(db, user.ID, emailTokenVerification, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	body, _ := json.Marshal(emailTokenReq{Token: token})
	request := func() *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodPost, "/api/auth/email/verification/confirm", strings.NewReader(string(body)))
		rec := httptest.NewRecorder()
		s.confirmEmailVerification(rec, req)
		return rec
	}
	if rec := request(); rec.Code != http.StatusOK {
		t.Fatalf("verify status=%d response=%s", rec.Code, rec.Body.String())
	}
	if rec := request(); rec.Code != http.StatusBadRequest {
		t.Fatalf("replay status=%d", rec.Code)
	}
	if err := db.First(&user, user.ID).Error; err != nil || !user.EmailVerified {
		t.Fatalf("user verified=%v err=%v", user.EmailVerified, err)
	}
}

func TestEmailTokenCannotBeUsedAfterAccountEmailChanges(t *testing.T) {
	s, db, _ := newTestServer(t)
	user := createEmailTestUser(t, db, "old@example.test")
	if err := db.Model(&user).Update("email_verified", false).Error; err != nil {
		t.Fatal(err)
	}
	token, err := issueEmailToken(db, user.ID, emailTokenVerification, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if err := db.Model(&user).Updates(map[string]any{"email": "new@example.test", "email_verified": false}).Error; err != nil {
		t.Fatal(err)
	}
	body, _ := json.Marshal(emailTokenReq{Token: token})
	req := httptest.NewRequest(http.MethodPost, "/api/auth/email/verification/confirm", strings.NewReader(string(body)))
	rec := httptest.NewRecorder()
	s.confirmEmailVerification(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("verification status=%d response=%s", rec.Code, rec.Body.String())
	}
	if err := db.First(&user, user.ID).Error; err != nil {
		t.Fatal(err)
	}
	if user.Email != "new@example.test" || user.EmailVerified {
		t.Fatalf("account email=%q verified=%v", user.Email, user.EmailVerified)
	}
	var record store.EmailToken
	if err := db.Where("user_id = ? AND purpose = ?", user.ID, emailTokenVerification).First(&record).Error; err != nil {
		t.Fatal(err)
	}
	if record.UsedAt != nil {
		t.Fatal("email mismatch must roll back token consumption")
	}
}

func TestAdminEmailChangeInvalidatesEmailTokensAndVerification(t *testing.T) {
	s, db, _ := newTestServer(t)
	admin := createEmailTestUser(t, db, "admin@example.test")
	admin.Role = "admin"
	if err := db.Model(&admin).Update("role", "admin").Error; err != nil {
		t.Fatal(err)
	}
	target := createEmailTestUser(t, db, "old-address@example.test")
	if err := db.Model(&target).Update("email_verified", false).Error; err != nil {
		t.Fatal(err)
	}
	if _, err := issueEmailToken(db, target.ID, emailTokenVerification, time.Now()); err != nil {
		t.Fatal(err)
	}
	session, err := s.createSession(httptest.NewRecorder(), httptest.NewRequest(http.MethodPost, "/api/auth/login", nil), admin.ID, admin.AuthVersion)
	if err != nil {
		t.Fatal(err)
	}
	body := `{"email":"new-address@example.test"}`
	req := httptest.NewRequest(http.MethodPut, fmt.Sprintf("/api/admin/users/%d", target.ID), strings.NewReader(body))
	req.AddCookie(&http.Cookie{Name: sessionCookie, Value: session.Token})
	rec := httptest.NewRecorder()
	s.Router().ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("admin update status=%d response=%s", rec.Code, rec.Body.String())
	}
	if err := db.First(&target, target.ID).Error; err != nil {
		t.Fatal(err)
	}
	if target.Email != "new-address@example.test" || target.EmailVerified {
		t.Fatalf("account email=%q verified=%v", target.Email, target.EmailVerified)
	}
	var tokens int64
	db.Model(&store.EmailToken{}).Where("user_id = ?", target.ID).Count(&tokens)
	if tokens != 0 {
		t.Fatalf("email token count after address change = %d", tokens)
	}
}

func TestSessionCreatedWithPreResetAuthVersionIsRejected(t *testing.T) {
	s, db, _ := newTestServer(t)
	user := createEmailTestUser(t, db, "session-version@example.test")
	if err := db.First(&user, user.ID).Error; err != nil {
		t.Fatal(err)
	}
	oldVersion := user.AuthVersion
	if err := db.Model(&user).Update("auth_version", gorm.Expr("auth_version + 1")).Error; err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodPost, "/api/auth/login", nil)
	rec := httptest.NewRecorder()
	sess, err := s.createSession(rec, req, user.ID, oldVersion)
	if err != nil {
		t.Fatal(err)
	}
	ctx := &userContext{s: s, token: sess.Token}
	if got := ctx.currentUser(); got != nil {
		t.Fatalf("session with stale auth version resolved user %+v", got)
	}
}

func TestPasswordResetRevokesSessionsAndRejectsReplay(t *testing.T) {
	s, db, _ := newTestServer(t)
	store.SetSetting(db, "mail.password_reset", "true")
	user := createEmailTestUser(t, db, "reset@example.test")
	if err := db.Create(&store.Session{Token: "reset-session", UserID: user.ID, ExpiresAt: time.Now().Add(time.Hour)}).Error; err != nil {
		t.Fatal(err)
	}
	token, err := issueEmailToken(db, user.ID, emailTokenPasswordReset, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	body, _ := json.Marshal(passwordResetReq{Token: token, Password: "new-password-456"})
	request := func() *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodPost, "/api/auth/password/reset/confirm", strings.NewReader(string(body)))
		rec := httptest.NewRecorder()
		s.confirmPasswordReset(rec, req)
		return rec
	}
	if rec := request(); rec.Code != http.StatusOK {
		t.Fatalf("reset status=%d response=%s", rec.Code, rec.Body.String())
	}
	var sessions int64
	db.Model(&store.Session{}).Where("user_id = ?", user.ID).Count(&sessions)
	if sessions != 0 {
		t.Fatalf("remaining sessions = %d", sessions)
	}
	if err := db.First(&user, user.ID).Error; err != nil {
		t.Fatal(err)
	}
	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte("new-password-456")); err != nil {
		t.Fatal("new password not saved")
	}
	if rec := request(); rec.Code != http.StatusBadRequest {
		t.Fatalf("replay status=%d", rec.Code)
	}
}

func TestLoginRequiresVerificationOnlyWhileEnabled(t *testing.T) {
	s, db, _ := newTestServer(t)
	user := createEmailTestUser(t, db, "pending@example.test")
	db.Model(&user).Update("email_verified", false)
	store.SetSetting(db, "mail.require_verification", "true")
	body := `{"identity":"pending@example.test","password":"old-password-123"}`
	login := func() *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(body))
		rec := httptest.NewRecorder()
		s.login(rec, req)
		return rec
	}
	if rec := login(); rec.Code != http.StatusForbidden {
		t.Fatalf("pending login status=%d", rec.Code)
	}
	store.SetSetting(db, "mail.require_verification", "false")
	if rec := login(); rec.Code != http.StatusOK {
		t.Fatalf("login after disabling verification status=%d response=%s", rec.Code, rec.Body.String())
	}
}

func TestPasswordResetRequestHidesAccountExistenceAndHonorsCooldown(t *testing.T) {
	s, db, _ := newTestServer(t)
	store.SetSetting(db, "mail.password_reset", "true")
	user := createEmailTestUser(t, db, "known@example.test")
	request := func(email string) string {
		req := httptest.NewRequest(http.MethodPost, "/api/auth/password/reset/request", strings.NewReader(fmt.Sprintf(`{"email":%q}`, email)))
		rec := httptest.NewRecorder()
		s.requestPasswordReset(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("request status=%d response=%s", rec.Code, rec.Body.String())
		}
		return rec.Body.String()
	}
	known := request("known@example.test")
	unknown := request("missing@example.test")
	if known != unknown {
		t.Fatalf("responses reveal account existence: %q != %q", known, unknown)
	}
	var count int64
	db.Model(&store.EmailToken{}).Where("user_id = ? AND purpose = ?", user.ID, emailTokenPasswordReset).Count(&count)
	if count != 1 {
		t.Fatalf("token count after first request = %d", count)
	}
	var first store.EmailToken
	if err := db.Where("user_id = ? AND purpose = ?", user.ID, emailTokenPasswordReset).First(&first).Error; err != nil {
		t.Fatal(err)
	}
	request("known@example.test")
	db.Model(&store.EmailToken{}).Where("user_id = ? AND purpose = ?", user.ID, emailTokenPasswordReset).Count(&count)
	if count != 1 {
		t.Fatalf("cooldown token count = %d", count)
	}
	var afterCooldown store.EmailToken
	if err := db.Where("user_id = ? AND purpose = ?", user.ID, emailTokenPasswordReset).First(&afterCooldown).Error; err != nil {
		t.Fatal(err)
	}
	if first.TokenHash != afterCooldown.TokenHash || !first.CreatedAt.Equal(afterCooldown.CreatedAt) {
		t.Fatal("cooldown request replaced the active token")
	}
}

func TestEmailTokenCooldownAndPurposeAreIndependent(t *testing.T) {
	_, db, _ := newTestServer(t)
	user := createEmailTestUser(t, db, "cooldown@example.test")
	now := time.Now()
	first, issued, err := issueEmailTokenAfterCooldown(db, user.ID, emailTokenVerification, now)
	if err != nil || !issued || first == "" {
		t.Fatalf("first issue token=%t err=%v", issued, err)
	}
	second, issued, err := issueEmailTokenAfterCooldown(db, user.ID, emailTokenVerification, now.Add(time.Second))
	if err != nil || issued || second != "" {
		t.Fatalf("cooldown issue token=%t err=%v", issued, err)
	}
	reset, issued, err := issueEmailTokenAfterCooldown(db, user.ID, emailTokenPasswordReset, now.Add(time.Second))
	if err != nil || !issued || reset == "" {
		t.Fatalf("independent purpose issue token=%t err=%v", issued, err)
	}
}

func TestAdminCannotEnableEmailFlowsWithoutSMTP(t *testing.T) {
	s, _, _ := newTestServer(t)
	body, _ := json.Marshal(settingsReq{
		Name:      "Tide",
		EmailAuth: &emailAuthSettings{PasswordReset: true},
	})
	req := httptest.NewRequest(http.MethodPut, "/api/admin/settings", strings.NewReader(string(body)))
	rec := httptest.NewRecorder()
	s.updateSettings(rec, req)
	if rec.Code != http.StatusBadRequest || !strings.Contains(rec.Body.String(), "SMTP") {
		t.Fatalf("status=%d response=%s", rec.Code, rec.Body.String())
	}
}
