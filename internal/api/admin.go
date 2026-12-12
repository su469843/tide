package api

import (
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"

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
		"name":                store.GetSetting(db, "site.name", s.cfg.SiteName),
		"tagline":             store.GetSetting(db, "site.tagline", s.cfg.Tagline),
		"domain":              store.GetSetting(db, "site.domain", ""),
		"avatarMode":          store.GetSetting(db, "site.avatar_mode", "cartoon"),
		"avatarCustom":        store.GetSetting(db, "site.avatar_custom", ""),
		"registrationOpen":    store.GetSetting(db, "site.registration_open", "true") == "true",
		"seoTitle":            store.GetSetting(db, "site.seo_title", ""),
		"seoDescription":      store.GetSetting(db, "site.seo_description", ""),
		"seoKeywords":         store.GetSetting(db, "site.seo_keywords", ""),
		"seoImage":            store.GetSetting(db, "site.seo_image", ""),
		"seoTwitter":          store.GetSetting(db, "site.seo_twitter", ""),
		"seoGoogleVerify":     store.GetSetting(db, "site.seo_google_verify", ""),
		"seoBingVerify":       store.GetSetting(db, "site.seo_bing_verify", ""),
		"seoNoindex":          store.GetSetting(db, "site.seo_noindex", "false") == "true",
		"maintenance":         store.GetSetting(db, "site.maintenance", "false") == "true",
		"deletionOpen":        store.GetSetting(db, "account.deletion_open", "false") == "true",
		"timezone":            store.GetSetting(db, "site.timezone", "Asia/Shanghai"),
		"bannedIps":           store.GetSetting(db, "security.banned_ips", ""),
		"blockedEmailDomains": store.GetSetting(db, "security.blocked_email_domains", ""),
		"retentionDays":       store.GetSetting(db, "data.retention_days", "0"),
		"auditRetentionDays":  store.GetSetting(db, "data.audit_retention_days", "365"),
		"uploads":             readUploadSettings(db),
		"visibility":          readContentVisibility(db),
		"permalink":           readPermalink(db),
		"smtp":                publicSMTP(db),
		"emailAuth":           readEmailAuthSettings(db),
	})
}

