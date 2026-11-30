package api

import (
	"net/http"
	"net/url"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/hk0/tide/internal/store"
)

func validLinkURL(raw string) bool {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil {
		return false
	}
	if u.Scheme != "http" && u.Scheme != "https" {
		return false
	}
	return u.Host != ""
}

type linkReq struct {
	Name        string `json:"name"`
	URL         string `json:"url"`
	Description string `json:"description"`
	Position    int    `json:"position"`
	Enabled     bool   `json:"enabled"`
}

func (req *linkReq) normalize() (store.FriendLink, string) {
	req.Name = trim(req.Name)
	req.URL = trim(req.URL)
	req.Description = trim(req.Description)
	if l := len([]rune(req.Name)); l < 1 || l > 40 {
		return store.FriendLink{}, "链接名称需为 1-40 字"
	}
	if !validLinkURL(req.URL) {
		return store.FriendLink{}, "链接地址需为 http(s) 网址"
	}
	if len([]rune(req.Description)) > 120 {
		return store.FriendLink{}, "链接描述不能超过 120 字"
	}
	return store.FriendLink{Name: req.Name, URL: req.URL, Description: req.Description, Position: req.Position, Enabled: req.Enabled}, ""
}

func (s *Server) listLinks(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	if db == nil {
		ok(w, map[string]any{"items": []store.FriendLink{}})
		return
	}
	var links []store.FriendLink
	db.Where("enabled = ?", true).Order("position asc, id asc").Find(&links)
	if links == nil {
		links = []store.FriendLink{}
	}
	ok(w, map[string]any{"items": links})
}

func (s *Server) adminListLinks(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	var links []store.FriendLink
	db.Order("position asc, id asc").Find(&links)
	if links == nil {
		links = []store.FriendLink{}
	}
	ok(w, map[string]any{"items": links})
}

func (s *Server) adminCreateLink(w http.ResponseWriter, r *http.Request) {
	var req linkReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	link, msg := req.normalize()
	if msg != "" {
		fail(w, http.StatusBadRequest, msg)
		return
	}
	if err := s.DB().Create(&link).Error; err != nil {
		fail(w, http.StatusInternalServerError, "创建失败")
		return
	}
	s.invalidateSite()
	ok(w, link)
}

func (s *Server) adminUpdateLink(w http.ResponseWriter, r *http.Request) {
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的链接编号")
		return
	}
	var req linkReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	link, msg := req.normalize()
	if msg != "" {
		fail(w, http.StatusBadRequest, msg)
		return
	}
	db := s.DB()
	var existing store.FriendLink
	if err := db.First(&existing, id).Error; err != nil {
		fail(w, http.StatusNotFound, "链接不存在")
		return
	}
	db.Model(&existing).Updates(map[string]any{
		"name": link.Name, "url": link.URL, "description": link.Description,
		"position": link.Position, "enabled": link.Enabled,
	})
	s.invalidateSite()
	ok(w, existing)
}

func (s *Server) adminDeleteLink(w http.ResponseWriter, r *http.Request) {
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的链接编号")
		return
	}
	res := s.DB().Delete(&store.FriendLink{}, id)
	if res.Error != nil {
		fail(w, http.StatusInternalServerError, "删除失败")
		return
	}
	s.invalidateSite()
	ok(w, map[string]any{"deleted": true})
}
