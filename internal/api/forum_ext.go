package api

import (
	"net/http"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/store"
)

func (s *Server) updateTopic(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	id, valid := topicIDParam(r)
	if !valid {
		fail(w, http.StatusBadRequest, "无效的主题编号")
		return
	}
	var req struct {
		Title      *string   `json:"title"`
		Body       *string   `json:"body"`
		CategoryID *uint     `json:"categoryId"`
		Tags       *[]string `json:"tags"`
		Pinned     *bool     `json:"pinned"`
		PinScope   *string   `json:"pinScope"`
		Locked     *bool     `json:"locked"`
		Visibility *string   `json:"visibility"`
		PayCoins   *int      `json:"payCoins"`
	}
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	db := s.DB()
	var topic store.Topic
	if err := db.Preload("Category").Preload("User").Preload("Tags").First(&topic, id).Error; err != nil || topic.Deleted {
		fail(w, http.StatusNotFound, "主题不存在")
		return
	}
	isAuthor := topic.UserID == u.ID
	canManage := u.HasPermission(store.PermContent)
	if !isAuthor && !canManage {
		fail(w, http.StatusForbidden, "无权编辑该主题")
		return
	}
	updates := map[string]any{"updated_at": time.Now()}
	if req.Title != nil {
		title := trim(*req.Title)
		if l := len([]rune(title)); l < 2 || l > 120 {
			fail(w, http.StatusBadRequest, "标题需为 2-120 字")
			return
		}
		updates["title"] = title
	}
	if req.Body != nil {
		body := trim(*req.Body)
		if l := len([]rune(body)); l < 1 || l > 20000 {
			fail(w, http.StatusBadRequest, "正文需为 1-20000 字")
			return
		}
		updates["raw_body"] = body
		updates["body_html"] = s.renderBody(body)
	}
	if req.Title != nil || req.Body != nil {
		title := topic.Title
		if req.Title != nil {
			title = trim(*req.Title)
		}
		body := topic.RawBody
		if req.Body != nil {
			body = trim(*req.Body)
		}
		if !s.moderateContent(w, r, "topic", title, body) {
			return
		}
	}
	if req.Visibility != nil {
		updates["visibility"] = normalizeVisibility(*req.Visibility)
	}
	if req.PayCoins != nil {
		payCoins := *req.PayCoins
		if payCoins < 0 || payCoins > 1000000 {
			fail(w, http.StatusBadRequest, "付费金额需为 0-1000000")
			return
		}
		if payCoins > 0 && !paywallEnabled(db) {
			fail(w, http.StatusBadRequest, "站点已关闭付费可见功能")
			return
		}
		updates["pay_coins"] = payCoins
	}
	if req.Pinned != nil || req.PinScope != nil {
		if !canManage {
			fail(w, http.StatusForbidden, "需要内容管理权限才能置顶")
			return
		}
		scope := store.PinNone
		if req.Pinned != nil && *req.Pinned {
			scope = store.PinGlobal
		}
		if req.PinScope != nil {
			scope = store.NormalizePinScope(*req.PinScope)
		}
		updates["pin_scope"] = scope
		updates["pinned"] = scope != store.PinNone
	}
	if req.Locked != nil {
		if !isAuthor && !canManage {
			fail(w, http.StatusForbidden, "需要作者或内容管理权限才能锁定")
			return
		}
		updates["locked"] = *req.Locked
	}
	if req.CategoryID != nil && *req.CategoryID != topic.CategoryID {
		var cat store.Category
		if err := db.First(&cat, *req.CategoryID).Error; err != nil {
			fail(w, http.StatusBadRequest, "版块不存在")
			return
		}
		err := db.Transaction(func(tx *gorm.DB) error {
			res := tx.Model(&store.Topic{}).Where("id = ?", topic.ID).Update("category_id", cat.ID)
			if res.Error != nil {
				return res.Error
			}
			if res.RowsAffected == 0 {
				return gorm.ErrRecordNotFound
			}
			if err := tx.Model(&store.Category{}).Where("id = ?", topic.CategoryID).
				UpdateColumn("topic_count", gorm.Expr("CASE WHEN topic_count > 0 THEN topic_count - 1 ELSE 0 END")).Error; err != nil {
				return err
			}
			return tx.Model(&store.Category{}).Where("id = ?", cat.ID).
				UpdateColumn("topic_count", gorm.Expr("topic_count + 1")).Error
		})
		if err != nil {
			fail(w, http.StatusInternalServerError, "移动版块失败")
			return
		}
	}
	if err := db.Model(&store.Topic{}).Where("id = ?", topic.ID).Updates(updates).Error; err != nil {
		fail(w, http.StatusInternalServerError, "保存失败")
		return
	}
	if req.Tags != nil {
		if err := s.syncTags(&topic, *req.Tags); err != nil {
			fail(w, http.StatusInternalServerError, "保存标签失败")
			return
		}
	}
	if canManage && !isAuthor {
		s.audit(u.ID, "topic.update", "topic", topic.ID, topic.Title)
	}
	db.Preload("Category").Preload("User").Preload("Tags").First(&topic, topic.ID)
	ftsIndex(db, topic.ID, topic.Title, topic.RawBody)
	s.bumpFeed()
	s.invalidateSite()
	ok(w, topic)
}

