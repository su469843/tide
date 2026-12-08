package linkactions

import (
	"bytes"
	"net"
	"net/url"
	"strings"

	"golang.org/x/net/html"
	"golang.org/x/net/html/atom"
	"golang.org/x/net/idna"
	"golang.org/x/net/publicsuffix"
)

// Domain returns the registrable domain for an external link, excluding the
// current host, IP literals and malformed URLs.
func Domain(rawHref, siteHost string) (string, bool) {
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

// Decorate inserts a WHOIS button after every external anchor. The button HTML
// is supplied by the caller so the runtime plugin owns presentation.
func Decorate(bodyHTML, siteHost, buttonClass, titlePrefix, iconSVG string) string {
	if strings.TrimSpace(bodyHTML) == "" {
		return bodyHTML
	}
	doc, err := html.Parse(strings.NewReader(`<div id="tide-link-actions">` + bodyHTML + `</div>`))
	if err != nil {
		return bodyHTML
	}
	root := findByID(doc, "tide-link-actions")
	if root == nil {
		return bodyHTML
	}
	var anchors []*html.Node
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
		domain, ok := Domain(attrValue(anchor, "href"), siteHost)
		if !ok {
			continue
		}
		label := titlePrefix + domain
		buttonHTML := `<button type="button" class="` + buttonClass + `" data-domain="` + domain + `" title="` + label + `" aria-label="` + label + `">` + iconSVG + `</button>`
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
		return bodyHTML
	}
	var out bytes.Buffer
	for child := root.FirstChild; child != nil; child = child.NextSibling {
		if err := html.Render(&out, child); err != nil {
			return bodyHTML
		}
	}
	return out.String()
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
