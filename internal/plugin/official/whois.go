//go:build official

package official

import (
	"bytes"
	"context"
	"errors"
	"net"
	"net/url"
	"strings"

	"golang.org/x/net/html"
	"golang.org/x/net/html/atom"
	"golang.org/x/net/idna"
	"golang.org/x/net/publicsuffix"

	"github.com/hk0/tide/internal/plugin"
)

const (
	whoisID      = "domain-whois"
	whoisVersion = "0.2.0"
)

func newWhois() plugin.Plugin {
	return plugin.Plugin{
		Definition: plugin.Definition{
			ID:          whoisID,
			Name:        "域名 WHOIS",
			Version:     whoisVersion,
			Description: "在帖子外链旁增加 WHOIS 图标按钮，点击可在站内弹窗查看域名注册信息。",
			Official:    true,
			Defaults:    plugin.Config{"enabled": false},
		},
		Hooks: map[string]plugin.HookFunc{
			plugin.HookContentLinkActions: addWhoisActions,
		},
		NormalizeConfig: normalizeWhoisConfig,
	}
}

func normalizeWhoisConfig(raw plugin.Config) (plugin.Config, error) {
	enabled := false
	if value, ok := raw["enabled"]; ok {
		parsed, err := imageBool(value)
		if err != nil {
			return nil, errors.New("enabled must be a boolean")
		}
		enabled = parsed
	}
	return plugin.Config{"enabled": enabled}, nil
}

func whoisSettings(raw plugin.Config) bool {
	if value, ok := raw["enabled"]; ok {
		parsed, err := imageBool(value)
		return err == nil && parsed
	}
	return false
}

func addWhoisActions(_ context.Context, runtime *plugin.Context, raw any) (any, error) {
	payload, ok := raw.(plugin.ContentLinkActionsPayload)
	if !ok {
		return nil, errors.New("content.link_actions requires plugin.ContentLinkActionsPayload")
	}
	if !whoisSettings(runtime.Settings) || strings.TrimSpace(payload.HTML) == "" {
		return plugin.ContentLinkActionsDecision{}, nil
	}
	doc, err := html.Parse(strings.NewReader(`<div id="tide-link-actions">` + payload.HTML + `</div>`))
	if err != nil {
		return plugin.ContentLinkActionsDecision{}, nil
	}
	root := findByID(doc, "tide-link-actions")
	if root == nil {
		return plugin.ContentLinkActionsDecision{}, nil
	}
	anchors := make([]*html.Node, 0, 8)
	walk(root, func(node *html.Node) {
		if node.Type == html.ElementNode && node.DataAtom == atom.A {
			anchors = append(anchors, node)
		}
	})
	changed := false
	for _, anchor := range anchors {
		if anchor.Parent == nil {
			continue
		}
		domain, ok := whoisDomain(attrValue(anchor, "href"), payload.Host)
		if !ok {
			continue
		}
		label := "查询 " + domain + " 的 WHOIS"
		buttonHTML := `<button type="button" class="tide-whois-btn" data-domain="` + domain + `" title="` + label + `" aria-label="` + label + `">` +
			`<svg class="tide-whois-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
			`<circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg></button>`
		nodes, err := html.ParseFragment(strings.NewReader(buttonHTML), &html.Node{Type: html.ElementNode, Data: "span", DataAtom: atom.Span})
		if err != nil {
			continue
		}
		for _, node := range nodes {
			anchor.Parent.InsertBefore(node, anchor.NextSibling)
		}
		changed = true
	}
	if !changed {
		return plugin.ContentLinkActionsDecision{}, nil
	}
	var out bytes.Buffer
	for child := root.FirstChild; child != nil; child = child.NextSibling {
		if err := html.Render(&out, child); err != nil {
			return plugin.ContentLinkActionsDecision{}, nil
		}
	}
	return plugin.ContentLinkActionsDecision{HTML: out.String()}, nil
}

func whoisDomain(rawHref, siteHost string) (string, bool) {
	rawHref = strings.TrimSpace(rawHref)
	if rawHref == "" {
		return "", false
	}
	u, err := url.Parse(rawHref)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Hostname() == "" {
		return "", false
	}
	host := strings.ToLower(u.Hostname())
	if siteHost != "" && strings.EqualFold(host, siteHost) {
		return "", false
	}
	if net.ParseIP(host) != nil {
		return "", false
	}
	domain, err := publicsuffix.EffectiveTLDPlusOne(host)
	if err != nil {
		return "", false
	}
	ascii, err := idna.Lookup.ToASCII(domain)
	if err != nil || ascii == "" || len(ascii) > 253 {
		return "", false
	}
	ascii = strings.ToLower(ascii)
	if strings.ContainsAny(ascii, "/\\?#@") {
		return "", false
	}
	return ascii, true
}

func findByID(node *html.Node, id string) *html.Node {
	if node.Type == html.ElementNode && attrValue(node, "id") == id {
		return node
	}
	for child := node.FirstChild; child != nil; child = child.NextSibling {
		if found := findByID(child, id); found != nil {
			return found
		}
	}
	return nil
}

func walk(node *html.Node, visit func(*html.Node)) {
	visit(node)
	for child := node.FirstChild; child != nil; child = child.NextSibling {
		walk(child, visit)
	}
}

func attrValue(node *html.Node, key string) string {
	for _, attr := range node.Attr {
		if strings.EqualFold(attr.Key, key) {
			return attr.Val
		}
	}
	return ""
}
