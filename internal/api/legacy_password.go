package api

import (
	"crypto/md5"
	"crypto/subtle"
	"encoding/hex"
	"strings"
)

// legacyMD5Prefix marks imported XiunoX password hashes. The stored value is
// "$md5x$<md5(md5(plain)+salt) hex>$<salt>" so bcrypt hashes (which start with
// "$2") never collide with this format. Verification succeeds only for the
// exact md5(md5(plaintext)+salt) scheme used by the old forum; a successful
// login is transparently upgraded to bcrypt by the caller.
const legacyMD5Prefix = "$md5x$"

// hashLegacyMD5 builds the stored representation for an imported legacy hash.
func hashLegacyMD5(md5Hex, salt string) string {
	return legacyMD5Prefix + md5Hex + "$" + salt
}

// verifyLegacyMD5 reports whether password matches a stored legacy MD5 hash.
func verifyLegacyMD5(stored, password string) bool {
	if !strings.HasPrefix(stored, legacyMD5Prefix) {
		return false
	}
	rest := strings.TrimPrefix(stored, legacyMD5Prefix)
	parts := strings.SplitN(rest, "$", 2)
	if len(parts) != 2 || len(parts[0]) != 32 {
		return false
	}
	wantHex, salt := parts[0], parts[1]
	sum := md5.Sum([]byte(password))
	inner := hex.EncodeToString(sum[:])
	outer := md5.Sum([]byte(inner + salt))
	got := hex.EncodeToString(outer[:])
	return subtle.ConstantTimeCompare([]byte(got), []byte(wantHex)) == 1
}
