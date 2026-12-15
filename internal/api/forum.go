package api

import (
	"log"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/plugin/appcenter"
	"github.com/hk0/tide/internal/render"
	"github.com/hk0/tide/internal/store"
)

// appVersion 是站点版本号，由 main 包在启动时从编译期嵌入的 VERSION 文件
// 调用 SetAppVersion 注入。全站版本号因此只有 VERSION 一个来源，避免多处
// 硬编码导致漏改（例如关于页、系统版本、更新检查与实际发版不一致）。
var appVersion = "0.0.0-dev"

// SetAppVersion 注入站点版本号；空白值会被忽略，保留占位版本以便排查注入遗漏。
// 同时同步给插件注册表：插件不能 import api，需要靠 plugin.HostVersion 拿到
// 站点真实版本（例如应用中心判断 minTideVersion 兼容性）。
func SetAppVersion(v string) {
	if v = strings.TrimSpace(v); v != "" {
		appVersion = v
		plugin.SetHostVersion(appVersion)
	}
}

// publicPluginNav returns the plugin navigation shown in the public menus.
// home-slot entries are excluded here: they render only as home-feed entry
// cards via the separate pluginHome field, so they never crowd the top nav or
// floating menu. The app center is an administrator-facing surface on
// self-hosted (client) instances, so its menu entry is only exposed when this
// instance runs as the official Hub. Admins always reach it from the admin
// backend instead.
func (s *Server) profilePanels() []plugin.Panel {
	if s.plugins == nil {
		return []plugin.Panel{}
	}
	return s.plugins.Panels("profile")
}

func (s *Server) publicPluginNav() []plugin.Navigation {
	navs := s.plugins.Navigation()
	out := make([]plugin.Navigation, 0, len(navs))
	if len(navs) == 0 {
		return out
	}
	hubAppCenter := false
	if cfg := s.plugins.Config(appcenter.ID); cfg != nil {
		hubAppCenter = appcenter.HubRuntime(cfg)
	}
	for _, nav := range navs {
		// 顶部导航只收 header 槽；home / quick / more / none 各有自己的位置，
		// 不能同时出现在顶部导航或悬浮菜单里。
		if plugin.NormalizeNavSlot(nav.Slot) != plugin.NavSlotHeader {
			continue
		}
		if nav.PluginID == appcenter.ID && !hubAppCenter {
			continue
		}
		out = append(out, nav)
	}
	return out
}

