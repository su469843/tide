package api

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha1"
	"crypto/subtle"
	"encoding/base32"
	"encoding/binary"
	"fmt"
	"strings"
	"time"
)

const (
	totpPeriod = 30 * time.Second
	totpDigits = 6
	// totpSkew 允许前后各一个时间窗，容忍客户端时钟漂移。
	totpSkew = 1
)

var base32NoPad = base32.StdEncoding.WithPadding(base32.NoPadding)

// GenerateSecret 生成 160 位（20 字节）的 base32 密钥，符合 RFC 4226 建议长度。
func GenerateSecret() (string, error) {
	buf := make([]byte, 20)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return base32NoPad.EncodeToString(buf), nil
}

func totpCounter(t time.Time) uint64 {
	return uint64(t.Unix() / int64(totpPeriod/time.Second))
}

// totpCode 按 RFC 6238 计算指定时间片的验证码，digits 为输出位数。
func totpCode(secret string, t time.Time, digits int) (string, error) {
	key, err := base32NoPad.DecodeString(strings.ToUpper(strings.TrimSpace(secret)))
	if err != nil {
		return "", fmt.Errorf("invalid secret: %w", err)
	}
	var msg [8]byte
	binary.BigEndian.PutUint64(msg[:], totpCounter(t))
	mac := hmac.New(sha1.New, key)
	mac.Write(msg[:])
	sum := mac.Sum(nil)
	offset := sum[len(sum)-1] & 0x0f
	value := binary.BigEndian.Uint32(sum[offset:offset+4]) & 0x7fffffff
	mod := uint32(1)
	for i := 0; i < digits; i++ {
		mod *= 10
	}
	return fmt.Sprintf("%0*d", digits, value%mod), nil
}

// TOTPCode 返回当前时间片的 6 位验证码。
func TOTPCode(secret string, t time.Time) (string, error) {
	return totpCode(secret, t, totpDigits)
}

// VerifyTOTP 校验验证码，允许前后各一个时间窗，使用常量时间比较。
func VerifyTOTP(secret, code string, t time.Time) bool {
	code = strings.TrimSpace(code)
	if len(code) != totpDigits {
		return false
	}
	for i := 0; i < len(code); i++ {
		if code[i] < '0' || code[i] > '9' {
			return false
		}
	}
	for offset := -totpSkew; offset <= totpSkew; offset++ {
		candidate, err := totpCode(secret, t.Add(time.Duration(offset)*totpPeriod), totpDigits)
		if err != nil {
			return false
		}
		if subtle.ConstantTimeCompare([]byte(candidate), []byte(code)) == 1 {
			return true
		}
	}
	return false
}
