package api

import (
	"context"
	"strings"
	"testing"
	"unicode/utf8"
)

func TestNormalizeSearchQuery(t *testing.T) {
	cases := map[string]string{
		"  golang   search  ":    "golang search",
		"":                       "",
		strings.Repeat("长", 150): strings.Repeat("长", 100),
	}
	for in, want := range cases {
		if got := normalizeSearchQuery(in); got != want {
			t.Fatalf("normalizeSearchQuery(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestShortQueryThreshold(t *testing.T) {
	if utf8.RuneCountInString(normalizeSearchQuery(" 鱼 ")) >= minSearchRunes {
		t.Fatalf("single rune query should be below threshold")
	}
}

func TestSearchCacheRoundTrip(t *testing.T) {
	srv, _, _ := newTestServer(t)
	key := searchCacheKey("缓存")
	var got []uint
	if srv.cacheGetJSON(context.Background(), key, &got) {
		t.Fatalf("unexpected cache hit")
	}
	srv.cacheSetJSON(context.Background(), key, []uint{1, 2}, searchIDsCacheTTL)
	if !srv.cacheGetJSON(context.Background(), key, &got) || len(got) != 2 {
		t.Fatalf("cache miss after set: %v", got)
	}
}
