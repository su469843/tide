package api

import (
	"encoding/json"
	"encoding/xml"
	"fmt"
	"html"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/hk0/tide/internal/render"
	"github.com/hk0/tide/internal/store"
)

type seoMeta struct {
	Title        string
	Description  string
	Keywords     string
	Image        string
	Canonical    string
	Robots       string
	Type         string
	JSONLD       string
	Twitter      string
	GoogleVerify string
	BingVerify   string
}

var (
	titleTagRe = regexp.MustCompile(`(?is)<title>.*?</title>`)
	descMetaRe = regexp.MustCompile(`(?is)<meta\s+name="description"[^>]*>`)
)

func (s *Server) siteBaseURL(r *http.Request) string {
	if db := s.DB(); db != nil {
		if domain := normalizeDomain(store.GetSetting(db, "site.domain", "")); domain != "" {
			return domain
		}
	}
	scheme := "http"
	if r.TLS != nil {
		scheme = "https"
	}
	if proto := strings.TrimSpace(r.Header.Get("X-Forwarded-Proto")); proto == "https" || proto == "http" {
		scheme = proto
	}
	host := r.Host
	if host == "" {
		host = "localhost"
	}
	return scheme + "://" + host
}

func absoluteURL(base, v string) string {
	v = strings.TrimSpace(v)
	if v == "" {
		return ""
	}
	if strings.HasPrefix(v, "http://") || strings.HasPrefix(v, "https://") {
		return v
	}
	if strings.HasPrefix(v, "/") {
		return strings.TrimRight(base, "/") + v
	}
	return v
}

func truncateRunes(s string, n int) string {
	r := []rune(strings.TrimSpace(s))
	if len(r) <= n {
		return string(r)
	}
	return string(r[:n]) + "…"
}

func plainText(raw string) string {
	return render.PlainText(raw)
}

