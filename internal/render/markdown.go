package render

import (
	"bytes"
	"fmt"
	"html"
	"net/url"
	"regexp"
	"strings"
	"sync"

	"github.com/microcosm-cc/bluemonday"
	"github.com/yuin/goldmark"
	"github.com/yuin/goldmark/extension"
	"github.com/yuin/goldmark/parser"
	gmhtml "github.com/yuin/goldmark/renderer/html"
)

type Renderer struct {
	md *goldmark.Markdown
	pm *bluemonday.Policy
}

type Options struct {
	LoggedIn     bool
	CanViewReply bool
	Owner        bool
	Admin        bool
	TopTOC       bool
}

var (
	once     sync.Once
	instance *Renderer

	gateLoginRe = regexp.MustCompile(`(?is)\[login\](.*?)\[/login\]`)
	gateReplyRe = regexp.MustCompile(`(?is)\[reply\](.*?)\[/reply\]`)
	mediaRe     = regexp.MustCompile(`(?i)\[(audio|video|embed|music)\]\(([^)\s]+)\)`)
	musicRe     = regexp.MustCompile(`(?i)^(qq|netease|kuwo|kugou|migu|qishui):([A-Za-z0-9_-]{1,80})$`)
	mediaToken  = regexp.MustCompile(`TIDEMEDIA_BLOCK_(\d+)_TIDE`)
	gateToken   = regexp.MustCompile(`TIDEGATE_BLOCK_(\d+)_TIDE`)
	tocRe       = regexp.MustCompile(`(?i)\[toc\]`)
	tocToken    = "TIDETOC_BLOCK_TIDE"
	headingRe   = regexp.MustCompile(`(?is)<h([23])\s+id="([^"]+)"[^>]*>(.*?)</h[23]>`)
	imageTagRe  = regexp.MustCompile(`(?i)<img\b`)
	uploadImgRe = regexp.MustCompile(`(?i)<img\b[^>]*?\ssrc="(/uploads/[^"?]+)"`)
	tagRe       = regexp.MustCompile(`(?s)<[^>]*>`)
	langClassRe = regexp.MustCompile(`^language-[a-zA-Z0-9_+.#-]{1,32}$`)
)

func New() *Renderer {
	once.Do(func() {
		md := goldmark.New(
			goldmark.WithExtensions(extension.GFM),
			goldmark.WithParserOptions(parser.WithAutoHeadingID()),
			goldmark.WithRendererOptions(gmhtml.WithHardWraps()),
		)
		instance = &Renderer{md: &md, pm: bluemonday.UGCPolicy()}
		instance.pm.AllowAttrs("class").Matching(langClassRe).OnElements("code")
		instance.pm.AllowElements("input")
		instance.pm.AllowAttrs("type").Matching(regexp.MustCompile(`^checkbox$`)).OnElements("input")
		instance.pm.AllowAttrs("checked", "disabled").OnElements("input")
	})
	return instance
}

func (r *Renderer) HTML(src string) string {
	return r.Render(src, Options{})
}

func (r *Renderer) Render(src string, opts Options) string {
	gates := make([]string, 0, 2)
	cleaned := replaceGates(src, opts, &gates)
	cleaned = tocRe.ReplaceAllString(cleaned, tocToken)
	media := make([]string, 0, 4)
	cleaned = mediaRe.ReplaceAllStringFunc(cleaned, func(m string) string {
		sub := mediaRe.FindStringSubmatch(m)
		if len(sub) != 3 {
			return m
		}
		block := mediaHTML(sub[1], sub[2])
		if block == "" {
			return ""
		}
		idx := len(media)
		media = append(media, block)
		return fmt.Sprintf("TIDEMEDIA_BLOCK_%d_TIDE", idx)
	})
	var buf bytes.Buffer
	if err := (*r.md).Convert([]byte(cleaned), &buf); err != nil {
		return ""
	}
	out := r.pm.Sanitize(buf.String())
	out = imageTagRe.ReplaceAllString(out, `<img loading="lazy" decoding="async"`)
	// 站内图片按宽度给 srcset，浏览器按视口选 480 或 960 宽的缩略图；
	// 原图本来就更窄时接口会直接回退原图。
	out = uploadImgRe.ReplaceAllStringFunc(out, func(tag string) string {
		if strings.Contains(strings.ToLower(tag), "srcset=") {
			return tag
		}
		sub := uploadImgRe.FindStringSubmatch(tag)
		if len(sub) != 2 {
			return tag
		}
		src := sub[1]
		return tag + ` srcset="` + src + `?w=480 480w, ` + src + `?w=960 960w" sizes="(max-width: 768px) 100vw, 760px"`
	})
	out = mediaToken.ReplaceAllStringFunc(out, func(m string) string {
		sub := mediaToken.FindStringSubmatch(m)
		if len(sub) != 2 {
			return m
		}
		var idx int
		fmt.Sscanf(sub[1], "%d", &idx)
		if idx < 0 || idx >= len(media) {
			return ""
		}
		return media[idx]
	})
	toc := buildTOC(out)
	if opts.TopTOC && toc != "" {
		out = strings.ReplaceAll(out, "<p>"+tocToken+"</p>", "")
		out = strings.ReplaceAll(out, tocToken, "")
		out = toc + out
	} else {
		out = strings.ReplaceAll(out, tocToken, toc)
	}
	out = gateToken.ReplaceAllStringFunc(out, func(m string) string {
		sub := gateToken.FindStringSubmatch(m)
		if len(sub) != 2 {
			return m
		}
		var idx int
		fmt.Sscanf(sub[1], "%d", &idx)
		if idx < 0 || idx >= len(gates) {
			return ""
		}
		return gates[idx]
	})
	return out
}