func (s *Server) deleteTopic(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	id, valid := topicIDParam(r)
	if !valid {
		fail(w, http.StatusBadRequest, "无效的主题编号")
		return
	}
	db := s.DB()
	var topic store.Topic
	if err := db.First(&topic, id).Error; err != nil || topic.Deleted {
		fail(w, http.StatusNotFound, "主题不存在")
		return
	}
	canManage := u.HasPermission(store.PermContent)
	if topic.UserID != u.ID && !canManage {
		fail(w, http.StatusForbidden, "无权删除该主题")
		return
	}
	if err := s.removeTopic(&topic); err != nil {
		fail(w, http.StatusInternalServerError, "删除失败")
		return
	}
	if canManage && topic.UserID != u.ID {
		s.audit(u.ID, "topic.delete", "topic", topic.ID, topic.Title)
	}
	ok(w, map[string]any{"deleted": true})
}

func (s *Server) removeTopic(topic *store.Topic) error {
	ftsDelete(s.DB(), topic.ID)
	return s.DB().Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(topic).Update("deleted", true).Error; err != nil {
			return err
		}
		if err := tx.Model(&store.Category{}).Where("id = ?", topic.CategoryID).
			UpdateColumn("topic_count", gorm.Expr("CASE WHEN topic_count > 0 THEN topic_count - 1 ELSE 0 END")).Error; err != nil {
			return err
		}
		return tx.Model(&store.User{}).Where("id = ?", topic.UserID).
			UpdateColumn("topic_count", gorm.Expr("CASE WHEN topic_count > 0 THEN topic_count - 1 ELSE 0 END")).Error
	})
}

func (s *Server) updatePost(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的回复编号")
		return
	}
	var req struct {
		Body string `json:"body"`
	}
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	body := trim(req.Body)
	if l := len([]rune(body)); l < 1 || l > 20000 {
		fail(w, http.StatusBadRequest, "回复内容需为 1-20000 字")
		return
	}
	db := s.DB()
	var post store.Post
	if err := db.First(&post, id).Error; err != nil || post.Deleted {
		fail(w, http.StatusNotFound, "回复不存在")
		return
	}
	canManage := u.HasPermission(store.PermContent)
	if post.UserID != u.ID && !canManage {
		fail(w, http.StatusForbidden, "无权编辑该回复")
		return
	}
	if !s.moderateContent(w, r, "post", body) {
		return
	}
	db.Model(&post).Updates(map[string]any{
		"raw_body":   body,
		"body_html":  s.renderBody(body),
		"updated_at": time.Now(),
	})
	post.RawBody = body
	post.BodyHTML = s.renderBody(body)
	if canManage && post.UserID != u.ID {
		s.audit(u.ID, "post.update", "post", post.ID, "")
	}
	ok(w, post)
}

func (s *Server) deletePost(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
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
	canManage := u.HasPermission(store.PermContent)
	if post.UserID != u.ID && !canManage {
		fail(w, http.StatusForbidden, "无权删除该回复")
		return
	}
	if err := s.removePost(&post); err != nil {
		fail(w, http.StatusInternalServerError, "删除失败")
		return
	}
	if canManage && post.UserID != u.ID {
		s.audit(u.ID, "post.delete", "post", post.ID, "")
	}
	ok(w, map[string]any{"deleted": true})
}

func (s *Server) removePost(post *store.Post) error {
	return s.DB().Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(post).Update("deleted", true).Error; err != nil {
			return err
		}
		if err := tx.Model(&store.Post{}).Where("parent_id = ? AND deleted = ?", post.ID, false).
			Update("parent_id", 0).Error; err != nil {
			return err
		}
		if err := tx.Model(&store.Topic{}).Where("id = ?", post.TopicID).
			UpdateColumn("reply_count", gorm.Expr("CASE WHEN reply_count > 0 THEN reply_count - 1 ELSE 0 END")).Error; err != nil {
			return err
		}
		return tx.Model(&store.User{}).Where("id = ?", post.UserID).
			UpdateColumn("post_count", gorm.Expr("CASE WHEN post_count > 0 THEN post_count - 1 ELSE 0 END")).Error
	})
}