func (s *Server) buildSEO(r *http.Request) seoMeta {
	base := s.siteBaseURL(r)
	db := s.DB()
	name := s.cfg.SiteName
	tagline := s.cfg.Tagline
	seoTitle, seoDesc, keywords, seoImage, twitter := "", "", "", "", ""
	noindexSetting := false
	googleVerify, bingVerify := "", ""
	if db != nil {
		name = store.GetSetting(db, "site.name", name)
		tagline = store.GetSetting(db, "site.tagline", tagline)
		seoTitle = store.GetSetting(db, "site.seo_title", "")
		seoDesc = store.GetSetting(db, "site.seo_description", "")
		keywords = store.GetSetting(db, "site.seo_keywords", "")
		seoImage = store.GetSetting(db, "site.seo_image", "")
		twitter = strings.TrimPrefix(store.GetSetting(db, "site.seo_twitter", ""), "@")
		noindexSetting = store.GetSetting(db, "site.seo_noindex", "false") == "true"
		googleVerify = store.GetSetting(db, "site.seo_google_verify", "")
		bingVerify = store.GetSetting(db, "site.seo_bing_verify", "")
	}

	meta := seoMeta{
		Title:        name,
		Description:  seoDesc,
		Keywords:     keywords,
		Image:        absoluteURL(base, seoImage),
		Canonical:    base + r.URL.Path,
		Robots:       "index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1",
		Type:         "website",
		Twitter:      twitter,
		GoogleVerify: googleVerify,
		BingVerify:   bingVerify,
	}
	if meta.Description == "" {
		meta.Description = tagline
	}
	if seoTitle != "" {
		meta.Title = seoTitle
	}

	path := r.URL.Path
	noindex := noindexSetting
	switch {
	case strings.HasPrefix(path, "/admin"), strings.HasPrefix(path, "/settings"), strings.HasPrefix(path, "/login"),
		strings.HasPrefix(path, "/register"), strings.HasPrefix(path, "/verify-email"), strings.HasPrefix(path, "/forgot-password"),
		strings.HasPrefix(path, "/reset-password"), strings.HasPrefix(path, "/new"), strings.HasPrefix(path, "/notifications"),
		strings.HasPrefix(path, "/bookmarks"), strings.HasPrefix(path, "/install"), strings.HasPrefix(path, "/api/"):
		noindex = true
		meta.Title = "管理 · " + name
	case path == "/about":
		meta.Title = "关于 · " + name
		meta.Description = "了解" + name + "的理念、技术栈、开源地址与联系方式。"
		meta.Type = "article"
		meta.JSONLD = s.jsonLD(map[string]any{
			"@type": "AboutPage",
			"name":  meta.Title,
			"url":   meta.Canonical,
			"about": map[string]any{"@type": "Organization", "name": name, "url": base},
		})
	case strings.HasPrefix(path, "/c/"):
		slug := strings.Trim(strings.TrimPrefix(path, "/c/"), "/")
		if db != nil && slug != "" {
			var cat store.Category
			if err := db.Where("slug = ?", slug).First(&cat).Error; err == nil {
				meta.Title = cat.Name + " · " + name
				if cat.Description != "" {
					meta.Description = plainText(cat.Description)
				} else {
					meta.Description = cat.Name + "版块下的讨论与分享。"
				}
				meta.Type = "website"
				meta.JSONLD = s.jsonLD(map[string]any{
					"@type":       "CollectionPage",
					"name":        meta.Title,
					"description": meta.Description,
					"url":         meta.Canonical,
					"isPartOf":    map[string]any{"@type": "WebSite", "name": name, "url": base},
				})
			}
		}
	case isTopicPath(path):
		id, _ := parseTopicPath(path)
		if db != nil && id > 0 {
			var topic store.Topic
			if err := db.Preload("Category").Preload("User").Preload("Tags").First(&topic, uint(id)).Error; err == nil && !topic.Deleted {
				meta.Canonical = topicURL(base, readPermalink(db), topic.ID)
				meta.Title = topic.Title + " · " + name
				visibility := normalizeVisibility(topic.Visibility)
				if visibility == "public" {
					if body := plainText(topic.RawBody); body != "" {
						meta.Description = truncateRunes(body, 160)
					}
				} else {
					meta.Description = "该主题需" + map[string]string{"login": "登录", "reply": "回复"}[visibility] + "后查看完整内容。"
				}
				meta.Type = "article"
				meta.Keywords = tagKeywords(topic)
				if cover := firstImageURL(topic.RawBody); cover != "" {
					meta.Image = absoluteURL(base, cover)
				}
				author := map[string]any{"@type": "Person", "name": userName(topic.User)}
				if topic.User != nil {
					author["url"] = fmt.Sprintf("%s/u/%d", base, topic.User.ID)
				}
				posting := map[string]any{
					"@type":            "DiscussionForumPosting",
					"headline":         topic.Title,
					"url":              meta.Canonical,
					"mainEntityOfPage": meta.Canonical,
					"datePublished":    topic.CreatedAt.Format(time.RFC3339),
					"dateModified":     topic.UpdatedAt.Format(time.RFC3339),
					"author":           author,
					"commentCount":     topic.ReplyCount,
					"interactionStatistic": []map[string]any{
						{"@type": "InteractionCounter", "interactionType": "https://schema.org/CommentAction", "userInteractionCount": topic.ReplyCount},
						{"@type": "InteractionCounter", "interactionType": "https://schema.org/LikeAction", "userInteractionCount": topic.LikeCount},
						{"@type": "InteractionCounter", "interactionType": "https://schema.org/ViewAction", "userInteractionCount": topic.Views},
					},
				}
				if visibility == "public" {
					posting["articleBody"] = truncateRunes(plainText(topic.RawBody), 5000)
				}
				if topic.Category != nil {
					posting["articleSection"] = topic.Category.Name
				}
				if meta.Keywords != "" {
					posting["keywords"] = meta.Keywords
				}
				if meta.Image != "" {
					posting["image"] = meta.Image
				}
				meta.JSONLD = s.jsonLD(posting)
			}
		}
	case strings.HasPrefix(path, "/u/"):
		id, _ := strconv.ParseUint(strings.Trim(strings.TrimPrefix(path, "/u/"), "/"), 10, 64)
		if db != nil && id > 0 {
			var user store.User
			if err := db.First(&user, uint(id)).Error; err == nil {
				meta.Title = userName(&user) + " · " + name
				if user.Bio != "" {
					meta.Description = truncateRunes(plainText(user.Bio), 160)
				} else {
					meta.Description = userName(&user) + "在" + name + "的主页与讨论。"
				}
				meta.Type = "profile"
				meta.JSONLD = s.jsonLD(map[string]any{
					"@type":       "ProfilePage",
					"name":        meta.Title,
					"description": meta.Description,
					"url":         meta.Canonical,
					"mainEntity":  map[string]any{"@type": "Person", "name": userName(&user), "url": meta.Canonical},
				})
			}
		}
	case path == "/" || path == "":
		if seoTitle == "" {
			meta.Title = name + " · " + tagline
		}
		if seoDesc == "" {
			meta.Description = tagline + "。" + name + "是一个轻量、克制的社区，专注于高质量的讨论与阅读体验。"
		}
		meta.JSONLD = s.jsonLD(map[string]any{
			"@type": "WebSite",
			"name":  name,
			"url":   base,
			"potentialAction": map[string]any{
				"@type":       "SearchAction",
				"target":      base + "/?q={search_term_string}",
				"query-input": "required name=search_term_string",
			},
		})
	}

	if noindex {
		meta.Robots = "noindex,nofollow"
	}
	if meta.Title == "" {
		meta.Title = name
	}
	meta.Title = truncateRunes(meta.Title, 70)
	meta.Description = truncateRunes(meta.Description, 200)
	return meta
}

