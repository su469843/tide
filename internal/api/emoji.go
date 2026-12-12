package api

import (
	"html"
	"net/http"
	"net/url"
	"regexp"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/hk0/tide/internal/store"
)

var (
	emojiTokenRe = regexp.MustCompile(`:@\(([^)\n]{1,64})\)`)
	emojiImgRe   = regexp.MustCompile(`<img class="tide-emoji" src="([^"]*)"[^>]*>`)
)

type emojiMeta struct {
	Name string
	Src  string
}

func (s *Server) refreshEmoji() {
	db := s.DB()
	if db == nil {
		return
	}
	var packs []store.EmojiPack
	db.Order("position asc, id asc").Find(&packs)
	packOn := map[uint]bool{}
	for _, p := range packs {
		packOn[p.ID] = p.Enabled
	}
	var items []store.EmojiItem
	db.Order("position asc, id asc").Find(&items)
	nameCount := map[string]int{}
	for _, it := range items {
		if packOn[it.PackID] && it.Enabled {
			nameCount[it.Name]++
		}
	}
	next := make(map[string]emojiMeta, len(items)*2)
	off := make(map[string]string, len(items))
	for _, it := range items {
		if !packOn[it.PackID] || !it.Enabled {
			off[it.Src] = it.Name
			continue
		}
		next[it.Code] = emojiMeta{Name: it.Name, Src: it.Src}
		if nameCount[it.Name] == 1 {
			next[":@("+it.Name+")"] = emojiMeta{Name: it.Name, Src: it.Src}
		}
	}
	s.emojiMu.Lock()
	s.emoji = next
	s.emojiOff = off
	s.emojiMu.Unlock()
}

func (s *Server) applyEmoji(src string) string {
	s.emojiMu.RLock()
	m := s.emoji
	off := s.emojiOff
	s.emojiMu.RUnlock()
	if strings.Contains(src, ":@(") && len(m) > 0 {
		src = emojiTokenRe.ReplaceAllStringFunc(src, func(token string) string {
			sub := emojiTokenRe.FindStringSubmatch(token)
			if len(sub) != 2 {
				return token
			}
			meta, found := m[":@("+sub[1]+")"]
			if !found {
				return token
			}
			alt := html.EscapeString(meta.Name)
			return `<img class="tide-emoji" src="` + html.EscapeString(meta.Src) + `" alt="` + alt + `" title="` + alt + `" loading="lazy">`
		})
	}
	if len(off) > 0 && strings.Contains(src, "tide-emoji") {
		src = emojiImgRe.ReplaceAllStringFunc(src, func(tag string) string {
			sub := emojiImgRe.FindStringSubmatch(tag)
			if len(sub) != 2 {
				return tag
			}
			name, found := off[html.UnescapeString(sub[1])]
			if !found {
				return tag
			}
			return html.EscapeString(name)
		})
	}
	return src
}

func (s *Server) renderBody(src string) string {
	return s.applyEmoji(s.r.HTML(s.renderMentionDisplay(src)))
}

func (s *Server) listEmoji(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	if db == nil {
		ok(w, map[string]any{"packs": []any{}})
		return
	}
	var packs []store.EmojiPack
	db.Where("enabled = ?", true).Preload("Items", "enabled = ?", true).Order("position asc, id asc").Find(&packs)
	ok(w, map[string]any{"packs": packs})
}

func (s *Server) adminEmoji(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	var packs []store.EmojiPack
	db.Order("position asc, id asc").Find(&packs)
	for i := range packs {
		var count int64
		db.Model(&store.EmojiItem{}).Where("pack_id = ?", packs[i].ID).Count(&count)
		packs[i].ItemCount = count
	}
	ok(w, map[string]any{"packs": packs})
}