func (s *Server) toggleBookmark(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	id, valid := topicIDParam(r)
	if !valid {
		fail(w, http.StatusBadRequest, "无效的主题编号")
		return
	}
	db := s.DB()
	var topic store.Topic
	if err := db.First(&topic, id).Error; err != nil || topic.Deleted {
		fail(w, http.StatusNotFound, "主题不存在")
		return
	}
	var b store.Bookmark
	err := db.First(&b, "user_id = ? AND topic_id = ?", u.ID, topic.ID).Error
	if err == nil {
		db.Delete(&b)
		ok(w, map[string]any{"bookmarked": false})
		return
	}
	db.Create(&store.Bookmark{UserID: u.ID, TopicID: topic.ID, CreatedAt: time.Now()})
	ok(w, map[string]any{"bookmarked": true})
}

func (s *Server) myBookmarks(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	page, size := pageParams(r)
	db := s.DB()
	var total int64
	db.Model(&store.Bookmark{}).Where("user_id = ?", u.ID).Count(&total)
	var marks []store.Bookmark
	db.Where("user_id = ?", u.ID).Order("id desc").Offset((page - 1) * size).Limit(size).Find(&marks)
	items := make([]store.Topic, 0, len(marks))
	for _, m := range marks {
		var t store.Topic
		if err := db.Preload("Category").Preload("User").Preload("Tags").First(&t, m.TopicID).Error; err == nil && !t.Deleted {
			trimTopicForList(&t, true)
			items = append(items, t)
		}
	}
	ok(w, map[string]any{"items": items, "total": total, "page": page, "size": size})
}

func (s *Server) listUserTopics(w http.ResponseWriter, r *http.Request) {
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的用户编号")
		return
	}
	page, size := pageParams(r)
	db := s.DB()
	tx := db.Model(&store.Topic{}).Where("user_id = ? AND deleted = ?", id, false)
	var total int64
	tx.Count(&total)
	var topics []store.Topic
	tx.Preload("Category").Preload("User").Preload("Tags").
		Order("last_post_at desc").Offset((page - 1) * size).Limit(size).Find(&topics)
	for i := range topics {
		trimTopicForList(&topics[i], true)
	}
	ok(w, map[string]any{"items": topics, "total": total, "page": page, "size": size})
}

func (s *Server) listTags(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	type row struct {
		ID    uint   `json:"id"`
		Name  string `json:"name"`
		Slug  string `json:"slug"`
		Count int64  `json:"count"`
	}
	var rows []row
	db.Table("tags").
		Select("tags.id, tags.name, tags.slug, COUNT(topics.id) AS count").
		Joins("LEFT JOIN topic_tags ON topic_tags.tag_id = tags.id").
		Joins("LEFT JOIN topics ON topics.id = topic_tags.topic_id AND topics.deleted = ?", false).
		Group("tags.id, tags.name, tags.slug").
		Order("count desc, tags.name asc").
		Scan(&rows)
	if rows == nil {
		rows = []row{}
	}
	ok(w, map[string]any{"items": rows})
}

func (s *Server) listNotifications(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	page, size := pageParams(r)
	db := s.DB()
	tx := db.Model(&store.Notification{}).Where("user_id = ?", u.ID)
	if r.URL.Query().Get("unread") == "true" {
		tx = tx.Where("read = ?", false)
	}
	var total int64
	tx.Count(&total)
	var items []store.Notification
	tx.Preload("Actor").Preload("Topic").
		Order("id desc").Offset((page - 1) * size).Limit(size).Find(&items)
	if items == nil {
		items = []store.Notification{}
	}
	var unread int64
	db.Model(&store.Notification{}).Where("user_id = ? AND read = ?", u.ID, false).Count(&unread)
	ok(w, map[string]any{"items": items, "total": total, "unread": unread, "page": page, "size": size})
}

func (s *Server) unreadCount(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	var n int64
	s.DB().Model(&store.Notification{}).Where("user_id = ? AND read = ?", u.ID, false).Count(&n)
	ok(w, map[string]any{"unread": n})
}

