package api

import (
	"context"
	"html"
	"net/url"
	"regexp"
	"strings"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/render"
	"github.com/hk0/tide/internal/store"
)

var (
	anchorTagRe = regexp.MustCompile(`(?is)<a\b[^>]*>`)
	hrefAttrRe  = regexp.MustCompile(`(?i)\shref="([^"]*)"`)
	targetRe    = regexp.MustCompile(`(?i)\starget="[^"]*"`)
	relRe       = regexp.MustCompile(`(?i)\srel="[^"]*"`)
)

func (s *Server) externalLinksEnabled() bool {
	db := s.DB()
	if db == nil {
		return true
	}
	return store.GetSetting(db, "theme.external_link", "true") == "true"
}

func (s *Server) siteHost(rHost string) string {
	db := s.DB()
	if db != nil {
		if domain := normalizeDomain(store.GetSetting(db, "site.domain", "")); domain != "" {
			if u, err := url.Parse(domain); err == nil {
				return strings.ToLower(u.Hostname())
			}
		}
	}
	host := strings.ToLower(rHost)
	if i := strings.Index(host, ":"); i > 0 {
		host = host[:i]
	}
	return host
}

func (s *Server) externalizeLinks(src, host string) string {
	for i := 0; i < 2; i++ {
		src = hrefAttrRe.ReplaceAllStringFunc(src, func(attr string) string {
			m := hrefAttrRe.FindStringSubmatch(attr)
			if len(m) != 2 {
				return attr
			}
			raw := html.UnescapeString(m[1])
			u, err := url.Parse(raw)
			if err != nil || (u.Scheme != "http" && u.Scheme != "https") {
				return attr
			}
			if host != "" && strings.EqualFold(u.Hostname(), host) {
				return attr
			}
			return ` href="` + html.EscapeString("/go?u="+url.QueryEscape(raw)) + `"`
		})
	}
	src = anchorTagRe.ReplaceAllStringFunc(src, func(tag string) string {
		m := hrefAttrRe.FindStringSubmatch(tag)
		if len(m) != 2 || !strings.HasPrefix(m[1], "/go?u=") {
			return tag
		}
		tag = targetRe.ReplaceAllString(tag, "")
		tag = relRe.ReplaceAllString(tag, "")
		return strings.TrimSuffix(tag, ">") + ` rel="noopener noreferrer nofollow">`
	})
	return src
}

func (s *Server) renderStoredHTML(raw, host string, opts render.Options) string {
	return s.renderTopicHTML(s.r.Render(s.renderMentionDisplay(raw), opts), host)
}

func (s *Server) renderTopicHTML(bodyHTML, host string) string {
	bodyHTML = s.applyEmoji(bodyHTML)
	bodyHTML = s.applyLinkActions(bodyHTML, host)
	if s.externalLinksEnabled() {
		bodyHTML = s.externalizeLinks(bodyHTML, host)
	}
	return bodyHTML
}

func (s *Server) applyLinkActions(bodyHTML, host string) string {
	results, err := s.plugins.Emit(context.Background(), s.pluginRuntime("", nil), plugin.HookContentLinkActions, plugin.ContentLinkActionsPayload{HTML: bodyHTML, Host: host})
	if err != nil {
		return bodyHTML
	}
	for _, result := range results {
		decision, ok := result.Value.(plugin.ContentLinkActionsDecision)
		if !ok || decision.HTML == "" {
			continue
		}
		bodyHTML = decision.HTML
	}
	return bodyHTML
}
