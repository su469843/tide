package captcha

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"strings"
	"time"
)

// 验证通过后签发的凭证错误。
var (
	ErrTokenFormat  = errors.New("token_format")
	ErrTokenSig     = errors.New("token_signature")
	ErrTokenExpired = errors.New("token_expired")
)

// TokenPayload 是凭证载荷：归属的应用、场景与过期时间。
// 载荷本身可被读取（不含密钥），防篡改由 HMAC 保证。
type TokenPayload struct {
	AppKey   string `json:"k"`
	SceneKey string `json:"s"`
	IssuedAt int64  `json:"i"`
	Expires  int64  `json:"e"`
	Nonce    string `json:"n"`
}

// SignToken 用应用密钥签发一次性验证凭证。ttl <= 0 时默认 5 分钟。
func SignToken(secret string, p TokenPayload, ttl time.Duration) (string, error) {
	if secret == "" {
		return "", ErrTokenSig
	}
	if ttl <= 0 {
		ttl = 5 * time.Minute
	}
	now := time.Now()
	if p.Nonce == "" {
		b := make([]byte, 8)
		if _, err := rand.Read(b); err != nil {
			return "", err
		}
		p.Nonce = hex.EncodeToString(b)
	}
	p.IssuedAt = now.Unix()
	p.Expires = now.Add(ttl).Unix()

	body, err := json.Marshal(p)
	if err != nil {
		return "", err
	}
	enc := base64.RawURLEncoding.EncodeToString(body)
	return enc + "." + signBody(secret, enc), nil
}

// ParseToken 校验签名与过期时间，返回载荷。
func ParseToken(secret, token string, now time.Time) (TokenPayload, error) {
	var p TokenPayload
	if secret == "" || token == "" {
		return p, ErrTokenFormat
	}
	enc, sig, ok := strings.Cut(token, ".")
	if !ok || enc == "" || sig == "" {
		return p, ErrTokenFormat
	}
	want := signBody(secret, enc)
	if !hmac.Equal([]byte(sig), []byte(want)) {
		return p, ErrTokenSig
	}
	body, err := base64.RawURLEncoding.DecodeString(enc)
	if err != nil {
		return p, ErrTokenFormat
	}
	if err := json.Unmarshal(body, &p); err != nil {
		return p, ErrTokenFormat
	}
	if p.Expires > 0 && now.Unix() > p.Expires {
		return p, ErrTokenExpired
	}
	return p, nil
}

// signBody 计算 HMAC-SHA256 签名并做 base64url 编码。
func signBody(secret, enc string) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(enc))
	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}
