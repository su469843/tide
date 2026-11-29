package api

import (
	"net/http"
	"regexp"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/hk0/tide/internal/store"
)

func (s *Server) adminStats(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	var users, topics, posts, cats, active int64
	db.Model(&store.User{}).Count(&users)
	db.Model(&store.Topic{}).Where("deleted = ?", false).Count(&topics)
	db.Model(&store.Post{}).Where("deleted = ?", false).Count(&posts)
	db.Model(&store.Category{}).Count(&cats)
	db.Model(&store.User{}).Where("last_seen_at > ?", nowMinusDays(7)).Count(&active)
	ok(w, map[string]any{"users": users, "topics": topics, "posts": posts, "categories": cats, "activeUsers7d": active})
}

func (s *Server) getSettings(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	ok(w, map[string]any{
		"name":             store.GetSetting(db, "site.name", s.cfg.SiteName),
		"tagline":          store.GetSetting(db, "site.tagline", s.cfg.Tagline),
		"domain":           store.GetSetting(db, "site.domain", ""),
		"avatarMode":       store.GetSetting(db, "site.avatar_mode", "cartoon"),
		"avatarCustom":     store.GetSetting(db, "site.avatar_custom", ""),
		"registrationOpen": store.GetSetting(db, "site.registration_open", "true") == "true",
		"seoTitle":         store.GetSetting(db, "site.seo_title", ""),
		"seoDescription":   store.GetSetting(db, "site.seo_description", ""),
		"seoKeywords":      store.GetSetting(db, "site.seo_keywords", ""),
		"seoImage":         store.GetSetting(db, "site.seo_image", ""),
		"seoTwitter":       store.GetSetting(db, "site.seo_twitter", ""),
		"seoGoogleVerify":  store.GetSetting(db, "site.seo_google_verify", ""),
		"seoBingVerify":    store.GetSetting(db, "site.seo_bing_verify", ""),
		"seoNoindex":       store.GetSetting(db, "site.seo_noindex", "false") == "true",
	})
}

type settingsReq struct {
	Name             string `json:"name"`
	Tagline          string `json:"tagline"`
	Domain           string `json:"domain"`
	AvatarMode       string `json:"avatarMode"`
	AvatarCustom     string `json:"avatarCustom"`
	RegistrationOpen bool   `json:"registrationOpen"`
	SeoTitle         string `json:"seoTitle"`
	SeoDescription   string `json:"seoDescription"`
	SeoKeywords      string `json:"seoKeywords"`
	SeoImage         string `json:"seoImage"`
	SeoTwitter       string `json:"seoTwitter"`
	SeoGoogleVerify  string `json:"seoGoogleVerify"`
	SeoBingVerify    string `json:"seoBingVerify"`
	SeoNoindex       bool   `json:"seoNoindex"`
}