func (s *Server) adminEmojiPack(w http.ResponseWriter, r *http.Request) {
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的表情包编号")
		return
	}
	db := s.DB()
	var pack store.EmojiPack
	if err := db.First(&pack, id).Error; err != nil {
		fail(w, http.StatusNotFound, "表情包不存在")
		return
	}
	var items []store.EmojiItem
	db.Where("pack_id = ?", pack.ID).Order("position asc, id asc").Find(&items)
	if items == nil {
		items = []store.EmojiItem{}
	}
	pack.Items = items
	pack.ItemCount = int64(len(items))
	ok(w, pack)
}

type emojiPackReq struct {
	Slug     string `json:"slug"`
	Name     string `json:"name"`
	Position int    `json:"position"`
	Enabled  *bool  `json:"enabled"`
}

func (s *Server) createEmojiPack(w http.ResponseWriter, r *http.Request) {
	var req emojiPackReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	req.Slug = strings.ToLower(trim(req.Slug))
	req.Name = trim(req.Name)
	if !slugRe.MatchString(req.Slug) {
		fail(w, http.StatusBadRequest, "表情包标识需为 2-32 位小写字母、数字或短横线")
		return
	}
	if l := len([]rune(req.Name)); l < 1 || l > 20 {
		fail(w, http.StatusBadRequest, "表情包名称需为 1-20 字")
		return
	}
	db := s.DB()
	var count int64
	db.Model(&store.EmojiPack{}).Where("slug = ?", req.Slug).Count(&count)
	if count > 0 {
		fail(w, http.StatusConflict, "表情包标识已存在")
		return
	}
	enabled := true
	if req.Enabled != nil {
		enabled = *req.Enabled
	}
	pack := store.EmojiPack{Slug: req.Slug, Name: req.Name, Position: req.Position, Enabled: enabled}
	if err := db.Create(&pack).Error; err != nil {
		fail(w, http.StatusInternalServerError, "创建失败")
		return
	}
	s.audit(currentUser(r).ID, "emoji.pack.create", "emoji_pack", pack.ID, pack.Name)
	s.refreshEmoji()
	ok(w, pack)
}

func (s *Server) updateEmojiPack(w http.ResponseWriter, r *http.Request) {
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的表情包编号")
		return
	}
	var req emojiPackReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	db := s.DB()
	var pack store.EmojiPack
	if err := db.First(&pack, id).Error; err != nil {
		fail(w, http.StatusNotFound, "表情包不存在")
		return
	}
	updates := map[string]any{}
	if name := trim(req.Name); name != "" {
		if l := len([]rune(name)); l > 20 {
			fail(w, http.StatusBadRequest, "表情包名称不能超过 20 字")
			return
		}
		updates["name"] = name
	}
	if req.Position != 0 {
		updates["position"] = req.Position
	}
	if req.Enabled != nil {
		updates["enabled"] = *req.Enabled
	}
	if len(updates) > 0 {
		db.Model(&pack).Updates(updates)
	}
	s.audit(currentUser(r).ID, "emoji.pack.update", "emoji_pack", pack.ID, pack.Slug)
	s.refreshEmoji()
	db.Preload("Items").First(&pack, pack.ID)
	ok(w, pack)
}

func (s *Server) deleteEmojiPack(w http.ResponseWriter, r *http.Request) {
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的表情包编号")
		return
	}
	db := s.DB()
	var pack store.EmojiPack
	if err := db.First(&pack, id).Error; err != nil {
		fail(w, http.StatusNotFound, "表情包不存在")
		return
	}
	if err := db.Where("pack_id = ?", pack.ID).Delete(&store.EmojiItem{}).Error; err != nil {
		fail(w, http.StatusInternalServerError, "删除失败")
		return
	}
	db.Delete(&pack)
	s.audit(currentUser(r).ID, "emoji.pack.delete", "emoji_pack", pack.ID, pack.Name)
	s.refreshEmoji()
	ok(w, map[string]any{"deleted": true})
}

type emojiItemReq struct {
	PackID   uint   `json:"packId"`
	Code     string `json:"code"`
	Name     string `json:"name"`
	Src      string `json:"src"`
	Position int    `json:"position"`
	Enabled  *bool  `json:"enabled"`
}