func (s *Server) siteInfo(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "public, max-age=15")
	db := s.DB()
	if db == nil {
		ok(w, map[string]any{
			"installed":        false,
			"name":             s.cfg.SiteName,
			"tagline":          s.cfg.Tagline,
			"registrationOpen": true,
			"emailAuth":        readEmailAuthSettings(nil),
			"stats":            map[string]any{"users": 0, "topics": 0, "posts": 0, "categories": 0},
			"theme":            defaultTheme(),
			"activeTheme":      readActiveTheme(nil),
			"pluginNav":        []any{},
			"pluginHome":       []any{},
			"plugins":          []string{},
			"uploads":          defaultUploadSettings(),
			"security":         map[string]any{"enabled": false, "login": false, "register": false},
			"coinName":         defaultCoinName,
			"paywall":          map[string]any{"enabled": false},
			"version":          appVersion,
		})
		return
	}
	previewTheme := ""
	if id := strings.TrimSpace(r.URL.Query().Get("theme")); id != "" {
		if preview := readThemePreview(db, id); preview != nil {
			previewTheme = id
		}
	}
	var cached map[string]any
	if previewTheme == "" && s.cacheGetJSON(r.Context(), "site:info", &cached) {
		// 缓存键不带版本：升级重启后 Redis 里可能还是旧进程写入的响应，
		// 版本号对不上就视为过期，重新构建，避免部署后的版本核对读到旧值。
		if v, _ := cached["version"].(string); v == appVersion {
			ok(w, cached)
			return
		}
	}
	var users, topics, posts, cats int64
	db.Model(&store.User{}).Count(&users)
	db.Model(&store.Topic{}).Where("deleted = ?", false).Count(&topics)
	db.Model(&store.Post{}).Where("deleted = ?", false).Count(&posts)
	db.Model(&store.Category{}).Count(&cats)
	var links []store.FriendLink
	db.Where("enabled = ?", true).Order("position asc, id asc").Limit(24).Find(&links)
	if links == nil {
		links = []store.FriendLink{}
	}
	data := map[string]any{
		"installed":        true,
		"name":             store.GetSetting(db, "site.name", s.cfg.SiteName),
		"tagline":          store.GetSetting(db, "site.tagline", s.cfg.Tagline),
		"registrationOpen": store.GetSetting(db, "site.registration_open", "true") == "true",
		"emailAuth":        readEmailAuthSettings(db),
		"domain":           store.GetSetting(db, "site.domain", ""),
		"avatarMode":       store.GetSetting(db, "site.avatar_mode", "cartoon"),
		"stats":            map[string]any{"users": users, "topics": topics, "posts": posts, "categories": cats},
		"theme":            readTheme(db),
		"activeTheme":      readActiveTheme(db),
		"pluginNav":        s.publicPluginNav(),
		"pluginQuick":      s.plugins.NavigationBySlot(plugin.NavSlotQuick),
		"pluginMore":       s.plugins.NavigationBySlot(plugin.NavSlotMore),
		"pluginHome":       s.plugins.NavigationBySlot(plugin.NavSlotHome),
		"profilePanels":    s.profilePanels(),
		"plugins":          s.enabledPlugins(),
		"uploads":          readUploadSettings(db),
		"security":         securityPublic(db),
		"seo": map[string]any{
			"title":       store.GetSetting(db, "site.seo_title", ""),
			"description": store.GetSetting(db, "site.seo_description", ""),
			"keywords":    store.GetSetting(db, "site.seo_keywords", ""),
			"image":       store.GetSetting(db, "site.seo_image", ""),
			"twitter":     store.GetSetting(db, "site.seo_twitter", ""),
			"noindex":     store.GetSetting(db, "site.seo_noindex", "false") == "true",
		},
		"content":   map[string]any{"visibility": readContentVisibility(db)},
		"permalink": readPermalink(db),
		"links":     links,
		"coinName":  coinName(db),
		"paywall":   map[string]any{"enabled": paywallEnabled(db)},
		"version":   appVersion,
	}
	if previewTheme != "" {
		data["activeTheme"] = readThemePreview(db, previewTheme)
		data["themePreview"] = previewTheme
	}
	if previewTheme == "" {
		s.cacheSetJSON(r.Context(), "site:info", data, 15*time.Second)
	} else {
		w.Header().Set("Cache-Control", "no-store")
	}
	ok(w, data)
}

func (s *Server) listCategories(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "public, max-age=30")
	db := s.DB()
	if db == nil {
		ok(w, map[string]any{"items": []store.Category{}})
		return
	}
	var cached struct {
		Items []store.Category `json:"items"`
	}
	if s.cacheGetJSON(r.Context(), "categories:list", &cached) {
		ok(w, cached)
		return
	}
	var cats []store.Category
	db.Order("position asc, id asc").Find(&cats)
	if cats == nil {
		cats = []store.Category{}
	}
	resp := struct {
		Items []store.Category `json:"items"`
	}{Items: cats}
	s.cacheSetJSON(r.Context(), "categories:list", resp, 60*time.Second)
	ok(w, resp)
}

// 列表页只需要展示用的关联字段，避免读取 users 的敏感宽列。
const topicListUserColumns = "`User`.`id` AS `User__id`,`User`.`username` AS `User__username`,`User`.`nickname` AS `User__nickname`,`User`.`avatar` AS `User__avatar`,`User`.`role` AS `User__role`,`User`.`group_id` AS `User__group_id`"

const topicListCategoryColumns = "`Category`.`id` AS `Category__id`,`Category`.`slug` AS `Category__slug`,`Category`.`name` AS `Category__name`,`Category`.`description` AS `Category__description`,`Category`.`color` AS `Category__color`,`Category`.`icon` AS `Category__icon`,`Category`.`position` AS `Category__position`"

