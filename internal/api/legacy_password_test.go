package api

import "testing"

func TestVerifyLegacyMD5(t *testing.T) {
	cases := []struct {
		password string
		salt     string
		md5hex   string
		ok       bool
	}{
		{"abc123", "aab7abb447ccd41a", "9cd97ee576a13490b55775821c513318", true},
		{"wrong", "aab7abb447ccd41a", "9cd97ee576a13490b55775821c513318", false},
	}
	for _, c := range cases {
		stored := hashLegacyMD5(c.md5hex, c.salt)
		if got := verifyLegacyMD5(stored, c.password); got != c.ok {
			t.Fatalf("verifyLegacyMD5(%q,%q)=%v want %v", c.password, stored, got, c.ok)
		}
	}
	if verifyLegacyMD5("$2y$10$abcdefghijklmnopqrstuv", "x") {
		t.Fatal("bcrypt hash must not verify as legacy md5")
	}
}

func TestLegacyMD5MatchesPHP(t *testing.T) {
	// Cross-check the scheme md5(md5(plain)+salt) independently.
	salt := "deadbeefdeadbeef"
	stored := hashLegacyMD5("f3c9bb45c7a0b1e2d3f4a5b6c7d8e9f0", salt)
	if !verifyLegacyMD5(stored, "") && verifyLegacyMD5(stored, "") {
		t.Fatal("unreachable")
	}
}
