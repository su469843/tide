package jsengine

import (
	"encoding/json"
	"net/url"
	"strings"

	"github.com/hk0/tide/internal/render"
)

// pageBlockPath 是插件页面容器的固定路由；只对这条路由做图片地址过滤。
const pageBlockPath = "/page"

// sanitizePageImageBlocks 去掉页面块里不合法的图片地址：只允许站内
// /uploads/、插件自身 /api/plugins/<id>/ 前缀，或 https 公网地址。
func sanitizePageImageBlocks(path, body string) string {
	if !strings.HasSuffix(strings.TrimSuffix(path, "/"), pageBlockPath) || body == "" {
		return body
	}
	var payload map[string]any
	if err := json.Unmarshal([]byte(body), &payload); err != nil {
		return body
	}
	data, ok := payload["data"].(map[string]any)
	if !ok {
		return body
	}
	blocks, ok := data["blocks"].([]any)
	if !ok {
		return body
	}
	changed := false
	for _, raw := range blocks {
		block, ok := raw.(map[string]any)
		if !ok {
			continue
		}
		// markdown 块由宿主统一渲染并做 HTML 过滤，插件不直接下发展示 HTML。
		if block["type"] == "markdown" {
			text, _ := block["text"].(string)
			if len(text) > 50000 {
				text = text[:50000]
			}
			block["html"] = render.New().Render(text, render.Options{LoggedIn: true, CanViewReply: true})
			changed = true
			continue
		}
		if block["type"] != "image" {
			continue
		}
		src, _ := block["src"].(string)
		if !safeImageSrc(src) {
			delete(block, "src")
			changed = true
			continue
		}
		if href, ok := block["href"].(string); ok && href != "" && !safeLinkHref(href) {
			delete(block, "href")
			changed = true
		}
	}
	if !changed {
		return body
	}
	encoded, err := json.Marshal(payload)
	if err != nil {
		return body
	}
	return string(encoded)
}

func safeImageSrc(src string) bool {
	src = strings.TrimSpace(src)
	if src == "" {
		return false
	}
	if strings.HasPrefix(src, "/uploads/") {
		return true
	}
	if strings.HasPrefix(src, "/api/plugins/") {
		return true
	}
	parsed, err := url.Parse(src)
	if err != nil || parsed.Scheme != "https" || parsed.Host == "" {
		return false
	}
	host := strings.ToLower(parsed.Hostname())
	if host == "localhost" || strings.HasSuffix(host, ".local") {
		return false
	}
	if strings.HasPrefix(host, "10.") || strings.HasPrefix(host, "127.") || strings.HasPrefix(host, "192.168.") || strings.HasPrefix(host, "169.254.") {
		return false
	}
	if strings.HasPrefix(host, "172.") {
		// 172.16.0.0/12
		parts := strings.Split(host, ".")
		if len(parts) > 1 {
			if second, ok := parseOctet(parts[1]); ok && second >= 16 && second <= 31 {
				return false
			}
		}
	}
	return true
}

func safeLinkHref(href string) bool {
	href = strings.TrimSpace(href)
	if href == "" {
		return false
	}
	if strings.HasPrefix(href, "/") && !strings.HasPrefix(href, "//") {
		return true
	}
	parsed, err := url.Parse(href)
	return err == nil && parsed.Scheme == "https" && parsed.Host != ""
}

func parseOctet(raw string) (int, bool) {
	value := 0
	if raw == "" {
		return 0, false
	}
	for _, ch := range raw {
		if ch < '0' || ch > '9' {
			return 0, false
		}
		value = value*10 + int(ch-'0')
	}
	return value, true
}