func (s *Server) listTopics(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	if db == nil {
		ok(w, map[string]any{"items": []store.Topic{}, "total": 0})
		return
	}
	page, size := pageParams(r)
	rawQ := strings.TrimSpace(r.URL.Query().Get("q"))
	q := normalizeSearchQuery(rawQ)
	if rawQ != "" && utf8.RuneCountInString(q) < minSearchRunes {
		ok(w, map[string]any{"items": []store.Topic{}, "total": 0, "page": page, "size": size})
		return
	}
	searchStarted := time.Now()
	category := strings.TrimSpace(r.URL.Query().Get("category"))
	author := strings.TrimSpace(r.URL.Query().Get("author"))
	authorID := strings.TrimSpace(r.URL.Query().Get("authorId"))
	tag := strings.TrimSpace(r.URL.Query().Get("tag"))
	sortBy := r.URL.Query().Get("sort")

	tx := db.Model(&store.Topic{}).Where("topics.deleted = ?", false)
	if category != "" {
		tx = tx.Where("topics.category_id = (SELECT id FROM categories WHERE slug = ?)", category)
	} else if raw := strings.TrimSpace(r.URL.Query().Get("categories")); raw != "" {
		slugs := make([]string, 0, 8)
		for _, part := range strings.Split(raw, ",") {
			if slug := strings.TrimSpace(part); slug != "" {
				slugs = append(slugs, slug)
			}
		}
		if len(slugs) > 0 {
			tx = tx.Where("topics.category_id IN (SELECT id FROM categories WHERE slug IN ?)", slugs)
		}
	}
	if authorID != "" {
		if id, valid := strconvUint(authorID); valid {
			tx = tx.Where("topics.user_id = ?", id)
		}
	} else if author != "" {
		tx = tx.Where("topics.user_id = (SELECT id FROM users WHERE username = ?)", author)
	}
	if tag != "" {
		tx = tx.Joins("JOIN topic_tags ON topic_tags.topic_id = topics.id").
			Joins("JOIN tags ON tags.id = topic_tags.tag_id").
			Where("tags.slug = ?", tag)
	}
	if q != "" {
		if ids := s.cachedSearchIDs(r.Context(), db, q); ids != nil {
			if len(ids) == 0 {
				// FTS 命中为空，直接返回空结果
				tx = tx.Where("1 = 0")
			} else {
				tx = tx.Where("topics.id IN ?", ids)
			}
		} else {
			// FTS 不可用时回退 LIKE 全表扫描
			like := "%" + q + "%"
			tx = tx.Where("topics.title LIKE ? OR topics.raw_body LIKE ?", like, like)
		}
	}
	var total int64
	tx.Count(&total)

	var topics []store.Topic
	pinOrder := "CASE WHEN topics.pin_scope = 'global' THEN 1 ELSE 0 END"
	if category != "" {
		pinOrder = "CASE WHEN topics.pin_scope = 'global' THEN 2 WHEN topics.pin_scope = 'category' THEN 1 ELSE 0 END"
	}
	order := pinOrder + " desc, topics.last_post_at desc"
	if sortBy == "hot" {
		order = pinOrder + " desc, (topics.reply_count * 3 + topics.views + topics.like_count * 2) desc, topics.last_post_at desc"
	} else if sortBy == "new" {
		order = pinOrder + " desc, topics.created_at desc"
	}
	// 只取列表展示需要的关联列：Joins 默认会把 users 整行（含 email、password_hash）
	// 全部 SELECT 出来，既慢又没必要。
	tx.Joins("User").Joins("Category").
		Select("topics.id, topics.category_id, topics.user_id, topics.title, topics.raw_body, topics.pinned, topics.pin_scope, topics.locked, topics.visibility, topics.views, topics.reply_count, topics.like_count, topics.last_post_at, topics.last_post_user_id, topics.created_at, topics.updated_at, " + topicListUserColumns + ", " + topicListCategoryColumns).
		Preload("Tags").
		Order(order).
		Offset((page - 1) * size).Limit(size).
		Find(&topics)
	u := currentUser(r)
	trimBody := u == nil || !u.HasPermission(store.PermContent)
	for i := range topics {
		trimTopicForList(&topics[i], trimBody)
	}
	if rawQ != "" {
		if passed := time.Since(searchStarted); passed > 300*time.Millisecond {
			log.Printf("slow search: q=%q ms=%d", rawQ, passed.Milliseconds())
		}
	}

	ok(w, map[string]any{"items": topics, "total": total, "page": page, "size": size})
}

const topicListBodyLimit = 320

var tocMarkerRe = regexp.MustCompile(`(?i)\[toc\]`)

