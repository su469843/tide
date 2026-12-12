package api

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"html"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/hk0/tide/internal/store"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

const (
	emailTokenVerification  = "verification"
	emailTokenPasswordReset = "password_reset"
	verificationTokenTTL    = 24 * time.Hour
	passwordResetTokenTTL   = time.Hour
	emailSendCooldown       = time.Minute
)

var errInvalidEmailToken = errors.New("invalid or expired email token")

type emailAddressReq struct {
	Email string `json:"email"`
}

type emailTokenReq struct {
	Token string `json:"token"`
}

type passwordResetReq struct {
	Token    string `json:"token"`
	Password string `json:"password"`
}

func emailTokenDigest(token string) string {
	digest := sha256.Sum256([]byte(token))
	return hex.EncodeToString(digest[:])
}

func issueEmailToken(tx *gorm.DB, userID uint, purpose string, now time.Time) (string, error) {
	var email string
	if err := tx.Model(&store.User{}).Where("id = ?", userID).Select("email").Scan(&email).Error; err != nil {
		return "", err
	}
	if email == "" {
		return "", gorm.ErrRecordNotFound
	}
	token := randomToken()
	record := store.EmailToken{
		UserID:    userID,
		Purpose:   purpose,
		Email:     email,
		TokenHash: emailTokenDigest(token),
		ExpiresAt: now.Add(emailTokenTTL(purpose)),
		CreatedAt: now,
	}
	if err := tx.Where("user_id = ? AND purpose = ?", userID, purpose).Delete(&store.EmailToken{}).Error; err != nil {
		return "", err
	}
	if err := tx.Create(&record).Error; err != nil {
		return "", err
	}
	return token, nil
}

func emailTokenTTL(purpose string) time.Duration {
	if purpose == emailTokenPasswordReset {
		return passwordResetTokenTTL
	}
	return verificationTokenTTL
}

func emailRequestAllowed(db *gorm.DB, userID uint, purpose string, now time.Time) bool {
	var latest store.EmailToken
	err := db.Where("user_id = ? AND purpose = ?", userID, purpose).Order("created_at DESC").First(&latest).Error
	return errors.Is(err, gorm.ErrRecordNotFound) || (err == nil && now.Sub(latest.CreatedAt) >= emailSendCooldown)
}

func issueEmailTokenAfterCooldown(db *gorm.DB, userID uint, purpose string, now time.Time) (string, bool, error) {
	var token string
	err := db.Transaction(func(tx *gorm.DB) error {
		if !emailRequestAllowed(tx, userID, purpose, now) {
			return nil
		}
		var err error
		token, err = issueEmailToken(tx, userID, purpose, now)
		return err
	})
	return token, token != "" && err == nil, err
}

func consumeEmailToken(db *gorm.DB, token, purpose string, now time.Time, apply func(*gorm.DB, store.EmailToken) error) error {
	if len(token) != 64 {
		return errInvalidEmailToken
	}
	if _, err := hex.DecodeString(token); err != nil {
		return errInvalidEmailToken
	}
	return db.Transaction(func(tx *gorm.DB) error {
		var record store.EmailToken
		if err := tx.Where("token_hash = ? AND purpose = ? AND used_at IS NULL AND expires_at > ?", emailTokenDigest(token), purpose, now).
			First(&record).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return errInvalidEmailToken
			}
			return err
		}
		result := tx.Model(&record).Where("used_at IS NULL AND expires_at > ?", now).Update("used_at", now)
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected != 1 {
			return errInvalidEmailToken
		}
		return apply(tx, record)
	})
}

func (s *Server) sendVerificationMail(r *http.Request, user store.User, token string) {
	base := s.siteBaseURL(r)
	link := strings.TrimRight(base, "/") + "/verify-email?token=" + url.QueryEscape(token)
	name := store.GetSetting(s.DB(), "site.name", s.cfg.SiteName)
	body := fmt.Sprintf(`<div style="font-family:sans-serif;line-height:1.7"><p>%s，你好：</p><p>请验证邮箱以启用账号。</p><p><a href="%s">验证邮箱</a></p><p>链接 24 小时内有效。若非本人操作，请忽略此邮件。</p></div>`,
		html.EscapeString(user.Nickname), html.EscapeString(link))
	s.sendMailAsync(r, user.ID, "verify", []string{user.Email}, "验证你在 "+name+" 的邮箱", body, map[string]string{
		"siteName": name,
		"nickname": user.Nickname,
		"code":     token,
		"url":      link,
	})
}