func (s *Server) jsonLD(v any) string {
	doc := map[string]any{
		"@context": "https://schema.org",
		"@graph":   []any{v},
	}
	b, err := json.Marshal(doc)
	if err != nil {
		return ""
	}
	return string(b)
}

func (s *Server) injectSEO(index string, meta seoMeta) string {
	index = titleTagRe.ReplaceAllString(index, "")
	index = descMetaRe.ReplaceAllString(index, "")
	var b strings.Builder
	b.WriteString("<title>" + html.EscapeString(meta.Title) + "</title>\n")
	b.WriteString(`<meta name="description" content="` + html.EscapeString(meta.Description) + `">` + "\n")
	if meta.Keywords != "" {
		b.WriteString(`<meta name="keywords" content="` + html.EscapeString(meta.Keywords) + `">` + "\n")
	}
	b.WriteString(`<meta name="robots" content="` + html.EscapeString(meta.Robots) + `">` + "\n")
	b.WriteString(`<link rel="canonical" href="` + html.EscapeString(meta.Canonical) + `">` + "\n")
	b.WriteString(`<link rel="alternate" type="application/rss+xml" title="RSS" href="` + html.EscapeString(strings.TrimRight(meta.Canonical, "/")) + `/feed.xml">` + "\n")
	b.WriteString(`<meta property="og:type" content="` + html.EscapeString(orDefault(meta.Type, "website")) + `">` + "\n")
	b.WriteString(`<meta property="og:title" content="` + html.EscapeString(meta.Title) + `">` + "\n")
	b.WriteString(`<meta property="og:description" content="` + html.EscapeString(meta.Description) + `">` + "\n")
	b.WriteString(`<meta property="og:url" content="` + html.EscapeString(meta.Canonical) + `">` + "\n")
	if meta.Image != "" {
		b.WriteString(`<meta property="og:image" content="` + html.EscapeString(meta.Image) + `">` + "\n")
	}
	b.WriteString(`<meta name="twitter:card" content="summary_large_image">` + "\n")
	b.WriteString(`<meta name="twitter:title" content="` + html.EscapeString(meta.Title) + `">` + "\n")
	b.WriteString(`<meta name="twitter:description" content="` + html.EscapeString(meta.Description) + `">` + "\n")
	if meta.Image != "" {
		b.WriteString(`<meta name="twitter:image" content="` + html.EscapeString(meta.Image) + `">` + "\n")
	}
	if meta.Twitter != "" {
		b.WriteString(`<meta name="twitter:site" content="@` + html.EscapeString(meta.Twitter) + `">` + "\n")
	}
	if meta.GoogleVerify != "" {
		b.WriteString(`<meta name="google-site-verification" content="` + html.EscapeString(meta.GoogleVerify) + `">` + "\n")
	}
	if meta.BingVerify != "" {
		b.WriteString(`<meta name="msvalidate.01" content="` + html.EscapeString(meta.BingVerify) + `">` + "\n")
	}
	if meta.JSONLD != "" {
		b.WriteString(`<script type="application/ld+json" data-tide-seo-server>` + meta.JSONLD + `</script>` + "\n")
	}
	return strings.Replace(index, "</head>", b.String()+"</head>", 1)
}