func (s *Server) updateSettings(w http.ResponseWriter, r *http.Request) {
	var req settingsReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	req.Name = trim(req.Name)
	if l := len([]rune(req.Name)); l < 1 || l > 40 {
		fail(w, http.StatusBadRequest, "站点名称需为 1-40 字")
		return
	}
	if l := len([]rune(req.Tagline)); l > 80 {
		fail(w, http.StatusBadRequest, "站点标语不能超过 80 字")
		return
	}
	avatarMode := strings.TrimSpace(req.AvatarMode)
	if avatarMode == "" {
		avatarMode = "cartoon"
	}
	switch avatarMode {
	case "cartoon", "custom", "gravatar", "qq":
	default:
		fail(w, http.StatusBadRequest, "无效的头像来源")
		return
	}
	avatarCustom := strings.TrimSpace(req.AvatarCustom)
	if avatarCustom != "" && !validAvatarURL(avatarCustom) {
		fail(w, http.StatusBadRequest, "自定义头像需为 http(s) 链接或站内上传文件")
		return
	}
	if avatarMode == "custom" && avatarCustom == "" {
		fail(w, http.StatusBadRequest, "请填写自定义头像地址")
		return
	}
	domain := normalizeDomain(req.Domain)
	if strings.TrimSpace(req.Domain) != "" && domain == "" {
		fail(w, http.StatusBadRequest, "站点域名格式不正确")
		return
	}
	seoTitle := trim(req.SeoTitle)
	seoDesc := trim(req.SeoDescription)
	seoKeywords := trim(req.SeoKeywords)
	seoImage := trim(req.SeoImage)
	seoTwitter := strings.TrimPrefix(trim(req.SeoTwitter), "@")
	googleVerify := trim(req.SeoGoogleVerify)
	bingVerify := trim(req.SeoBingVerify)
	if len([]rune(seoTitle)) > 70 {
		fail(w, http.StatusBadRequest, "SEO 标题不能超过 70 字")
		return
	}
	if len([]rune(seoDesc)) > 200 {
		fail(w, http.StatusBadRequest, "SEO 描述不能超过 200 字")
		return
	}
	if len([]rune(seoKeywords)) > 200 {
		fail(w, http.StatusBadRequest, "SEO 关键词不能超过 200 字")
		return
	}
	if seoImage != "" && !validAvatarURL(seoImage) {
		fail(w, http.StatusBadRequest, "分享图需为 http(s) 链接或站内上传文件")
		return
	}
	if len([]rune(seoTwitter)) > 40 || len([]rune(googleVerify)) > 120 || len([]rune(bingVerify)) > 120 {
		fail(w, http.StatusBadRequest, "SEO 社交或验证信息过长")
		return
	}
	db := s.DB()
	store.SetSetting(db, "site.name", req.Name)
	store.SetSetting(db, "site.tagline", req.Tagline)
	store.SetSetting(db, "site.domain", domain)
	store.SetSetting(db, "site.avatar_mode", avatarMode)
	store.SetSetting(db, "site.avatar_custom", avatarCustom)
	store.SetSetting(db, "site.registration_open", boolStr(req.RegistrationOpen))
	store.SetSetting(db, "site.seo_title", seoTitle)
	store.SetSetting(db, "site.seo_description", seoDesc)
	store.SetSetting(db, "site.seo_keywords", seoKeywords)
	store.SetSetting(db, "site.seo_image", seoImage)
	store.SetSetting(db, "site.seo_twitter", seoTwitter)
	store.SetSetting(db, "site.seo_google_verify", googleVerify)
	store.SetSetting(db, "site.seo_bing_verify", bingVerify)
	store.SetSetting(db, "site.seo_noindex", boolStr(req.SeoNoindex))
	s.cfg.SiteName = req.Name
	s.cfg.Tagline = req.Tagline
	_ = s.cfg.Save()
	ok(w, map[string]any{"saved": true})
}