func trimTopicForList(t *store.Topic, trimBody bool) {
	if t.Cover == "" {
		t.Cover = firstImageURL(t.RawBody)
	}
	if trimBody {
		body := tocMarkerRe.ReplaceAllString(t.RawBody, " ")
		t.RawBody = truncateRunes(body, topicListBodyLimit)
	}
	t.BodyHTML = ""
}

func (s *Server) getTopic(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	if db == nil {
		fail(w, http.StatusServiceUnavailable, "站点尚未安装")
		return
	}
	id, valid := topicIDParam(r)
	if !valid {
		fail(w, http.StatusBadRequest, "无效的主题编号")
		return
	}
	var topic store.Topic
	if err := db.Preload("Category").Preload("User").Preload("Tags").First(&topic, id).Error; err != nil || topic.Deleted {
		fail(w, http.StatusNotFound, "主题不存在")
		return
	}
	db.Model(&store.Topic{}).Where("id = ?", topic.ID).UpdateColumn("views", topic.Views+1)
	topic.Views++

	var posts []store.Post
	db.Preload("User").Where("topic_id = ? AND deleted = ?", topic.ID, false).Order("floor asc, id asc").Find(&posts)

	u := currentUser(r)
	admin := u != nil && u.HasPermission(store.PermContent)
	owner := u != nil && u.ID == topic.UserID
	replied := false
	if u != nil && !owner {
		var replies int64
		db.Model(&store.Post{}).Where("topic_id = ? AND user_id = ? AND deleted = ?", topic.ID, u.ID, false).Count(&replies)
		replied = replies > 0
	}
	var pollUserID uint
	if u != nil {
		pollUserID = u.ID
	}
	if poll, err := loadPoll(db, topic.ID, pollUserID); err == nil {
		topic.Poll = poll
	}
	visibility := readContentVisibility(db)
	if strings.TrimSpace(topic.Visibility) != "" {
		visibility = normalizeVisibility(topic.Visibility)
	}
	topic.Visibility = visibility
	gated := (visibility == "login" && u == nil) || (visibility == "reply" && !owner && !admin && !replied)
	paywalled := false
	if topic.PayCoins > 0 && paywallEnabled(db) && !owner && !admin {
		if u == nil {
			paywalled = true
		} else {
			var unlocks int64
			db.Model(&store.TopicUnlock{}).Where("topic_id = ? AND user_id = ?", topic.ID, u.ID).Count(&unlocks)
			paywalled = unlocks == 0
		}
	}
	topic.Unlocked = !paywalled
	opts := render.Options{LoggedIn: u != nil, CanViewReply: replied || owner || admin, Owner: owner, Admin: admin, TopTOC: true}
	host := s.siteHost(r.Host)
	if gated {
		topic.Gated = true
		if visibility == "login" {
			topic.GatedReason = "登录后可见全部内容"
		} else {
			topic.GatedReason = "回复后可见全部内容"
		}
		topic.BodyHTML = `<div class="tide-gate tide-gate-large"><span class="tide-gate-icon">◈</span><div><strong>` + topic.GatedReason + `</strong><p>参与讨论后，这里的内容会完整呈现。</p></div></div>`
		topic.RawBody = ""
		posts = []store.Post{}
	} else if paywalled {
		topic.Gated = true
		topic.GatedReason = "付费 " + strconv.Itoa(topic.PayCoins) + " " + coinName(db) + " 后可见"
		topic.BodyHTML = `<div class="tide-gate tide-gate-large"><span class="tide-gate-icon">◈</span><div><strong>` + topic.GatedReason + `</strong><p>解锁后即可查看完整正文与全部回复。</p></div></div>`
		topic.RawBody = ""
		posts = []store.Post{}
	} else {
		topic.BodyHTML = s.renderStoredHTML(topic.RawBody, host, opts)
		topic.RawBody = render.StripHidden(topic.RawBody, opts)
	}

	liked := false
	bookmarked := false
	likedPosts := []uint{}
	if u != nil {
		var c int64
		db.Model(&store.Reaction{}).Where("user_id = ? AND target_type = ? AND target_id = ?", u.ID, "topic", topic.ID).Count(&c)
		liked = c > 0
		var bc int64
		db.Model(&store.Bookmark{}).Where("user_id = ? AND topic_id = ?", u.ID, topic.ID).Count(&bc)
		bookmarked = bc > 0
		if len(posts) > 0 {
			ids := make([]uint, 0, len(posts))
			for _, p := range posts {
				ids = append(ids, p.ID)
			}
			var rs []store.Reaction
			db.Where("user_id = ? AND target_type = ? AND target_id IN ?", u.ID, "post", ids).Find(&rs)
			for _, rr := range rs {
				likedPosts = append(likedPosts, rr.TargetID)
			}
		}
	}
	for i := range posts {
		pOpts := opts
		pOpts.TopTOC = false
		pOpts.Owner = u != nil && posts[i].UserID == u.ID
		posts[i].BodyHTML = s.renderStoredHTML(posts[i].RawBody, host, pOpts)
		posts[i].RawBody = render.StripHidden(posts[i].RawBody, pOpts)
	}
	if len(posts) > 0 {
		postByID := make(map[uint]uint, len(posts))
		userIDs := make([]uint, 0, len(posts))
		seenUser := map[uint]bool{}
		for _, p := range posts {
			postByID[p.ID] = p.UserID
		}
		for _, p := range posts {
			if p.ReplyToID == 0 {
				continue
			}
			uid, ok := postByID[p.ReplyToID]
			if !ok || seenUser[uid] {
				continue
			}
			seenUser[uid] = true
			userIDs = append(userIDs, uid)
		}
		if len(userIDs) > 0 {
			var users []store.User
			db.Where("id IN ?", userIDs).Find(&users)
			userByID := make(map[uint]*store.User, len(users))
			for i := range users {
				userByID[users[i].ID] = &users[i]
			}
			for i := range posts {
				if posts[i].ReplyToID == 0 {
					continue
				}
				if uid, ok := postByID[posts[i].ReplyToID]; ok {
					posts[i].ReplyTo = userByID[uid]
				}
			}
		}
	}
	ok(w, map[string]any{"topic": topic, "posts": posts, "liked": liked, "bookmarked": bookmarked, "likedPosts": likedPosts})
}

