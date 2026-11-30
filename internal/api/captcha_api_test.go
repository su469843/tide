package api

import (
	"testing"
	"time"
)

func TestCaptchaTokenIsOneTimeAndBound(t *testing.T) {
	s := &Server{capTokens: map[string]captchaToken{}}
	token := s.issueCaptchaToken("login", "bind-a")
	if token == "" {
		t.Fatal("empty token")
	}
	if s.consumeCaptchaToken(token, "register", "bind-a") {
		t.Fatal("token accepted for wrong scene")
	}
	token = s.issueCaptchaToken("login", "bind-a")
	if s.consumeCaptchaToken(token, "login", "bind-b") {
		t.Fatal("token accepted for wrong client binding")
	}
	token = s.issueCaptchaToken("login", "bind-a")
	if !s.consumeCaptchaToken(token, "login", "bind-a") {
		t.Fatal("valid token rejected")
	}
	if s.consumeCaptchaToken(token, "login", "bind-a") {
		t.Fatal("token reused")
	}
}

func TestCaptchaTokenExpires(t *testing.T) {
	s := &Server{capTokens: map[string]captchaToken{}}
	token := s.issueCaptchaToken("register", "bind")
	s.capTokens[token] = captchaToken{Scene: "register", Bind: "bind", Expires: time.Now().Add(-time.Second)}
	if s.consumeCaptchaToken(token, "register", "bind") {
		t.Fatal("expired token accepted")
	}
}
