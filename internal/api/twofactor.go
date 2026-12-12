package api

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/store"
)

const (
	twoFactorChallengeTTL = 5 * time.Minute
	recoveryCodeCount     = 10
	recoveryCodeAlphabet  = "abcdefghijklmnopqrstuvwxyz234567"
)

var errInvalidChallenge = errors.New("invalid challenge")

type twoFactorChallenge struct {
	UserID      uint   `json:"uid"`
	AuthVersion uint   `json:"av"`
	ExpiresAt   int64  `json:"exp"`
	Nonce       string `json:"nonce"`
}

func (s *Server) challengeKey() []byte {
	if s.cfg != nil && s.cfg.Secret != "" {
		return []byte(s.cfg.Secret)
	}
	return []byte("tide-2fa")
}

func (s *Server) signChallenge(payload string) string {
	mac := hmac.New(sha256.New, s.challengeKey())
	mac.Write([]byte(payload))
	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

// issueTwoFactorChallenge 生成无状态挑战令牌：base64url(payload).base64url(sig)。
func (s *Server) issueTwoFactorChallenge(u *store.User) (string, error) {
	nonce, err := randomHex(16)
	if err != nil {
		return "", err
	}
	payload, err := json.Marshal(twoFactorChallenge{
		UserID:      u.ID,
		AuthVersion: u.AuthVersion,
		ExpiresAt:   time.Now().Add(twoFactorChallengeTTL).Unix(),
		Nonce:       nonce,
	})
	if err != nil {
		return "", err
	}
	encoded := base64.RawURLEncoding.EncodeToString(payload)
	return encoded + "." + s.signChallenge(encoded), nil
}

func (s *Server) parseTwoFactorChallenge(token string) (*twoFactorChallenge, error) {
	encoded, sig, ok := strings.Cut(strings.TrimSpace(token), ".")
	if !ok || encoded == "" || sig == "" {
		return nil, errInvalidChallenge
	}
	expected := s.signChallenge(encoded)
	if !hmac.Equal([]byte(expected), []byte(sig)) {
		return nil, errInvalidChallenge
	}
	raw, err := base64.RawURLEncoding.DecodeString(encoded)
	if err != nil {
		return nil, errInvalidChallenge
	}
	var ch twoFactorChallenge
	if err := json.Unmarshal(raw, &ch); err != nil {
		return nil, errInvalidChallenge
	}
	if ch.UserID == 0 || ch.ExpiresAt < time.Now().Unix() {
		return nil, errInvalidChallenge
	}
	return &ch, nil
}

func randomHex(n int) (string, error) {
	buf := make([]byte, n)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return hex.EncodeToString(buf), nil
}

// loadTwoFactor 读取用户的 2FA 配置，不存在时返回 nil。
func (s *Server) loadTwoFactor(userID uint) (*store.TwoFactor, error) {
	var tf store.TwoFactor
	err := s.DB().First(&tf, "user_id = ?", userID).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &tf, nil
}

func (s *Server) twoFactorStatus(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	tf, err := s.loadTwoFactor(u.ID)
	if err != nil {
		fail(w, http.StatusInternalServerError, "读取两步验证状态失败")
		return
	}
	ok(w, map[string]any{"enabled": tf != nil && tf.Enabled})
}

func (s *Server) siteIssuer() string {
	name := store.GetSetting(s.DB(), "site.name", "")
	if strings.TrimSpace(name) == "" && s.cfg != nil {
		name = s.cfg.SiteName
	}
	if strings.TrimSpace(name) == "" {
		name = "Tide"
	}
	return name
}

func (s *Server) twoFactorSetup(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	tf, err := s.loadTwoFactor(u.ID)
	if err != nil {
		fail(w, http.StatusInternalServerError, "读取两步验证状态失败")
		return
	}
	if tf != nil && tf.Enabled {
		fail(w, http.StatusConflict, "两步验证已开启，如需重新绑定请先关闭")
		return
	}
	secret, err := GenerateSecret()
	if err != nil {
		fail(w, http.StatusInternalServerError, "生成密钥失败")
		return
	}
	db := s.DB()
	if err := db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("user_id = ?", u.ID).Delete(&store.TwoFactor{}).Error; err != nil {
			return err
		}
		return tx.Create(&store.TwoFactor{UserID: u.ID, Secret: secret, Enabled: false, CreatedAt: time.Now()}).Error
	}); err != nil {
		fail(w, http.StatusInternalServerError, "保存密钥失败")
		return
	}
	issuer := s.siteIssuer()
	account := u.Username
	if account == "" {
		account = u.Email
	}
	label := url.PathEscape(issuer + ":" + account)
	otpauth := "otpauth://totp/" + label +
		"?secret=" + secret +
		"&issuer=" + url.QueryEscape(issuer) +
		"&algorithm=SHA1&digits=6&period=30"
	s.audit(u.ID, "2fa.setup", "user", u.ID, "生成两步验证密钥")
	ok(w, map[string]any{"secret": secret, "otpauthUrl": otpauth, "account": account})
}