func buildTOC(htmlBody string) string {
	matches := headingRe.FindAllStringSubmatch(htmlBody, -1)
	if len(matches) == 0 {
		return ""
	}
	var b strings.Builder
	b.WriteString(`<details class="tide-toc"><summary>目录</summary><ul>`)
	for _, m := range matches {
		text := html.UnescapeString(tagRe.ReplaceAllString(m[3], ""))
		text = strings.TrimSpace(text)
		if text == "" {
			continue
		}
		level := m[1]
		b.WriteString(`<li class="tide-toc-` + level + `"><a href="#` + html.EscapeString(m[2]) + `">` + html.EscapeString(text) + `</a></li>`)
	}
	b.WriteString(`</ul></details>`)
	return b.String()
}

func replaceGates(src string, o Options, gates *[]string) string {
	src = gateLoginRe.ReplaceAllStringFunc(src, func(m string) string {
		sub := gateLoginRe.FindStringSubmatch(m)
		if o.LoggedIn || o.Admin {
			if len(sub) == 2 {
				return sub[1]
			}
			return ""
		}
		return gatePlaceholder("登录后可见", gates)
	})
	src = gateReplyRe.ReplaceAllStringFunc(src, func(m string) string {
		sub := gateReplyRe.FindStringSubmatch(m)
		if o.CanViewReply || o.Owner || o.Admin {
			if len(sub) == 2 {
				return sub[1]
			}
			return ""
		}
		return gatePlaceholder("回复后可见", gates)
	})
	return src
}

func gatePlaceholder(label string, gates *[]string) string {
	idx := len(*gates)
	*gates = append(*gates, `<span class="tide-gate"><span class="tide-gate-icon">◈</span><span>`+html.EscapeString(label)+`</span></span>`)
	return fmt.Sprintf("TIDEGATE_BLOCK_%d_TIDE", idx)
}

func StripHidden(src string, o Options) string {
	src = gateLoginRe.ReplaceAllStringFunc(src, func(m string) string {
		if o.LoggedIn || o.Admin {
			if sub := gateLoginRe.FindStringSubmatch(m); len(sub) == 2 {
				return sub[1]
			}
		}
		return ""
	})
	src = gateReplyRe.ReplaceAllStringFunc(src, func(m string) string {
		if o.CanViewReply || o.Owner || o.Admin {
			if sub := gateReplyRe.FindStringSubmatch(m); len(sub) == 2 {
				return sub[1]
			}
		}
		return ""
	})
	return src
}

func PlainText(src string) string {
	src = StripHidden(src, Options{})
	// 剔除 [toc] 目录短代码，避免摘要出现 toc 字样
	src = tocRe.ReplaceAllString(src, " ")
	src = mediaRe.ReplaceAllString(src, " ")
	src = regexp.MustCompile(`!\[[^\]]*\]\([^)]*\)`).ReplaceAllString(src, "")
	src = regexp.MustCompile(`\[([^\]]*)\]\([^)]*\)`).ReplaceAllString(src, "$1")
	src = strings.ReplaceAll(src, "\r", "")
	src = strings.ReplaceAll(src, "\n", " ")
	src = strings.ReplaceAll(src, "#", "")
	return strings.Join(strings.Fields(src), " ")
}

