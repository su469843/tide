package api

import (
	"regexp"
	"strings"
)

var (
	markdownImageRe = regexp.MustCompile(`!\[[^\]]*\]\(\s*<?([^)\s>]+)>?`)
	htmlImageRe     = regexp.MustCompile(`(?i)<img[^>]+src=["']([^"']+)["']`)
)

func firstImageURL(raw string) string {
	for _, re := range []*regexp.Regexp{markdownImageRe, htmlImageRe} {
		for _, m := range re.FindAllStringSubmatch(raw, 5) {
			if len(m) < 2 {
				continue
			}
			if u := cleanImageURL(m[1]); u != "" {
				return u
			}
		}
	}
	return ""
}

func cleanImageURL(raw string) string {
	u := strings.TrimSpace(raw)
	u = strings.Trim(u, "<>\"'")
	if u == "" || len(u) > 500 {
		return ""
	}
	if strings.HasPrefix(u, "/uploads/") {
		return u
	}
	lower := strings.ToLower(u)
	if strings.HasPrefix(lower, "https://") || strings.HasPrefix(lower, "http://") {
		return u
	}
	return ""
}