func (s *Server) sendPasswordResetMail(r *http.Request, user store.User, token string) {
	base := s.siteBaseURL(r)
	link := strings.TrimRight(base, "/") + "/reset-password?token=" + url.QueryEscape(token)
	name := store.GetSetting(s.DB(), "site.name", s.cfg.SiteName)
	body := fmt.Sprintf(`<div style="font-family:sans-serif;line-height:1.7"><p>%s，你好：</p><p>请使用以下链接设置新密码。</p><p><a href="%s">重置密码</a></p><p>链接 1 小时内有效。若非本人操作，请忽略此邮件。</p></div>`,
		html.EscapeString(user.Nickname), html.EscapeString(link))
	s.sendMailAsync(r, user.ID, "password-reset", []string{user.Email}, "重置你在 "+name+" 的密码", body, map[string]string{
		"siteName": name,
		"nickname": user.Nickname,
		"url":      link,
	})
}

func (s *Server) requestEmailVerification(w http.ResponseWriter, r *http.Request) {
	var req emailAddressReq
	if decode(r, &req) != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	req.Email = strings.ToLower(trim(req.Email))
	if emailRe.MatchString(req.Email) && readEmailAuthSettings(s.DB()).RegistrationVerification {
		var user store.User
		if s.DB().Where("LOWER(email) = ? AND status = ? AND email_verified = ?", req.Email, "active", false).First(&user).Error == nil {
			now := time.Now()
			if token, issued, err := issueEmailTokenAfterCooldown(s.DB(), user.ID, emailTokenVerification, now); err == nil && issued {
				s.sendVerificationMail(r, user, token)
			}
		}
	}
	ok(w, map[string]any{"sent": true, "message": "如果该邮箱对应待验证账号，验证邮件将很快发送。"})
}

func (s *Server) confirmEmailVerification(w http.ResponseWriter, r *http.Request) {
	var req emailTokenReq
	if decode(r, &req) != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	err := consumeEmailToken(s.DB(), strings.TrimSpace(req.Token), emailTokenVerification, time.Now(), func(tx *gorm.DB, token store.EmailToken) error {
		result := tx.Model(&store.User{}).Where("id = ? AND email = ?", token.UserID, token.Email).Update("email_verified", true)
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected != 1 {
			return errInvalidEmailToken
		}
		return nil
	})
	if errors.Is(err, errInvalidEmailToken) {
		fail(w, http.StatusBadRequest, "验证链接无效或已过期")
		return
	}
	if err != nil {
		fail(w, http.StatusInternalServerError, "邮箱验证失败，请稍后重试")
		return
	}
	ok(w, map[string]any{"verified": true})
}

func (s *Server) requestPasswordReset(w http.ResponseWriter, r *http.Request) {
	var req emailAddressReq
	if decode(r, &req) != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	req.Email = strings.ToLower(trim(req.Email))
	if emailRe.MatchString(req.Email) && readEmailAuthSettings(s.DB()).PasswordReset {
		var user store.User
		if s.DB().Where("LOWER(email) = ? AND status = ?", req.Email, "active").First(&user).Error == nil {
			now := time.Now()
			if token, issued, err := issueEmailTokenAfterCooldown(s.DB(), user.ID, emailTokenPasswordReset, now); err == nil && issued {
				s.sendPasswordResetMail(r, user, token)
			}
		}
	}
	ok(w, map[string]any{"sent": true, "message": "如果该邮箱对应可用账号，密码重置邮件将很快发送。"})
}

func (s *Server) confirmPasswordReset(w http.ResponseWriter, r *http.Request) {
	var req passwordResetReq
	if decode(r, &req) != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if len(req.Password) < 8 {
		fail(w, http.StatusBadRequest, "新密码至少 8 位")
		return
	}
	if len(req.Password) > 72 {
		fail(w, http.StatusBadRequest, "新密码不能超过 72 字节")
		return
	}
	if !readEmailAuthSettings(s.DB()).PasswordReset {
		fail(w, http.StatusGone, "密码找回功能当前已关闭")
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		fail(w, http.StatusInternalServerError, "密码重置失败")
		return
	}
	err = consumeEmailToken(s.DB(), strings.TrimSpace(req.Token), emailTokenPasswordReset, time.Now(), func(tx *gorm.DB, token store.EmailToken) error {
		result := tx.Model(&store.User{}).Where("id = ? AND email = ?", token.UserID, token.Email).Updates(map[string]any{
			"password_hash": string(hash),
			"auth_version":  gorm.Expr("auth_version + 1"),
		})
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected != 1 {
			return errInvalidEmailToken
		}
		return tx.Delete(&store.Session{}, "user_id = ?", token.UserID).Error
	})
	if errors.Is(err, errInvalidEmailToken) {
		fail(w, http.StatusBadRequest, "重置链接无效或已过期")
		return
	}
	if err != nil {
		fail(w, http.StatusInternalServerError, "密码重置失败，请稍后重试")
		return
	}
	ok(w, map[string]any{"reset": true})
}