type createTopicReq struct {
	CategoryID   uint         `json:"categoryId"`
	Title        string       `json:"title"`
	Body         string       `json:"body"`
	Tags         []string     `json:"tags"`
	Visibility   string       `json:"visibility"`
	PayCoins     int          `json:"payCoins"`
	CaptchaToken string       `json:"captchaToken"`
	Poll         *pollRequest `json:"poll"`
}

func (s *Server) createTopic(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	var req createTopicReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if !s.requireCaptchaToken(w, r, "topic", req.CaptchaToken) {
		return
	}
	req.Title = trim(req.Title)
	req.Body = trim(req.Body)
	if l := len([]rune(req.Title)); l < 2 || l > 120 {
		fail(w, http.StatusBadRequest, "标题需为 2-120 字")
		return
	}
	if l := len([]rune(req.Body)); l < 1 || l > 20000 {
		fail(w, http.StatusBadRequest, "正文需为 1-20000 字")
		return
	}
	if !s.moderateContent(w, r, "topic", req.Title, req.Body) {
		return
	}
	db := s.DB()
	var cat store.Category
	if err := db.First(&cat, req.CategoryID).Error; err != nil {
		fail(w, http.StatusBadRequest, "版块不存在")
		return
	}
	if req.Poll != nil {
		if _, _, err := normalizePollRequest(req.Poll); err != nil {
			fail(w, http.StatusBadRequest, err.Error())
			return
		}
	}
	payCoins := req.PayCoins
	if payCoins < 0 || payCoins > 1000000 {
		fail(w, http.StatusBadRequest, "付费金额需为 0-1000000")
		return
	}
	if payCoins > 0 && !paywallEnabled(db) {
		fail(w, http.StatusBadRequest, "站点已关闭付费可见功能")
		return
	}
	now := time.Now()
	topic := store.Topic{
		CategoryID:     cat.ID,
		UserID:         u.ID,
		Title:          req.Title,
		RawBody:        req.Body,
		BodyHTML:       s.renderBody(req.Body),
		Visibility:     normalizeVisibility(req.Visibility),
		PayCoins:       payCoins,
		LastPostAt:     now,
		LastPostUserID: u.ID,
		CreatedAt:      now,
		UpdatedAt:      now,
	}
	if err := db.Create(&topic).Error; err != nil {
		fail(w, http.StatusInternalServerError, "发布失败")
		return
	}
	ftsIndex(db, topic.ID, topic.Title, topic.RawBody)
	db.Model(&store.Category{}).Where("id = ?", cat.ID).UpdateColumn("topic_count", gorm.Expr("topic_count + 1"))
	db.Model(&store.User{}).Where("id = ?", u.ID).UpdateColumn("topic_count", gorm.Expr("topic_count + 1"))
	if len(req.Tags) > 0 {
		_ = s.syncTags(&topic, req.Tags)
	}
	topic.Category = &cat
	topic.User = u
	db.Preload("Tags").First(&topic, topic.ID)
	if req.Poll != nil {
		if poll, err := createPollForTopic(db, topic.ID, req.Poll); err != nil {
			log.Printf("create poll: %v", err)
		} else {
			topic.Poll = poll
		}
	}
	if _, err := s.plugins.Emit(r.Context(), s.pluginRuntime("", currentUser(r)), plugin.HookTopicAfterCreate, plugin.TopicAfterCreatePayload{Topic: &topic}); err != nil {
		log.Printf("topic extension hook: %v", err)
	}
	s.bumpFeed()
	s.invalidateSite()
	s.notifyMentions(s.siteBaseURL(r), req.Body, u.ID, topic.ID, 0, map[uint]bool{u.ID: true})
	ok(w, topic)
}