func mediaHTML(kind, raw string) string {
	raw = html.UnescapeString(strings.TrimSpace(raw))
	if strings.EqualFold(kind, "music") {
		return musicHTML(raw)
	}
	if !safeMediaURL(raw) {
		return ""
	}
	src := html.EscapeString(raw)
	switch strings.ToLower(kind) {
	case "audio":
		if isAudioEmbed(raw) {
			return ""
		}
		return `<div class="tide-media tide-media-music" data-src="` + src + `"></div>`
	case "video":
		if embed := embedURL(raw); embed != "" {
			return embedHTML(embed)
		}
		if mediaFileKind(raw) == "audio" {
			return ""
		}
		return `<span class="tide-media tide-media-video"><video controls preload="metadata" playsinline src="` + src + `"></video></span>`
	case "embed":
		if embed := embedURL(raw); embed != "" {
			return embedHTML(embed)
		}
		switch mediaFileKind(raw) {
		case "video":
			return `<span class="tide-media tide-media-video"><video controls preload="metadata" playsinline src="` + src + `"></video></span>`
		case "audio":
			return `<span class="tide-media tide-media-audio"><audio controls preload="metadata" src="` + src + `"></audio></span>`
		}
		return ""
	}
	return ""
}

func embedHTML(src string) string {
	return `<span class="tide-media tide-media-embed"><iframe src="` + html.EscapeString(src) + `" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"></iframe></span>`
}

func musicHTML(raw string) string {
	sub := musicRe.FindStringSubmatch(raw)
	if len(sub) != 3 {
		return ""
	}
	platform := strings.ToLower(sub[1])
	id := html.EscapeString(sub[2])
	return `<div class="tide-media tide-media-music" data-platform="` + platform + `" data-id="` + id + `"></div>`
}

func safeMediaURL(raw string) bool {
	if strings.HasPrefix(raw, "/") && !strings.HasPrefix(raw, "//") {
		return true
	}
	u, err := url.Parse(raw)
	if err != nil {
		return false
	}
	if u.Scheme != "http" && u.Scheme != "https" {
		return false
	}
	return u.Host != ""
}

func mediaFileKind(raw string) string {
	u, err := url.Parse(raw)
	if err != nil {
		return ""
	}
	switch strings.ToLower(pathExt(u.Path)) {
	case ".mp4", ".webm", ".ogv", ".mov", ".m4v":
		return "video"
	case ".mp3", ".m4a", ".wav", ".ogg", ".flac", ".aac":
		return "audio"
	}
	return ""
}

func pathExt(p string) string {
	if i := strings.LastIndex(p, "."); i >= 0 {
		return p[i:]
	}
	return ""
}

func isAudioEmbed(raw string) bool {
	lower := strings.ToLower(raw)
	return strings.Contains(lower, "youtube.com") || strings.Contains(lower, "youtu.be") || strings.Contains(lower, "bilibili.com") || strings.Contains(lower, "vimeo.com")
}

func embedURL(raw string) string {
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" {
		return ""
	}
	host := strings.ToLower(strings.TrimPrefix(u.Hostname(), "www."))
	path := strings.Trim(u.Path, "/")
	switch host {
	case "youtube.com", "m.youtube.com":
		if id := u.Query().Get("v"); id != "" && path == "watch" {
			return "https://www.youtube.com/embed/" + url.PathEscape(id)
		}
		if strings.HasPrefix(path, "embed/") {
			return "https://www.youtube.com/embed/" + url.PathEscape(strings.TrimPrefix(path, "embed/"))
		}
	case "youtu.be":
		if path != "" {
			return "https://www.youtube.com/embed/" + url.PathEscape(path)
		}
	case "bilibili.com", "m.bilibili.com":
		if strings.HasPrefix(path, "video/") {
			id := strings.TrimPrefix(path, "video/")
			return "https://player.bilibili.com/player.html?bvid=" + url.QueryEscape(id)
		}
	case "player.bilibili.com":
		return raw
	case "vimeo.com":
		if path != "" {
			return "https://player.vimeo.com/video/" + url.PathEscape(path)
		}
	case "player.vimeo.com":
		return raw
	case "music.163.com":
		if id := u.Query().Get("id"); id != "" {
			return "https://music.163.com/outchain/player?type=2&id=" + url.QueryEscape(id)
		}
	}
	return ""
}
