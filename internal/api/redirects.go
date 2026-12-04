package api

import (
	"net/http"
	"net/url"
	"path"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/store"
)

var reservedRedirectPrefixes = []string{
	"/api", "/uploads", "/assets", "/avatars", "/emoji",
	"/t", "/u", "/c", "/new", "/login", "/register", "/settings",
	"/admin", "/bookmarks", "/notifications", "/tags", "/about", "/go", "/install",
	"/archives", "/topic",
	"/robots.txt", "/sitemap.xml", "/llms.txt", "/feed.xml", "/rss.xml", "/index.html",
}

func normalizeRedirectFrom(raw string) (string, string) {
	v := strings.TrimSpace(raw)
	if v == "" {
		return "", "源路径不能为空"
	}
	if !strings.HasPrefix(v, "/") {
		v = "/" + v
	}
	if len(v) > 190 || strings.Contains(v, "//") || strings.ContainsAny(v, "?#\x00\r\n\\") {
		return "", "源路径格式无效"
	}
	clean := path.Clean(v)
	if clean == "/" {
		return "", "不能重定向首页"
	}
	for _, p := range reservedRedirectPrefixes {
		if clean == p || strings.HasPrefix(clean, p+"/") {
			return "", "该路径属于系统保留路径"
		}
	}
	return clean, ""
}

func normalizeRedirectTo(raw string) (string, string) {
	v := strings.TrimSpace(raw)
	if v == "" {
		return "", "目标地址不能为空"
	}
	if len(v) > 500 || strings.ContainsAny(v, "\x00\r\n\\") {
		return "", "目标地址格式无效"
	}
	if strings.HasPrefix(v, "//") {
		return "", "目标地址不能使用协议相对链接"
	}
	if strings.HasPrefix(v, "/") {
		return v, ""
	}
	u, err := url.Parse(v)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return "", "目标需为站内路径或 http(s) 地址"
	}
	return u.String(), ""
}

func (s *Server) adminListRedirects(w http.ResponseWriter, r *http.Request) {
	var items []store.Redirect
	s.DB().Order("created_at desc").Find(&items)
	if items == nil {
		items = []store.Redirect{}
	}
	ok(w, map[string]any{"items": items})
}

type redirectReq struct {
	From    string `json:"from"`
	To      string `json:"to"`
	Code    int    `json:"code"`
	Enabled bool   `json:"enabled"`
}

func (req *redirectReq) normalize() string {
	from, msg := normalizeRedirectFrom(req.From)
	if msg != "" {
		return msg
	}
	to, msg := normalizeRedirectTo(req.To)
	if msg != "" {
		return msg
	}
	if req.Code != 301 && req.Code != 302 && req.Code != 307 && req.Code != 308 {
		req.Code = 301
	}
	req.From, req.To = from, to
	return ""
}

func (s *Server) adminCreateRedirect(w http.ResponseWriter, r *http.Request) {
	var req redirectReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if msg := req.normalize(); msg != "" {
		fail(w, http.StatusBadRequest, msg)
		return
	}
	var exists int64
	s.DB().Model(&store.Redirect{}).Where("`from` = ?", req.From).Count(&exists)
	if exists > 0 {
		fail(w, http.StatusConflict, "该源路径已存在跳转规则")
		return
	}
	item := store.Redirect{From: req.From, To: req.To, Code: req.Code, Enabled: req.Enabled}
	if err := s.DB().Create(&item).Error; err != nil {
		fail(w, http.StatusInternalServerError, "创建跳转失败")
		return
	}
	s.resetRedirectCache()
	s.audit(currentUser(r).ID, "url.create", "redirect", item.ID, item.From+" → "+item.To)
	ok(w, item)
}

func (s *Server) adminUpdateRedirect(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseUint(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		fail(w, http.StatusBadRequest, "无效的规则编号")
		return
	}
	var req redirectReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if msg := req.normalize(); msg != "" {
		fail(w, http.StatusBadRequest, msg)
		return
	}
	var item store.Redirect
	if err := s.DB().First(&item, id).Error; err != nil {
		fail(w, http.StatusNotFound, "跳转规则不存在")
		return
	}
	s.DB().Model(&item).Updates(map[string]any{"from": req.From, "to": req.To, "code": req.Code, "enabled": req.Enabled})
	s.resetRedirectCache()
	s.audit(currentUser(r).ID, "url.update", "redirect", item.ID, item.From+" → "+item.To)
	ok(w, item)
}

func (s *Server) adminDeleteRedirect(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseUint(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		fail(w, http.StatusBadRequest, "无效的规则编号")
		return
	}
	if err := s.DB().Delete(&store.Redirect{}, id).Error; err != nil {
		fail(w, http.StatusInternalServerError, "删除失败")
		return
	}
	s.resetRedirectCache()
	s.audit(currentUser(r).ID, "url.delete", "redirect", uint(id), "删除跳转规则")
	ok(w, map[string]any{"deleted": true})
}

func (s *Server) tryRedirect(w http.ResponseWriter, r *http.Request) bool {
	if s.DB() == nil || (r.Method != http.MethodGet && r.Method != http.MethodHead) {
		return false
	}
	clean := path.Clean(r.URL.Path)
	if clean == "/" || clean == "." {
		return false
	}
	item, found := s.lookupRedirect(clean)
	if !found {
		return false
	}
	s.DB().Model(&store.Redirect{}).Where("id = ?", item.ID).UpdateColumn("hits", gorm.Expr("hits + 1"))
	http.Redirect(w, r, item.To, item.Code)
	return true
}

func (s *Server) resetRedirectCache() {
	s.redirectMu.Lock()
	s.redirectAt = time.Time{}
	s.redirectMu.Unlock()
}

func (s *Server) lookupRedirect(from string) (store.Redirect, bool) {
	s.redirectMu.RLock()
	if time.Since(s.redirectAt) < 30*time.Second {
		item, hit := s.redirectMap[from]
		s.redirectMu.RUnlock()
		return item, hit
	}
	s.redirectMu.RUnlock()

	var items []store.Redirect
	s.DB().Where("enabled = ?", true).Find(&items)
	next := make(map[string]store.Redirect, len(items))
	for _, item := range items {
		next[item.From] = item
	}
	s.redirectMu.Lock()
	s.redirectMap = next
	s.redirectAt = time.Now()
	s.redirectMu.Unlock()
	item, ok := next[from]
	return item, ok
}