func validEmojiSrc(raw string) bool {
	if raw == "" || strings.ContainsAny(raw, " \t\r\n\\\"'<>") {
		return false
	}
	if strings.HasPrefix(raw, "/") && !strings.HasPrefix(raw, "//") {
		return true
	}
	u, err := url.Parse(raw)
	return err == nil && (u.Scheme == "http" || u.Scheme == "https") && u.Host != ""
}

func (s *Server) createEmojiItem(w http.ResponseWriter, r *http.Request) {
	var req emojiItemReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	db := s.DB()
	var pack store.EmojiPack
	if err := db.First(&pack, req.PackID).Error; err != nil {
		fail(w, http.StatusBadRequest, "表情包不存在")
		return
	}
	req.Name = trim(req.Name)
	req.Src = trim(req.Src)
	if l := len([]rune(req.Name)); l < 1 || l > 20 {
		fail(w, http.StatusBadRequest, "表情名称需为 1-20 字")
		return
	}
	if !validEmojiSrc(req.Src) {
		fail(w, http.StatusBadRequest, "图片地址需为站内路径或 http(s) 链接")
		return
	}
	code := trim(req.Code)
	if code == "" {
		code = ":@(" + pack.Slug + "/" + req.Name + ")"
	}
	if len([]rune(code)) > 64 || !strings.HasPrefix(code, ":@(") || !strings.HasSuffix(code, ")") || strings.ContainsAny(code, "\r\n<>\"") {
		fail(w, http.StatusBadRequest, "表情代码格式应为 :@(名称)")
		return
	}
	var count int64
	db.Model(&store.EmojiItem{}).Where("code = ?", code).Count(&count)
	if count > 0 {
		fail(w, http.StatusConflict, "表情代码已存在")
		return
	}
	enabled := true
	if req.Enabled != nil {
		enabled = *req.Enabled
	}
	item := store.EmojiItem{PackID: pack.ID, Code: code, Name: req.Name, Src: req.Src, Position: req.Position, Enabled: enabled}
	if err := db.Create(&item).Error; err != nil {
		fail(w, http.StatusInternalServerError, "创建失败")
		return
	}
	s.audit(currentUser(r).ID, "emoji.item.create", "emoji_item", item.ID, item.Name)
	s.refreshEmoji()
	ok(w, item)
}

func (s *Server) updateEmojiItem(w http.ResponseWriter, r *http.Request) {
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的表情编号")
		return
	}
	var req emojiItemReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	db := s.DB()
	var item store.EmojiItem
	if err := db.First(&item, id).Error; err != nil {
		fail(w, http.StatusNotFound, "表情不存在")
		return
	}
	updates := map[string]any{}
	if name := trim(req.Name); name != "" {
		if l := len([]rune(name)); l > 20 {
			fail(w, http.StatusBadRequest, "表情名称不能超过 20 字")
			return
		}
		updates["name"] = name
	}
	if src := trim(req.Src); src != "" {
		if !validEmojiSrc(src) {
			fail(w, http.StatusBadRequest, "图片地址需为站内路径或 http(s) 链接")
			return
		}
		updates["src"] = src
	}
	if req.Position != 0 {
		updates["position"] = req.Position
	}
	if req.Enabled != nil {
		updates["enabled"] = *req.Enabled
	}
	if len(updates) > 0 {
		db.Model(&item).Updates(updates)
	}
	s.audit(currentUser(r).ID, "emoji.item.update", "emoji_item", item.ID, item.Name)
	s.refreshEmoji()
	db.First(&item, item.ID)
	ok(w, item)
}

func (s *Server) deleteEmojiItem(w http.ResponseWriter, r *http.Request) {
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的表情编号")
		return
	}
	db := s.DB()
	var item store.EmojiItem
	if err := db.First(&item, id).Error; err != nil {
		fail(w, http.StatusNotFound, "表情不存在")
		return
	}
	db.Delete(&item)
	s.audit(currentUser(r).ID, "emoji.item.delete", "emoji_item", item.ID, item.Name+" "+item.Code)
	s.refreshEmoji()
	ok(w, map[string]any{"deleted": true})
}
