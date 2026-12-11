package api

import (
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/store"
)

type adminTagRow struct {
	ID         uint      `json:"id"`
	Name       string    `json:"name"`
	Slug       string    `json:"slug"`
	TopicCount int64     `json:"topicCount"`
	CreatedAt  time.Time `json:"createdAt"`
}

func (s *Server) adminTags(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	q := trim(r.URL.Query().Get("q"))
	page, size := pageParams(r)
	build := func() *gorm.DB {
		tx := db.Table("tags")
		if q != "" {
			tx = tx.Where("name LIKE ? OR slug LIKE ?", "%"+q+"%", "%"+q+"%")
		}
		return tx
	}
	var total int64
	build().Count(&total)
	var tags []adminTagRow
	build().
		Select("tags.id, tags.name, tags.slug, tags.created_at, (SELECT COUNT(*) FROM topic_tags WHERE topic_tags.tag_id = tags.id) AS topic_count").
		Order("name asc").Offset((page - 1) * size).Limit(size).Scan(&tags)
	if tags == nil {
		tags = []adminTagRow{}
	}
	ok(w, map[string]any{"items": tags, "total": total, "page": page, "size": size})
}

type tagReq struct {
	Name string `json:"name"`
}

func (s *Server) createTag(w http.ResponseWriter, r *http.Request) {
	var req tagReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	name := trim(req.Name)
	if l := len([]rune(name)); l < 1 || l > 20 {
		fail(w, http.StatusBadRequest, "标签名称需为 1-20 字")
		return
	}
	slug := tagSlug(name)
	if slug == "" {
		fail(w, http.StatusBadRequest, "标签名称需包含文字或数字")
		return
	}
	db := s.DB()
	var count int64
	db.Model(&store.Tag{}).Where("name = ? OR slug = ?", name, slug).Count(&count)
	if count > 0 {
		fail(w, http.StatusConflict, "已存在同名标签")
		return
	}
	tag := store.Tag{Name: name, Slug: slug, CreatedAt: time.Now()}
	if err := db.Create(&tag).Error; err != nil {
		fail(w, http.StatusInternalServerError, "创建失败")
		return
	}
	s.audit(currentUser(r).ID, "tag.create", "tag", tag.ID, tag.Name)
	ok(w, tag)
}

func (s *Server) updateTag(w http.ResponseWriter, r *http.Request) {
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的标签编号")
		return
	}
	var req tagReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	name := trim(req.Name)
	if l := len([]rune(name)); l < 1 || l > 20 {
		fail(w, http.StatusBadRequest, "标签名称需为 1-20 字")
		return
	}
	db := s.DB()
	var tag store.Tag
	if err := db.First(&tag, id).Error; err != nil {
		fail(w, http.StatusNotFound, "标签不存在")
		return
	}
	var count int64
	db.Model(&store.Tag{}).Where("name = ? AND id <> ?", name, tag.ID).Count(&count)
	if count > 0 {
		fail(w, http.StatusConflict, "已存在同名标签")
		return
	}
	db.Model(&tag).Update("name", name)
	s.audit(currentUser(r).ID, "tag.update", "tag", tag.ID, name)
	ok(w, tag)
}

func (s *Server) deleteTag(w http.ResponseWriter, r *http.Request) {
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的标签编号")
		return
	}
	db := s.DB()
	var tag store.Tag
	if err := db.First(&tag, id).Error; err != nil {
		fail(w, http.StatusNotFound, "标签不存在")
		return
	}
	if err := db.Exec("DELETE FROM topic_tags WHERE tag_id = ?", tag.ID).Error; err != nil {
		fail(w, http.StatusInternalServerError, "删除失败")
		return
	}
	db.Delete(&tag)
	s.audit(currentUser(r).ID, "tag.delete", "tag", tag.ID, tag.Name)
	ok(w, map[string]any{"deleted": true})
}
