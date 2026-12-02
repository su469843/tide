package api

import (
	"fmt"
	"regexp"
	"strings"

	"github.com/hk0/tide/internal/store"
	"gorm.io/gorm"
)

const (
	permalinkDefault  = "default"
	permalinkArchives = "archives"
	permalinkThread   = "thread"
	permalinkTopic    = "topic"
)

var permalinkPatterns = map[string]string{
	permalinkDefault:  "/t/{id}",
	permalinkArchives: "/archives/{id}.html",
	permalinkThread:   "/thread-{id}.html",
	permalinkTopic:    "/topic/{id}",
}

func normalizePermalink(v string) string {
	switch strings.ToLower(strings.TrimSpace(v)) {
	case permalinkArchives:
		return permalinkArchives
	case permalinkThread:
		return permalinkThread
	case permalinkTopic:
		return permalinkTopic
	default:
		return permalinkDefault
	}
}

func readPermalink(db *gorm.DB) string {
	if db == nil {
		return permalinkDefault
	}
	return normalizePermalink(store.GetSetting(db, "site.permalink", permalinkDefault))
}

func topicPath(mode string, id uint) string {
	switch normalizePermalink(mode) {
	case permalinkArchives:
		return fmt.Sprintf("/archives/%d.html", id)
	case permalinkThread:
		return fmt.Sprintf("/thread-%d.html", id)
	case permalinkTopic:
		return fmt.Sprintf("/topic/%d", id)
	default:
		return fmt.Sprintf("/t/%d", id)
	}
}

func topicURL(base, mode string, id uint) string {
	return strings.TrimRight(base, "/") + topicPath(mode, id)
}

var topicIDPatterns = []*regexp.Regexp{
	regexp.MustCompile(`(?i)^/t/(\d+)/?$`),
	regexp.MustCompile(`(?i)^/archives/(\d+)\.html/?$`),
	regexp.MustCompile(`(?i)^/thread-(\d+)\.html/?$`),
	regexp.MustCompile(`(?i)^/topic/(\d+)/?$`),
}

func isTopicPath(p string) bool {
	_, ok := parseTopicPath(p)
	return ok
}

func parseTopicPath(p string) (uint64, bool) {
	p = strings.TrimSpace(p)
	for _, re := range topicIDPatterns {
		if m := re.FindStringSubmatch(p); len(m) == 2 {
			var id uint64
			_, err := fmt.Sscanf(m[1], "%d", &id)
			if err == nil && id > 0 {
				return id, true
			}
		}
	}
	return 0, false
}
