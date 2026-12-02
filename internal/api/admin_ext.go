package api

import (
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/store"
)

func (s *Server) adminListTopics(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	page, size := pageParams(r)
	tx := db.Model(&store.Topic{})
	if q := trim(r.URL.Query().Get("q")); q != "" {
		like := "%" + q + "%"
		tx = tx.Where("title LIKE ? OR raw_body LIKE ?", like, like)
	}
	if cat := trim(r.URL.Query().Get("category")); cat != "" {
		tx = tx.Where("category_id = (SELECT id FROM categories WHERE slug = ?)", cat)
	}
	switch r.URL.Query().Get("status") {
	case "deleted":
		tx = tx.Where("deleted = ?", true)
	case "pinned":
		tx = tx.Where("(pin_scope <> ? OR pinned = ?) AND deleted = ?", store.PinNone, true, false)
	case "locked":
		tx = tx.Where("locked = ? AND deleted = ?", true, false)
	default:
		tx = tx.Where("deleted = ?", false)
	}
	var total int64
	tx.Count(&total)
	var topics []store.Topic
	tx.Preload("Category").Preload("User").Preload("Tags").
		Order("id desc").Offset((page - 1) * size).Limit(size).Find(&topics)
	ok(w, map[string]any{"items": topics, "total": total, "page": page, "size": size})
}

func (s *Server) adminUpdateTopic(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	id, valid := topicIDParam(r)
	if !valid {
		fail(w, http.StatusBadRequest, "无效的主题编号")
		return
	}
	var req struct {
		Pinned     *bool     `json:"pinned"`
		PinScope   *string   `json:"pinScope"`
		Locked     *bool     `json:"locked"`
		CategoryID *uint     `json:"categoryId"`
		Title      *string   `json:"title"`
		Body       *string   `json:"body"`
		Tags       *[]string `json:"tags"`
	}
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	db := s.DB()
	var topic store.Topic
	if err := db.First(&topic, id).Error; err != nil {
		fail(w, http.StatusNotFound, "主题不存在")
		return
	}
	updates := map[string]any{}
	if req.Pinned != nil || req.PinScope != nil {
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
		updates["locked"] = *req.Locked
	}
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
	if len(updates) > 0 {
		db.Model(&store.Topic{}).Where("id = ?", topic.ID).Updates(updates)
	}
	if req.Tags != nil {
		if err := s.syncTags(&topic, *req.Tags); err != nil {
			fail(w, http.StatusInternalServerError, "保存标签失败")
			return
		}
	}
	s.audit(u.ID, "topic.moderate", "topic", topic.ID, "管理操作")
	db.Preload("Category").Preload("User").Preload("Tags").First(&topic, topic.ID)
	ok(w, topic)
}

func (s *Server) adminListPosts(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	page, size := pageParams(r)
	tx := db.Model(&store.Post{})
	if q := trim(r.URL.Query().Get("q")); q != "" {
		like := "%" + q + "%"
		tx = tx.Where("raw_body LIKE ?", like)
	}
	if tid := trim(r.URL.Query().Get("topicId")); tid != "" {
		if id, valid := strconvUint(tid); valid {
			tx = tx.Where("topic_id = ?", id)
		}
	}
	if r.URL.Query().Get("status") == "deleted" {
		tx = tx.Where("deleted = ?", true)
	} else {
		tx = tx.Where("deleted = ?", false)
	}
	var total int64
	tx.Count(&total)
	var posts []store.Post
	tx.Preload("User").Order("id desc").Offset((page - 1) * size).Limit(size).Find(&posts)
	ok(w, map[string]any{"items": posts, "total": total, "page": page, "size": size})
}

func (s *Server) adminUpdatePost(w http.ResponseWriter, r *http.Request) {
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
	db.Model(&post).Updates(map[string]any{"raw_body": body, "body_html": s.renderBody(body), "updated_at": time.Now()})
	post.RawBody = body
	s.audit(u.ID, "post.update", "post", post.ID, "")
	ok(w, post)
}