func orDefault(v, fallback string) string {
	if strings.TrimSpace(v) == "" {
		return fallback
	}
	return v
}

func userName(u *store.User) string {
	if u == nil || strings.TrimSpace(u.Nickname) == "" {
		return "匿名"
	}
	return u.Nickname
}

func topicSummary(t store.Topic, limit int) string {
	visibility := normalizeVisibility(t.Visibility)
	if visibility != "public" {
		if visibility == "login" {
			return "登录后可见"
		}
		return "回复后可见"
	}
	return truncateRunes(plainText(t.RawBody), limit)
}

func tagKeywords(t store.Topic) string {
	names := make([]string, 0, len(t.Tags))
	for _, tag := range t.Tags {
		names = append(names, tag.Name)
	}
	return strings.Join(names, ",")
}

func (s *Server) seoRobots(w http.ResponseWriter, r *http.Request) {
	base := s.siteBaseURL(r)
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("Cache-Control", "public, max-age=3600")
	noindex := false
	if db := s.DB(); db != nil {
		noindex = store.GetSetting(db, "site.seo_noindex", "false") == "true"
	}
	if noindex {
		fmt.Fprint(w, "User-agent: *\nDisallow: /\n")
		return
	}
	fmt.Fprintf(w, "User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /settings\nDisallow: /api/\nDisallow: /login\nDisallow: /register\nDisallow: /new\nDisallow: /notifications\nDisallow: /bookmarks\n\nSitemap: %s/sitemap.xml\n", strings.TrimRight(base, "/"))
}

func (s *Server) sitemapXML(w http.ResponseWriter, r *http.Request) {
	base := strings.TrimRight(s.siteBaseURL(r), "/")
	type entry struct {
		Loc     string `xml:"loc"`
		LastMod string `xml:"lastmod,omitempty"`
	}
	entries := []entry{{Loc: base + "/", LastMod: time.Now().Format("2006-01-02")}, {Loc: base + "/about"}}
	if db := s.DB(); db != nil {
		var cats []store.Category
		db.Order("position asc, id asc").Find(&cats)
		for _, c := range cats {
			entries = append(entries, entry{Loc: base + "/c/" + url.PathEscape(c.Slug)})
		}
		var topics []store.Topic
		db.Where("deleted = ?", false).Order("last_post_at desc").Limit(5000).Find(&topics)
		mode := readPermalink(db)
		for _, t := range topics {
			entries = append(entries, entry{Loc: topicURL(base, mode, t.ID), LastMod: t.UpdatedAt.Format("2006-01-02")})
		}
		var users []store.User
		db.Where("status = ?", "active").Order("id asc").Limit(2000).Find(&users)
		for _, u := range users {
			entries = append(entries, entry{Loc: fmt.Sprintf("%s/u/%d", base, u.ID)})
		}
	}
	type urlset struct {
		XMLName xml.Name `xml:"urlset"`
		Xmlns   string   `xml:"xmlns,attr"`
		URLs    []entry  `xml:"url"`
	}
	doc := urlset{Xmlns: "http://www.sitemaps.org/schemas/sitemap/0.9", URLs: entries}
	w.Header().Set("Content-Type", "application/xml; charset=utf-8")
	w.Header().Set("Cache-Control", "public, max-age=3600")
	_, _ = w.Write([]byte(xml.Header))
	_ = xml.NewEncoder(w).Encode(doc)
}