type createPostReq struct {
	Body         string `json:"body"`
	ParentID     uint   `json:"parentId"`
	CaptchaToken string `json:"captchaToken"`
}

func (s *Server) createPost(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	id, valid := topicIDParam(r)
	if !valid {
		fail(w, http.StatusBadRequest, "无效的主题编号")
		return
	}
	var req createPostReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if !s.requireCaptchaToken(w, r, "post", req.CaptchaToken) {
		return
	}
	req.Body = trim(req.Body)
	if l := len([]rune(req.Body)); l < 1 || l > 20000 {
		fail(w, http.StatusBadRequest, "回复内容需为 1-20000 字")
		return
	}
	if !s.moderateContent(w, r, "post", req.Body) {
		return
	}
	db := s.DB()
	var topic store.Topic
	if err := db.First(&topic, id).Error; err != nil || topic.Deleted {
		fail(w, http.StatusNotFound, "主题不存在")
		return
	}
	if topic.Locked {
		fail(w, http.StatusForbidden, "主题已被锁定")
		return
	}
	var parent, replyTo *store.Post
	if req.ParentID != 0 {
		var p store.Post
		if err := db.Where("id = ? AND topic_id = ? AND deleted = ?", req.ParentID, topic.ID, false).First(&p).Error; err != nil {
			fail(w, http.StatusBadRequest, "回复的楼层不存在")
			return
		}
		replyTo = &p
		root := p
		for root.ParentID != 0 {
			var up store.Post
			if err := db.Where("id = ? AND deleted = ?", root.ParentID, false).First(&up).Error; err != nil {
				break
			}
			root = up
		}
		parent = &root
	}
	now := time.Now()
	post := store.Post{
		TopicID:   topic.ID,
		UserID:    u.ID,
		RawBody:   req.Body,
		BodyHTML:  s.renderBody(req.Body),
		Floor:     topic.ReplyCount + 1,
		CreatedAt: now,
		UpdatedAt: now,
	}
	if parent != nil {
		post.ParentID = parent.ID
		post.ReplyToID = replyTo.ID
	}
	if err := db.Create(&post).Error; err != nil {
		fail(w, http.StatusInternalServerError, "回复失败")
		return
	}
	db.Model(&store.Topic{}).Where("id = ?", topic.ID).Updates(map[string]any{
		"reply_count":       topic.ReplyCount + 1,
		"last_post_at":      now,
		"last_post_user_id": u.ID,
		"updated_at":        now,
	})
	db.Model(&store.User{}).Where("id = ?", u.ID).UpdateColumn("post_count", gorm.Expr("post_count + 1"))
	s.emitPlugin(r.Context(), plugin.HookPostAfterCreate, plugin.PostAfterCreatePayload{
		TopicID: topic.ID, PostID: post.ID, UserID: u.ID, TopicAuthorID: topic.UserID, Floor: post.Floor,
	}, u)
	s.notify(s.siteBaseURL(r), topic.UserID, u.ID, "reply", topic.ID, post.ID)
	if replyTo != nil && replyTo.UserID != topic.UserID {
		s.notify(s.siteBaseURL(r), replyTo.UserID, u.ID, "post_reply", topic.ID, post.ID)
	}
	mentionSkip := map[uint]bool{topic.UserID: true, u.ID: true}
	if replyTo != nil {
		mentionSkip[replyTo.UserID] = true
	}
	s.notifyMentions(s.siteBaseURL(r), req.Body, u.ID, topic.ID, post.ID, mentionSkip)
	s.bumpFeed()
	s.invalidateSite()
	post.User = u
	if replyTo != nil {
		var replyUser store.User
		if err := db.First(&replyUser, replyTo.UserID).Error; err == nil {
			post.ReplyTo = &replyUser
		}
	}
	ok(w, post)
}