type twoFactorCodeReq struct {
	Code string `json:"code"`
}

func normalizeRecoveryCode(code string) string {
	code = strings.ToLower(strings.TrimSpace(code))
	code = strings.ReplaceAll(code, " ", "")
	code = strings.ReplaceAll(code, "-", "")
	return code
}

func generateRecoveryCodes(count int) ([]string, error) {
	codes := make([]string, 0, count)
	seen := map[string]bool{}
	for len(codes) < count {
		buf := make([]byte, 8)
		if _, err := rand.Read(buf); err != nil {
			return nil, err
		}
		var b strings.Builder
		for i, v := range buf {
			if i == 4 {
				b.WriteByte('-')
			}
			b.WriteByte(recoveryCodeAlphabet[int(v)%len(recoveryCodeAlphabet)])
		}
		code := b.String()
		if seen[code] {
			continue
		}
		seen[code] = true
		codes = append(codes, code)
	}
	return codes, nil
}

func hashRecoveryCodes(codes []string) (string, error) {
	hashes := make([]string, 0, len(codes))
	for _, code := range codes {
		h, err := bcrypt.GenerateFromPassword([]byte(normalizeRecoveryCode(code)), bcrypt.DefaultCost)
		if err != nil {
			return "", err
		}
		hashes = append(hashes, string(h))
	}
	raw, err := json.Marshal(hashes)
	if err != nil {
		return "", err
	}
	return string(raw), nil
}

func decodeRecoveryHashes(stored string) []string {
	if strings.TrimSpace(stored) == "" {
		return nil
	}
	var hashes []string
	if err := json.Unmarshal([]byte(stored), &hashes); err != nil {
		return nil
	}
	return hashes
}

// consumeRecoveryCode 在哈希列表中查找匹配的恢复码；命中时返回剩余列表。
func consumeRecoveryCode(stored, code string) (string, bool) {
	normalized := normalizeRecoveryCode(code)
	if len(normalized) != 8 {
		return stored, false
	}
	hashes := decodeRecoveryHashes(stored)
	for i, h := range hashes {
		if bcrypt.CompareHashAndPassword([]byte(h), []byte(normalized)) == nil {
			remaining := append(append([]string{}, hashes[:i]...), hashes[i+1:]...)
			raw, err := json.Marshal(remaining)
			if err != nil {
				return stored, false
			}
			return string(raw), true
		}
	}
	return stored, false
}

func (s *Server) twoFactorEnable(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	var req twoFactorCodeReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	tf, err := s.loadTwoFactor(u.ID)
	if err != nil {
		fail(w, http.StatusInternalServerError, "读取两步验证状态失败")
		return
	}
	if tf == nil || strings.TrimSpace(tf.Secret) == "" {
		fail(w, http.StatusBadRequest, "请先获取密钥后再启用两步验证")
		return
	}
	if tf.Enabled {
		fail(w, http.StatusConflict, "两步验证已开启，如需重新绑定请先关闭")
		return
	}
	if !VerifyTOTP(tf.Secret, req.Code, time.Now()) {
		fail(w, http.StatusBadRequest, "验证码不正确")
		return
	}
	codes, err := generateRecoveryCodes(recoveryCodeCount)
	if err != nil {
		fail(w, http.StatusInternalServerError, "生成恢复码失败")
		return
	}
	hashed, err := hashRecoveryCodes(codes)
	if err != nil {
		fail(w, http.StatusInternalServerError, "生成恢复码失败")
		return
	}
	now := time.Now()
	if err := s.DB().Model(&store.TwoFactor{}).Where("user_id = ?", u.ID).Updates(map[string]any{
		"enabled":        true,
		"recovery_codes": hashed,
		"confirmed_at":   now,
	}).Error; err != nil {
		fail(w, http.StatusInternalServerError, "启用两步验证失败")
		return
	}
	s.audit(u.ID, "2fa.enable", "user", u.ID, "启用两步验证")
	ok(w, map[string]any{"enabled": true, "recoveryCodes": codes})
}