type settingsReq struct {
	Name                string             `json:"name"`
	Tagline             string             `json:"tagline"`
	Domain              string             `json:"domain"`
	AvatarMode          string             `json:"avatarMode"`
	AvatarCustom        string             `json:"avatarCustom"`
	RegistrationOpen    bool               `json:"registrationOpen"`
	SeoTitle            string             `json:"seoTitle"`
	SeoDescription      string             `json:"seoDescription"`
	SeoKeywords         string             `json:"seoKeywords"`
	SeoImage            string             `json:"seoImage"`
	SeoTwitter          string             `json:"seoTwitter"`
	SeoGoogleVerify     string             `json:"seoGoogleVerify"`
	SeoBingVerify       string             `json:"seoBingVerify"`
	SeoNoindex          bool               `json:"seoNoindex"`
	Visibility          string             `json:"visibility"`
	Permalink           string             `json:"permalink"`
	Maintenance         bool               `json:"maintenance"`
	DeletionOpen        bool               `json:"deletionOpen"`
	Timezone            string             `json:"timezone"`
	BannedIps           string             `json:"bannedIps"`
	BlockedEmailDomains string             `json:"blockedEmailDomains"`
	RetentionDays       string             `json:"retentionDays"`
	AuditRetentionDays  string             `json:"auditRetentionDays"`
	Uploads             uploadSettings     `json:"uploads"`
	SMTP                smtpSettings       `json:"smtp"`
	EmailAuth           *emailAuthSettings `json:"emailAuth"`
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
	smtpCfg, err := validateSMTP(req.SMTP)
	if err != nil {
		fail(w, http.StatusBadRequest, err.Error())
		return
	}
	if smtpCfg.Password == "" {
		smtpCfg.Password = store.GetSetting(s.DB(), "mail.password", "")
	}
	emailAuth := readEmailAuthSettings(s.DB())
	if req.EmailAuth != nil {
		emailAuth = *req.EmailAuth
	}
	if (emailAuth.RegistrationVerification || emailAuth.PasswordReset) && (!smtpCfg.Enabled || smtpCfg.Host == "") {
		fail(w, http.StatusBadRequest, "启用邮箱验证或密码找回前请先配置并启用 SMTP")
		return
	}
	if (emailAuth.RegistrationVerification || emailAuth.PasswordReset) && !strings.HasPrefix(strings.ToLower(domain), "https://") {
		fail(w, http.StatusBadRequest, "启用邮箱验证或密码找回前请先配置 HTTPS 站点域名")
		return
	}
	visibility := normalizeVisibility(req.Visibility)
	permalink := normalizePermalink(req.Permalink)
	if req.Uploads.Global.MaxMB > 0 || len(req.Uploads.Global.Types) > 0 {
		global := uploadLimits{
			MaxMB: uploadMax(strconv.Itoa(req.Uploads.Global.MaxMB)),
			Types: normalizeUploadTypes(req.Uploads.Global.Types),
		}
		if req.Uploads.Global.MaxMB < 1 || req.Uploads.Global.MaxMB > 50 {
			fail(w, http.StatusBadRequest, "全局附件大小需为 1-50MB")
			return
		}
		post := uploadLimits{MaxMB: uploadMax(strconv.Itoa(req.Uploads.Post.MaxMB)), Types: normalizeUploadTypes(req.Uploads.Post.Types)}
		reply := uploadLimits{MaxMB: uploadMax(strconv.Itoa(req.Uploads.Reply.MaxMB)), Types: normalizeUploadTypes(req.Uploads.Reply.Types)}
		if !req.Uploads.PostInherit && (req.Uploads.Post.MaxMB < 1 || req.Uploads.Post.MaxMB > global.MaxMB) {
			fail(w, http.StatusBadRequest, "发帖附件大小不能超过全局上限")
			return
		}
		if !req.Uploads.ReplyInherit && (req.Uploads.Reply.MaxMB < 1 || req.Uploads.Reply.MaxMB > global.MaxMB) {
			fail(w, http.StatusBadRequest, "回复附件大小不能超过全局上限")
			return
		}
		// Keep explicit overrides inside the global ceiling so the two layers never conflict.
		post.MaxMB = minInt(post.MaxMB, global.MaxMB)
		reply.MaxMB = minInt(reply.MaxMB, global.MaxMB)
		post.Types = intersectUploadTypes(global.Types, post.Types)
		reply.Types = intersectUploadTypes(global.Types, reply.Types)
		db := s.DB()
		store.SetSetting(db, "upload.max_mb", strconv.Itoa(global.MaxMB))
		store.SetSetting(db, "upload.types", uploadTypesText(global.Types))
		store.SetSetting(db, "upload.post_inherit", boolStr(req.Uploads.PostInherit))
		store.SetSetting(db, "upload.post_max_mb", strconv.Itoa(post.MaxMB))
		store.SetSetting(db, "upload.post_types", uploadTypesText(post.Types))
		store.SetSetting(db, "upload.reply_inherit", boolStr(req.Uploads.ReplyInherit))
		store.SetSetting(db, "upload.reply_max_mb", strconv.Itoa(reply.MaxMB))
		store.SetSetting(db, "upload.reply_types", uploadTypesText(reply.Types))
	}
	db := s.DB()
	store.SetSetting(db, "site.name", req.Name)
	store.SetSetting(db, "site.tagline", req.Tagline)
	store.SetSetting(db, "site.domain", domain)
	store.SetSetting(db, "site.avatar_mode", avatarMode)
	store.SetSetting(db, "site.avatar_custom", avatarCustom)
	store.SetSetting(db, "site.registration_open", boolStr(req.RegistrationOpen))
	store.SetSetting(db, "site.maintenance", boolStr(req.Maintenance))
	store.SetSetting(db, "account.deletion_open", boolStr(req.DeletionOpen))
	if req.Timezone != "" {
		store.SetSetting(db, "site.timezone", strings.TrimSpace(req.Timezone))
	}
	store.SetSetting(db, "security.banned_ips", strings.TrimSpace(req.BannedIps))
	store.SetSetting(db, "security.blocked_email_domains", strings.ToLower(strings.TrimSpace(req.BlockedEmailDomains)))
	store.SetSetting(db, "data.retention_days", normalizeRetention(req.RetentionDays, "0"))
	store.SetSetting(db, "data.audit_retention_days", normalizeRetention(req.AuditRetentionDays, "365"))
	store.SetSetting(db, "site.seo_title", seoTitle)
	store.SetSetting(db, "site.seo_description", seoDesc)
	store.SetSetting(db, "site.seo_keywords", seoKeywords)
	store.SetSetting(db, "site.seo_image", seoImage)
	store.SetSetting(db, "site.seo_twitter", seoTwitter)
	store.SetSetting(db, "site.seo_google_verify", googleVerify)
	store.SetSetting(db, "site.seo_bing_verify", bingVerify)
	store.SetSetting(db, "site.seo_noindex", boolStr(req.SeoNoindex))
	store.SetSetting(db, "content.visibility", visibility)
	store.SetSetting(db, "site.permalink", permalink)
	saveSMTPSettings(db, smtpCfg)
	saveEmailAuthSettings(db, emailAuth)
	s.cfg.SiteName = req.Name
	s.cfg.Tagline = req.Tagline
	_ = s.cfg.Save()
	s.invalidateSite()
	ok(w, map[string]any{"saved": true})
}

