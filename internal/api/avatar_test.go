package api

import (
	"strings"
	"testing"
)

func TestResolveAvatarModes(t *testing.T) {
	const email = "User@example.com"
	if got := resolveAvatar("custom", email, "", "https://cdn.example.com/avatar.png", "seed"); got != "https://cdn.example.com/avatar.png" {
		t.Fatalf("custom avatar: %s", got)
	}
	if got := resolveAvatar("gravatar", email, "", "", "seed"); !strings.Contains(got, "gravatar.com/avatar/") {
		t.Fatalf("gravatar avatar: %s", got)
	}
	if got := resolveAvatar("qq", email, "123456", "", "seed"); !strings.Contains(got, "nk=123456") {
		t.Fatalf("QQ avatar: %s", got)
	}
	first := resolveAvatar("cartoon", email, "", "", "seed")
	if !strings.HasPrefix(first, "/avatars/tide/") || first != resolveAvatar("cartoon", email, "", "", "seed") {
		t.Fatalf("cartoon avatar should be stable: %s", first)
	}
}

func TestResolveAvatarFallbacks(t *testing.T) {
	for _, test := range []struct{ mode, email, qq, custom string }{
		{mode: "custom", custom: "javascript:alert(1)"},
		{mode: "gravatar"},
		{mode: "qq"},
		{mode: "unknown", email: "user@example.com"},
	} {
		if got := resolveAvatar(test.mode, test.email, test.qq, test.custom, "fallback"); !strings.HasPrefix(got, "/avatars/tide/") {
			t.Fatalf("mode %q did not fall back safely: %s", test.mode, got)
		}
	}
}