func (s *Server) readNotifications(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	var req struct {
		IDs []uint `json:"ids"`
		All bool   `json:"all"`
	}
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	tx := s.DB().Model(&store.Notification{}).Where("user_id = ?", u.ID)
	if !req.All {
		if len(req.IDs) == 0 {
			ok(w, map[string]any{"updated": 0})
			return
		}
		tx = tx.Where("id IN ?", req.IDs)
	}
	res := tx.Update("read", true)
	ok(w, map[string]any{"updated": res.RowsAffected})
}

func (s *Server) createReport(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	var req struct {
		TargetType string `json:"targetType"`
		TargetID   uint   `json:"targetId"`
		Reason     string `json:"reason"`
	}
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	req.Reason = trim(req.Reason)
	if req.TargetType != "topic" && req.TargetType != "post" {
		fail(w, http.StatusBadRequest, "无效的举报对象")
		return
	}
	if l := len([]rune(req.Reason)); l < 2 || l > 500 {
		fail(w, http.StatusBadRequest, "举报原因需为 2-500 字")
		return
	}
	db := s.DB()
	exists := int64(0)
	if req.TargetType == "topic" {
		db.Model(&store.Topic{}).Where("id = ? AND deleted = ?", req.TargetID, false).Count(&exists)
	} else {
		db.Model(&store.Post{}).Where("id = ? AND deleted = ?", req.TargetID, false).Count(&exists)
	}
	if exists == 0 {
		fail(w, http.StatusNotFound, "举报对象不存在")
		return
	}
	rep := store.Report{ReporterID: u.ID, TargetType: req.TargetType, TargetID: req.TargetID, Reason: req.Reason, Status: "open", CreatedAt: time.Now()}
	if err := db.Create(&rep).Error; err != nil {
		fail(w, http.StatusInternalServerError, "提交失败")
		return
	}
	ok(w, rep)
}

func (s *Server) syncTags(topic *store.Topic, names []string) error {
	db := s.DB()
	seen := map[string]bool{}
	tags := make([]store.Tag, 0, len(names))
	for _, raw := range names {
		name := strings.TrimSpace(strings.TrimPrefix(raw, "#"))
		if name == "" {
			continue
		}
		slug := tagSlug(name)
		if slug == "" || seen[slug] {
			continue
		}
		if utf8.RuneCountInString(name) > 16 {
			name = string([]rune(name)[:16])
		}
		seen[slug] = true
		var tag store.Tag
		if err := db.Where("slug = ?", slug).First(&tag).Error; err != nil {
			tag = store.Tag{Name: name, Slug: slug, CreatedAt: time.Now()}
			if err := db.Create(&tag).Error; err != nil {
				if retry := db.Where("slug = ?", slug).First(&tag).Error; retry != nil {
					return err
				}
			}
		}
		if len(tags) == 5 {
			break
		}
		tags = append(tags, tag)
	}
	return db.Model(topic).Association("Tags").Replace(tags)
}

func tagSlug(name string) string {
	name = strings.ToLower(strings.TrimSpace(name))
	var b strings.Builder
	dash := false
	for _, r := range name {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			b.WriteRune(r)
			dash = false
		} else if !dash && b.Len() > 0 {
			b.WriteByte('-')
			dash = true
		}
		if b.Len() >= 32 {
			break
		}
	}
	return strings.Trim(b.String(), "-")
}

func (s *Server) notify(base string, userID, actorID uint, typ string, topicID, postID uint) {
	if userID == 0 || userID == actorID {
		return
	}
	var topicRef *uint
	if topicID != 0 {
		topicRef = &topicID
	}
	s.DB().Create(&store.Notification{
		UserID: userID, ActorID: actorID, Type: typ,
		TopicID: topicRef, PostID: postID, CreatedAt: time.Now(),
	})
	s.sendNotificationMail(base, userID, actorID, typ, topicID, postID)
}

func (s *Server) audit(actorID uint, action, targetType string, targetID uint, detail string) {
	s.DB().Create(&store.AuditLog{
		ActorID: store.PtrUint(actorID), Action: action, TargetType: targetType,
		TargetID: targetID, Detail: detail, CreatedAt: time.Now(),
	})
}

// clearNotifications 清空当前用户的通知。通知属于用户私域数据，
// 按 user_id 限定范围，避免误删其他人的记录。
func (s *Server) clearNotifications(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	res := s.DB().Where("user_id = ?", u.ID).Delete(&store.Notification{})
	if res.Error != nil {
		fail(w, http.StatusInternalServerError, "清空通知失败")
		return
	}
	ok(w, map[string]any{"deleted": res.RowsAffected})
}