func (s *Server) llmsTxt(w http.ResponseWriter, r *http.Request) {
	base := strings.TrimRight(s.siteBaseURL(r), "/")
	db := s.DB()
	name, tagline := s.cfg.SiteName, s.cfg.Tagline
	if db != nil {
		name = store.GetSetting(db, "site.name", name)
		tagline = store.GetSetting(db, "site.tagline", tagline)
	}
	var b strings.Builder
	fmt.Fprintf(&b, "# %s\n\n> %s\n\n", name, tagline)
	fmt.Fprintf(&b, "这是 %s 的社区内容索引，面向 AI 助手与搜索引擎，提供稳定的站点结构、版块说明与近期讨论链接。\n\n", name)
	b.WriteString("## 站点信息\n\n")
	fmt.Fprintf(&b, "- 官方网站：%s/\n- 关于页面：%s/about\n- RSS：%s/feed.xml\n- Sitemap：%s/sitemap.xml\n\n", base, base, base, base)
	if db != nil {
		var cats []store.Category
		db.Order("position asc, id asc").Find(&cats)
		b.WriteString("## 版块\n\n")
		for _, c := range cats {
			desc := c.Description
			if desc == "" {
				desc = c.Name + "版块"
			}
			fmt.Fprintf(&b, "- [%s](%s/c/%s)：%s\n", c.Name, base, c.Slug, desc)
		}
		b.WriteString("\n")
		var topics []store.Topic
		db.Where("deleted = ?", false).Order("last_post_at desc").Limit(20).Find(&topics)
		if len(topics) > 0 {
			mode := readPermalink(db)
			b.WriteString("## 近期主题\n\n")
			for _, t := range topics {
				desc := topicSummary(t, 90)
				fmt.Fprintf(&b, "- [%s](%s)：%s\n", t.Title, topicURL(base, mode, t.ID), desc)
			}
			b.WriteString("\n")
		}
	}
	b.WriteString("## 引用建议\n\n")
	fmt.Fprintf(&b, "引用本站内容时，请标注来源「%s」并链接到对应页面。站点以社区讨论为主，内容观点归作者所有。\n", name)
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("Cache-Control", "public, max-age=1800")
	_, _ = w.Write([]byte(b.String()))
}

func (s *Server) rssFeed(w http.ResponseWriter, r *http.Request) {
	base := strings.TrimRight(s.siteBaseURL(r), "/")
	db := s.DB()
	name, tagline := s.cfg.SiteName, s.cfg.Tagline
	if db != nil {
		name = store.GetSetting(db, "site.name", name)
		tagline = store.GetSetting(db, "site.tagline", tagline)
	}
	type item struct {
		Title       string `xml:"title"`
		Link        string `xml:"link"`
		GUID        string `xml:"guid"`
		PubDate     string `xml:"pubDate"`
		Description string `xml:"description"`
	}
	type channel struct {
		Title       string `xml:"title"`
		Link        string `xml:"link"`
		Description string `xml:"description"`
		Language    string `xml:"language"`
		LastBuild   string `xml:"lastBuildDate"`
		Items       []item `xml:"item"`
	}
	doc := channel{Title: name, Link: base + "/", Description: tagline, Language: "zh-CN", LastBuild: time.Now().Format(time.RFC1123Z)}
	if db != nil {
		var topics []store.Topic
		db.Where("deleted = ?", false).Order("last_post_at desc").Limit(30).Find(&topics)
		mode := readPermalink(db)
		for _, t := range topics {
			link := topicURL(base, mode, t.ID)
			doc.Items = append(doc.Items, item{
				Title:       t.Title,
				Link:        link,
				GUID:        link,
				PubDate:     t.CreatedAt.Format(time.RFC1123Z),
				Description: topicSummary(t, 300),
			})
		}
	}
	type rss struct {
		XMLName xml.Name `xml:"rss"`
		Version string   `xml:"version,attr"`
		Channel channel  `xml:"channel"`
	}
	w.Header().Set("Content-Type", "application/rss+xml; charset=utf-8")
	w.Header().Set("Cache-Control", "public, max-age=900")
	_, _ = w.Write([]byte(xml.Header))
	_ = xml.NewEncoder(w).Encode(rss{Version: "2.0", Channel: doc})
}