func (s *Server) adminListReports(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	page, size := pageParams(r)
	tx := db.Model(&store.Report{})
	switch r.URL.Query().Get("status") {
	case "resolved", "dismissed":
		tx = tx.Where("status = ?", r.URL.Query().Get("status"))
	case "all":
	default:
		tx = tx.Where("status = ?", "open")
	}
	var total int64
	tx.Count(&total)
	var items []store.Report
	tx.Preload("Reporter").Order("id desc").Offset((page - 1) * size).Limit(size).Find(&items)
	ok(w, map[string]any{"items": items, "total": total, "page": page, "size": size})
}

func (s *Server) adminUpdateReport(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的举报编号")
		return
	}
	var req struct {
		Status string `json:"status"`
	}
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if req.Status != "open" && req.Status != "resolved" && req.Status != "dismissed" {
		fail(w, http.StatusBadRequest, "无效的状态")
		return
	}
	db := s.DB()
	var rep store.Report
	if err := db.First(&rep, id).Error; err != nil {
		fail(w, http.StatusNotFound, "举报不存在")
		return
	}
	db.Model(&rep).Update("status", req.Status)
	s.audit(u.ID, "report."+req.Status, rep.TargetType, rep.TargetID, "")
	ok(w, rep)
}

func (s *Server) adminAudit(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	page, size := pageParams(r)
	tx := db.Model(&store.AuditLog{})
	if action := strings.TrimSpace(r.URL.Query().Get("action")); action != "" && action != "all" {
		tx = tx.Where("action LIKE ?", action+"%")
	}
	if q := strings.TrimSpace(r.URL.Query().Get("q")); q != "" {
		like := "%" + q + "%"
		tx = tx.Where("action LIKE ? OR detail LIKE ? OR target_type LIKE ?", like, like, like)
	}
	var total int64
	tx.Count(&total)
	var items []store.AuditLog
	tx.Preload("Actor").Order("id desc").Offset((page - 1) * size).Limit(size).Find(&items)
	if items == nil {
		items = []store.AuditLog{}
	}
	ok(w, map[string]any{"items": items, "total": total, "page": page, "size": size})
}

func (s *Server) adminDeleteReport(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的举报编号")
		return
	}
	db := s.DB()
	var rep store.Report
	if err := db.First(&rep, id).Error; err != nil {
		fail(w, http.StatusNotFound, "举报不存在")
		return
	}
	if err := db.Delete(&rep).Error; err != nil {
		fail(w, http.StatusInternalServerError, "删除失败")
		return
	}
	s.audit(u.ID, "report.delete", rep.TargetType, rep.TargetID, "删除举报记录")
	ok(w, map[string]any{"deleted": true})
}

func (s *Server) adminResetPassword(w http.ResponseWriter, r *http.Request) {
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的用户编号")
		return
	}
	var req struct {
		Password string `json:"password"`
	}
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if len(req.Password) < 8 {
		fail(w, http.StatusBadRequest, "密码至少 8 位")
		return
	}
	db := s.DB()
	var user store.User
	if err := db.First(&user, id).Error; err != nil {
		fail(w, http.StatusNotFound, "用户不存在")
		return
	}
	hash, err := hashPassword(req.Password)
	if err != nil {
		fail(w, http.StatusInternalServerError, "重置失败")
		return
	}
	db.Model(&user).Update("password_hash", hash)
	db.Where("user_id = ?", user.ID).Delete(&store.Session{})
	s.audit(currentUser(r).ID, "user.reset_password", "user", user.ID, "")
	ok(w, map[string]any{"reset": true})
}

func hashPassword(p string) (string, error) {
	b, err := bcrypt.GenerateFromPassword([]byte(p), bcrypt.DefaultCost)
	return string(b), err
}

func normalizeDomain(v string) string {
	v = strings.TrimSpace(strings.TrimRight(v, "/"))
	if v == "" {
		return ""
	}
	low := strings.ToLower(v)
	if !strings.HasPrefix(low, "http://") && !strings.HasPrefix(low, "https://") {
		v = "https://" + v
		low = strings.ToLower(v)
	}
	if len(v) > 200 {
		return ""
	}
	rest := strings.TrimPrefix(strings.TrimPrefix(low, "https://"), "http://")
	if rest == "" || strings.ContainsAny(rest, " \t\r\n/?#") {
		return ""
	}
	return v
}