var slugRe = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{1,31}$`)

type categoryReq struct {
	Name        string `json:"name"`
	Slug        string `json:"slug"`
	Description string `json:"description"`
	Color       string `json:"color"`
	Position    int    `json:"position"`
}

func (s *Server) createCategory(w http.ResponseWriter, r *http.Request) {
	var req categoryReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	req.Name = trim(req.Name)
	req.Slug = strings.ToLower(trim(req.Slug))
	req.Description = trim(req.Description)
	if l := len([]rune(req.Name)); l < 1 || l > 20 {
		fail(w, http.StatusBadRequest, "版块名称需为 1-20 字")
		return
	}
	if !slugRe.MatchString(req.Slug) {
		fail(w, http.StatusBadRequest, "版块标识需为 2-32 位小写字母、数字或短横线")
		return
	}
	db := s.DB()
	var exists int64
	db.Model(&store.Category{}).Where("slug = ?", req.Slug).Count(&exists)
	if exists > 0 {
		fail(w, http.StatusConflict, "版块标识已存在")
		return
	}
	cat := store.Category{
		Name:        req.Name,
		Slug:        req.Slug,
		Description: req.Description,
		Color:       trim(req.Color),
		Position:    req.Position,
	}
	if err := db.Create(&cat).Error; err != nil {
		fail(w, http.StatusInternalServerError, "创建失败")
		return
	}
	ok(w, cat)
}

func (s *Server) updateCategory(w http.ResponseWriter, r *http.Request) {
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的版块编号")
		return
	}
	var req categoryReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	db := s.DB()
	var cat store.Category
	if err := db.First(&cat, id).Error; err != nil {
		fail(w, http.StatusNotFound, "版块不存在")
		return
	}
	updates := map[string]any{}
	if n := trim(req.Name); n != "" {
		if l := len([]rune(n)); l > 20 {
			fail(w, http.StatusBadRequest, "版块名称不能超过 20 字")
			return
		}
		updates["name"] = n
	}
	if d := trim(req.Description); d != "" {
		updates["description"] = d
	}
	if c := trim(req.Color); c != "" {
		updates["color"] = c
	}
	updates["position"] = req.Position
	db.Model(&cat).Updates(updates)
	ok(w, cat)
}

func (s *Server) deleteCategory(w http.ResponseWriter, r *http.Request) {
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的版块编号")
		return
	}
	db := s.DB()
	var cat store.Category
	if err := db.First(&cat, id).Error; err != nil {
		fail(w, http.StatusNotFound, "版块不存在")
		return
	}
	var count int64
	db.Model(&store.Topic{}).Where("category_id = ? AND deleted = ?", cat.ID, false).Count(&count)
	if count > 0 {
		fail(w, http.StatusBadRequest, "该版块下仍有主题，无法删除")
		return
	}
	db.Delete(&cat)
	ok(w, map[string]any{"deleted": true})
}

func (s *Server) adminUsers(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	page, size := pageParams(r)
	q := trim(r.URL.Query().Get("q"))
	tx := db.Model(&store.User{})
	if q != "" {
		like := "%" + q + "%"
		tx = tx.Where("username LIKE ? OR email LIKE ? OR nickname LIKE ?", like, like, like)
	}
	var total int64
	tx.Count(&total)
	var users []store.User
	tx.Preload("Group").Order("id asc").Offset((page - 1) * size).Limit(size).Find(&users)
	for i := range users {
		users[i].Hydrate()
	}
	ok(w, map[string]any{"items": users, "total": total})
}

type adminUserReq struct {
	Role     string `json:"role"`
	GroupID  *uint  `json:"groupId"`
	Status   string `json:"status"`
	Nickname string `json:"nickname"`
}

func (s *Server) adminUpdateUser(w http.ResponseWriter, r *http.Request) {
	me := currentUser(r)
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的用户编号")
		return
	}
	var req adminUserReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	db := s.DB()
	var user store.User
	if err := db.First(&user, id).Error; err != nil {
		fail(w, http.StatusNotFound, "用户不存在")
		return
	}
	updates := map[string]any{}
	if req.GroupID != nil {
		var group store.UserGroup
		if err := db.First(&group, *req.GroupID).Error; err != nil {
			fail(w, http.StatusBadRequest, "用户组不存在")
			return
		}
		if user.ID == me.ID && !group.Has(store.PermAdminAccess) {
			fail(w, http.StatusBadRequest, "不能移除自己的管理权限")
			return
		}
		updates["group_id"] = group.ID
		if group.Slug == "admin" {
			updates["role"] = "admin"
		} else if user.Role == "admin" {
			updates["role"] = "member"
		}
	}
	if req.Role != "" {
		if req.Role != "admin" && req.Role != "member" {
			fail(w, http.StatusBadRequest, "无效的角色")
			return
		}
		if user.ID == me.ID && req.Role != "admin" {
			fail(w, http.StatusBadRequest, "不能取消自己的管理员身份")
			return
		}
		updates["role"] = req.Role
	}
	if req.Nickname != "" {
		req.Nickname = trim(req.Nickname)
		if len([]rune(req.Nickname)) > 32 {
			fail(w, http.StatusBadRequest, "昵称不能超过 32 字")
			return
		}
		updates["nickname"] = req.Nickname
	}
	if req.Status != "" {
		if req.Status != "active" && req.Status != "banned" {
			fail(w, http.StatusBadRequest, "无效的状态")
			return
		}
		if user.ID == me.ID && req.Status != "active" {
			fail(w, http.StatusBadRequest, "不能禁用自己的账号")
			return
		}
		updates["status"] = req.Status
	}
	db.Model(&user).Updates(updates)
	ok(w, user)
}

func (s *Server) adminDeleteTopic(w http.ResponseWriter, r *http.Request) {
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的主题编号")
		return
	}
	db := s.DB()
	var topic store.Topic
	if err := db.Preload("Category").Preload("User").First(&topic, id).Error; err != nil || topic.Deleted {
		fail(w, http.StatusNotFound, "主题不存在")
		return
	}
	if err := s.removeTopic(&topic); err != nil {
		fail(w, http.StatusInternalServerError, "删除失败")
		return
	}
	s.audit(currentUser(r).ID, "topic.delete", "topic", topic.ID, topic.Title)
	ok(w, map[string]any{"deleted": true})
}

func (s *Server) adminDeletePost(w http.ResponseWriter, r *http.Request) {
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的回复编号")
		return
	}
	db := s.DB()
	var post store.Post
	if err := db.First(&post, id).Error; err != nil || post.Deleted {
		fail(w, http.StatusNotFound, "回复不存在")
		return
	}
	if err := s.removePost(&post); err != nil {
		fail(w, http.StatusInternalServerError, "删除失败")
		return
	}
	s.audit(currentUser(r).ID, "post.delete", "post", post.ID, "")
	ok(w, map[string]any{"deleted": true})
}
