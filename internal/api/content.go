package api

import (
	"strings"

	"gorm.io/gorm"

	"github.com/hk0/tide/internal/store"
)

func normalizeVisibility(v string) string {
	switch strings.ToLower(strings.TrimSpace(v)) {
	case "login":
		return "login"
	case "reply":
		return "reply"
	default:
		return "public"
	}
}

func readContentVisibility(db *gorm.DB) string {
	if db == nil {
		return "public"
	}
	return normalizeVisibility(store.GetSetting(db, "content.visibility", "public"))
}

func (s *Server) contentVisibility() string {
	return readContentVisibility(s.DB())
}

func normalizeCategoryIcon(raw string) (string, bool) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return "", true
	}
	if strings.HasPrefix(raw, "/") || strings.HasPrefix(raw, "http://") || strings.HasPrefix(raw, "https://") {
		if validAvatarURL(raw) {
			return raw, true
		}
		return "", false
	}
	if len([]rune(raw)) > 8 {
		return "", false
	}
	return raw, true
}