var slugRe = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{1,31}$`)

type categoryReq struct {
	Name        string `json:"name"`
	Slug        string `json:"slug"`
	Description string `json:"description"`
	Color       string `json:"color"`
	Icon        string `json:"icon"`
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
	icon, okIcon := normalizeCategoryIcon(req.Icon)
	if !okIcon {
		fail(w, http.StatusBadRequest, "版块图标需为图片地址或 1-8 个字符的表情/文字")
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
		Icon:        icon,
		Position:    req.Position,
	}
	if err := db.Create(&cat).Error; err != nil {
		fail(w, http.StatusInternalServerError, "创建失败")
		return
	}
	s.invalidateSite()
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
	icon, okIcon := normalizeCategoryIcon(req.Icon)
	if !okIcon {
		fail(w, http.StatusBadRequest, "版块图标需为图片地址或 1-8 个字符的表情/文字")
		return
	}
	updates["icon"] = icon
	updates["position"] = req.Position
	db.Model(&cat).Updates(updates)
	s.invalidateSite()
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
	s.invalidateSite()
	ok(w, map[string]any{"deleted": true})
}

type adminUserRow struct {
	store.User
	Username string `json:"username"`
	Email    string `json:"email"`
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
	switch strings.ToLower(trim(r.URL.Query().Get("status"))) {
	case "active":
		tx = tx.Where("status = ?", "active")
	case "inactive":
		tx = tx.Where("status <> ?", "active")
	}
	if raw := trim(r.URL.Query().Get("groupId")); raw != "" {
		if gid, err := strconv.Atoi(raw); err == nil && gid > 0 {
			tx = tx.Where("group_id = ?", gid)
		}
	}
	// 成员列表默认按注册顺序；newest 让管理员先看到新成员，active 看最近活跃。
	order := "id asc"
	switch strings.ToLower(trim(r.URL.Query().Get("sort"))) {
	case "newest":
		order = "id desc"
	case "active":
		order = "last_seen_at desc"
	}
	var total int64
	tx.Count(&total)
	var users []store.User
	tx.Preload("Group").Order(order).Offset((page - 1) * size).Limit(size).Find(&users)
	rows := make([]adminUserRow, 0, len(users))
	for i := range users {
		users[i].Hydrate()
		rows = append(rows, adminUserRow{User: users[i], Username: users[i].Username, Email: users[i].Email})
	}
	ok(w, map[string]any{"items": rows, "total": total})
}

type adminCreateUserReq struct {
	Username string `json:"username"`
	Nickname string `json:"nickname"`
	Email    string `json:"email"`
	Password string `json:"password"`
	QQ       string `json:"qq"`
	GroupID  uint   `json:"groupId"`
}

func (s *Server) adminCreateUser(w http.ResponseWriter, r *http.Request) {
	me := currentUser(r)
	var req adminCreateUserReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	req.Username = trim(req.Username)
	req.Nickname = trim(req.Nickname)
	req.Email = strings.ToLower(trim(req.Email))
	req.QQ = strings.TrimSpace(req.QQ)
	if !usernameRe.MatchString(req.Username) {
		fail(w, http.StatusBadRequest, "用户名需为 2-24 位中英文、数字、下划线或短横线")
		return
	}
	if len([]rune(req.Nickname)) > 32 {
		fail(w, http.StatusBadRequest, "昵称不能超过 32 字")
		return
	}
	if !emailRe.MatchString(req.Email) {
		fail(w, http.StatusBadRequest, "邮箱格式不正确")
		return
	}
	if len(req.Password) < 8 {
		fail(w, http.StatusBadRequest, "密码至少 8 位")
		return
	}
	if req.QQ != "" && !qqRe.MatchString(req.QQ) {
		fail(w, http.StatusBadRequest, "QQ 号格式不正确")
		return
	}
	db := s.DB()
	var exists int64
	db.Model(&store.User{}).Where("username = ?", req.Username).Count(&exists)
	if exists > 0 {
		fail(w, http.StatusConflict, "用户名已被占用")
		return
	}
	db.Model(&store.User{}).Where("email = ?", req.Email).Count(&exists)
	if exists > 0 {
		fail(w, http.StatusConflict, "邮箱已被注册")
		return
	}
	var group store.UserGroup
	if req.GroupID > 0 {
		if err := db.First(&group, req.GroupID).Error; err != nil {
			fail(w, http.StatusBadRequest, "用户组不存在")
			return
		}
	} else if db.Where("is_default = ?", true).Order("position asc").First(&group).Error != nil {
		db.Where("slug = ?", "member").First(&group)
	}
	if group.ID == 0 {
		fail(w, http.StatusBadRequest, "请选择用户组")
		return
	}
	if group.Has(store.PermAdminAccess) && !me.HasPermission(store.PermAll) {
		fail(w, http.StatusForbidden, "无权创建管理员组成员")
		return
	}
	hash, err := hashPassword(req.Password)
	if err != nil {
		fail(w, http.StatusInternalServerError, "创建失败")
		return
	}
	role := "member"
	if group.Slug == "admin" {
		role = "admin"
	}
	mode := store.GetSetting(db, "site.avatar_mode", "cartoon")
	custom := store.GetSetting(db, "site.avatar_custom", "")
	now := time.Now()
	user := store.User{
		Username:     req.Username,
		Nickname:     req.Nickname,
		Email:        req.Email,
		QQ:           req.QQ,
		PasswordHash: hash,
		Role:         role,
		GroupID:      group.ID,
		Avatar:       resolveAvatar(mode, req.Email, req.QQ, custom, req.Email+req.Username),
		Status:       "active",
		CreatedAt:    now,
		LastSeenAt:   now,
	}
	if err := db.Create(&user).Error; err != nil {
		fail(w, http.StatusInternalServerError, "创建失败")
		return
	}
	if user.Nickname == "" {
		user.Nickname = "用户" + strconv.Itoa(int(user.ID))
		db.Model(&user).Update("nickname", user.Nickname)
	}
	user.Group = &group
	user.Hydrate()
	s.audit(me.ID, "user.create", "user", user.ID, user.Username)
	ok(w, user)
}

func (s *Server) adminDeleteUser(w http.ResponseWriter, r *http.Request) {
	me := currentUser(r)
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的用户编号")
		return
	}
	if id == me.ID {
		fail(w, http.StatusBadRequest, "不能删除自己的账号")
		return
	}
	db := s.DB()
	var user store.User
	if err := db.Preload("Group").First(&user, id).Error; err != nil {
		fail(w, http.StatusNotFound, "用户不存在")
		return
	}
	if user.Role == "admin" || (user.Group != nil && user.Group.Has(store.PermAdminAccess)) {
		var admins int64
		db.Model(&store.User{}).Where("role = ?", "admin").Count(&admins)
		if admins <= 1 {
			fail(w, http.StatusBadRequest, "至少需要保留一名管理员")
			return
		}
	}
	err := db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("user_id = ?", user.ID).Delete(&store.Session{}).Error; err != nil {
			return err
		}
		if err := tx.Where("user_id = ?", user.ID).Delete(&store.Bookmark{}).Error; err != nil {
			return err
		}
		if err := tx.Where("user_id = ? OR actor_id = ?", user.ID, user.ID).Delete(&store.Notification{}).Error; err != nil {
			return err
		}
		if err := tx.Where("user_id = ?", user.ID).Delete(&store.Reaction{}).Error; err != nil {
			return err
		}
		if err := tx.Where("reporter_id = ?", user.ID).Delete(&store.Report{}).Error; err != nil {
			return err
		}
		return tx.Delete(&user).Error
	})
	if err != nil {
		fail(w, http.StatusInternalServerError, "删除失败")
		return
	}
	s.audit(me.ID, "user.delete", "user", user.ID, user.Username)
	ok(w, map[string]any{"deleted": true})
}

type adminUserReq struct {
	Role     string `json:"role"`
	GroupID  *uint  `json:"groupId"`
	Status   string `json:"status"`
	Nickname string `json:"nickname"`
	Email    string `json:"email"`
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
	emailChanged := false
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
		if group.Has(store.PermAdminAccess) && !me.HasPermission(store.PermAll) {
			fail(w, http.StatusForbidden, "无权授予管理员组成员")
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
		if req.Role == "admin" && !me.HasPermission(store.PermAll) {
			fail(w, http.StatusForbidden, "无权授予管理员身份")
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
	if email := strings.ToLower(trim(req.Email)); email != "" && email != strings.ToLower(user.Email) {
		if !emailRe.MatchString(email) {
			fail(w, http.StatusBadRequest, "邮箱格式不正确")
			return
		}
		var exists int64
		db.Model(&store.User{}).Where("email = ? AND id <> ?", email, user.ID).Count(&exists)
		if exists > 0 {
			fail(w, http.StatusConflict, "邮箱已被占用")
			return
		}
		updates["email"] = email
		updates["email_verified"] = false
		emailChanged = true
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
	if err := db.Transaction(func(tx *gorm.DB) error {
		if len(updates) > 0 {
			if err := tx.Model(&user).Updates(updates).Error; err != nil {
				return err
			}
		}
		if emailChanged {
			return tx.Where("user_id = ?", user.ID).Delete(&store.EmailToken{}).Error
		}
		return nil
	}); err != nil {
		fail(w, http.StatusInternalServerError, "用户更新失败")
		return
	}
	if emailChanged {
		user.Email = updates["email"].(string)
		user.EmailVerified = false
	}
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