type twoFactorDisableReq struct {
	Password string `json:"password"`
}

func (s *Server) twoFactorDisable(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	var req twoFactorDisableReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(u.PasswordHash), []byte(req.Password)) != nil {
		fail(w, http.StatusBadRequest, "密码不正确")
		return
	}
	tf, err := s.loadTwoFactor(u.ID)
	if err != nil {
		fail(w, http.StatusInternalServerError, "读取两步验证状态失败")
		return
	}
	if tf == nil || !tf.Enabled {
		fail(w, http.StatusBadRequest, "两步验证尚未开启")
		return
	}
	if err := s.DB().Where("user_id = ?", u.ID).Delete(&store.TwoFactor{}).Error; err != nil {
		fail(w, http.StatusInternalServerError, "关闭两步验证失败")
		return
	}
	s.audit(u.ID, "2fa.disable", "user", u.ID, "关闭两步验证")
	ok(w, map[string]any{"enabled": false})
}

type twoFactorVerifyReq struct {
	Challenge string `json:"challenge"`
	Code      string `json:"code"`
}

func (s *Server) twoFactorVerify(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	if db == nil {
		fail(w, http.StatusServiceUnavailable, "站点尚未安装")
		return
	}
	var req twoFactorVerifyReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	ch, err := s.parseTwoFactorChallenge(req.Challenge)
	if err != nil {
		fail(w, http.StatusUnauthorized, "验证已过期，请重新登录")
		return
	}
	var user store.User
	if err := db.Preload("Group").First(&user, ch.UserID).Error; err != nil {
		fail(w, http.StatusUnauthorized, "验证已过期，请重新登录")
		return
	}
	if user.Status != "active" || user.AuthVersion != ch.AuthVersion {
		fail(w, http.StatusUnauthorized, "登录状态已失效，请重新登录")
		return
	}
	tf, err := s.loadTwoFactor(user.ID)
	if err != nil {
		fail(w, http.StatusInternalServerError, "读取两步验证状态失败")
		return
	}
	if tf == nil || !tf.Enabled || strings.TrimSpace(tf.Secret) == "" {
		fail(w, http.StatusBadRequest, "该账号未开启两步验证")
		return
	}
	code := strings.TrimSpace(req.Code)
	if code == "" {
		fail(w, http.StatusBadRequest, "请输入验证码或恢复码")
		return
	}
	valid := VerifyTOTP(tf.Secret, code, time.Now())
	if !valid {
		remaining, matched := consumeRecoveryCode(tf.RecoveryCodes, code)
		if !matched {
			s.audit(user.ID, "2fa.verify_failed", "user", user.ID, "")
			fail(w, http.StatusUnauthorized, "验证码或恢复码不正确")
			return
		}
		// 用旧值做条件更新，避免两个并发请求同时消费同一个恢复码。
		res := db.Model(&store.TwoFactor{}).
			Where("user_id = ? AND recovery_codes = ?", user.ID, tf.RecoveryCodes).
			Update("recovery_codes", remaining)
		if res.Error != nil {
			fail(w, http.StatusInternalServerError, "验证失败，请稍后再试")
			return
		}
		if res.RowsAffected != 1 {
			fail(w, http.StatusUnauthorized, "恢复码已被使用，请换一个")
			return
		}
		s.audit(user.ID, "2fa.recovery_used", "user", user.ID, "使用恢复码登录")
	}
	db.Model(&user).Update("last_seen_at", time.Now())
	s.finishLogin(w, r, &user)
}