func (s *Server) likeTopic(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	id, valid := topicIDParam(r)
	if !valid {
		fail(w, http.StatusBadRequest, "无效的主题编号")
		return
	}
	db := s.DB()
	var topic store.Topic
	if err := db.First(&topic, id).Error; err != nil {
		fail(w, http.StatusNotFound, "主题不存在")
		return
	}
	liked := s.toggleReaction(u.ID, "topic", topic.ID)
	delta := 1
	if !liked {
		delta = -1
	}
	nv := topic.LikeCount + delta
	if nv < 0 {
		nv = 0
	}
	db.Model(&store.Topic{}).Where("id = ?", topic.ID).UpdateColumn("like_count", nv)
	if liked {
		s.notify(s.siteBaseURL(r), topic.UserID, u.ID, "topic_like", topic.ID, 0)
	}
	ok(w, map[string]any{"liked": liked, "likeCount": nv})
}

func (s *Server) likePost(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	id, valid := topicIDParam(r)
	if !valid {
		fail(w, http.StatusBadRequest, "无效的回复编号")
		return
	}
	db := s.DB()
	var post store.Post
	if err := db.First(&post, id).Error; err != nil {
		fail(w, http.StatusNotFound, "回复不存在")
		return
	}
	liked := s.toggleReaction(u.ID, "post", post.ID)
	delta := 1
	if !liked {
		delta = -1
	}
	nv := post.LikeCount + delta
	if nv < 0 {
		nv = 0
	}
	db.Model(&store.Post{}).Where("id = ?", post.ID).UpdateColumn("like_count", nv)
	if liked {
		s.notify(s.siteBaseURL(r), post.UserID, u.ID, "post_like", post.TopicID, post.ID)
	}
	ok(w, map[string]any{"liked": liked, "likeCount": nv})
}

func (s *Server) toggleReaction(userID uint, targetType string, targetID uint) bool {
	db := s.DB()
	var r store.Reaction
	err := db.First(&r, "user_id = ? AND target_type = ? AND target_id = ? AND kind = ?", userID, targetType, targetID, "like").Error
	if err == nil {
		db.Delete(&r)
		return false
	}
	db.Create(&store.Reaction{UserID: userID, TargetType: targetType, TargetID: targetID, Kind: "like", CreatedAt: time.Now()})
	return true
}

func (s *Server) getProfile(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	if db == nil {
		fail(w, http.StatusServiceUnavailable, "站点尚未安装")
		return
	}
	key := chi.URLParam(r, "id")
	var user store.User
	var err error
	if id, valid := strconvUint(key); valid {
		err = db.First(&user, id).Error
	} else {
		err = db.First(&user, "username = ?", key).Error
	}
	if err != nil {
		fail(w, http.StatusNotFound, "用户不存在")
		return
	}
	var topics []store.Topic
	db.Preload("Category").Preload("User").Preload("Tags").Where("user_id = ? AND deleted = ?", user.ID, false).
		Order("last_post_at desc").Limit(20).Find(&topics)
	replies := []store.Post{}
	repliesLocked := currentUser(r) == nil
	if !repliesLocked {
		db.Preload("Topic").Where("user_id = ? AND deleted = ?", user.ID, false).
			Order("id desc").Limit(20).Find(&replies)
		if replies == nil {
			replies = []store.Post{}
		}
	}
	ok(w, map[string]any{"user": user, "topics": topics, "replies": replies, "repliesLocked": repliesLocked})
}
