package api

import (
	"encoding/json"
	"net/http"
	"slices"
	"strings"

	"gorm.io/gorm"

	"github.com/hk0/tide/internal/store"
)

var fabAllowed = []string{"home", "compose", "tags", "bookmarks", "me"}

type themeSettings struct {
	FabItems       []string `json:"fabItems"`
	FabLayout      string   `json:"fabLayout"`
	FeedImages     string   `json:"feedImages"`
	DarkTransition bool     `json:"darkTransition"`
	ExternalLink   bool     `json:"externalLink"`
	Logo           string   `json:"logo"`
	Icon           string   `json:"icon"`
}

func defaultTheme() themeSettings {
	return themeSettings{
		FabItems:       append([]string{}, fabAllowed...),
		FabLayout:      "vertical",
		FeedImages:     "right",
		DarkTransition: true,
		ExternalLink:   true,
	}
}

func readTheme(db *gorm.DB) themeSettings {
	out := defaultTheme()
	if db == nil {
		return out
	}
	if raw := strings.TrimSpace(store.GetSetting(db, "theme.fab_items", "")); raw != "" {
		var items []string
		if json.Unmarshal([]byte(raw), &items) == nil {
			clean, ok := normalizeFabItems(items)
			if ok {
				out.FabItems = clean
			}
		}
	}
	switch store.GetSetting(db, "theme.feed_images", "right") {
	case "none", "right":
		out.FeedImages = store.GetSetting(db, "theme.feed_images", "right")
	}
	switch store.GetSetting(db, "theme.fab_layout", "vertical") {
	case "vertical", "horizontal":
		out.FabLayout = store.GetSetting(db, "theme.fab_layout", "vertical")
	}
	out.DarkTransition = store.GetSetting(db, "theme.dark_transition", "true") == "true"
	out.ExternalLink = store.GetSetting(db, "theme.external_link", "true") == "true"
	out.Logo = store.GetSetting(db, "theme.logo", "")
	out.Icon = store.GetSetting(db, "theme.icon", "")
	return out
}

func normalizeFabItems(items []string) ([]string, bool) {
	seen := make(map[string]bool, len(items))
	out := make([]string, 0, len(items))
	for _, item := range items {
		item = strings.TrimSpace(item)
		if item == "topics" {
			item = "tags"
		}
		if !slices.Contains(fabAllowed, item) || seen[item] {
			continue
		}
		seen[item] = true
		out = append(out, item)
	}
	if len(out) == 0 {
		return nil, false
	}
	return out, true
}

func (s *Server) adminTheme(w http.ResponseWriter, r *http.Request) {
	ok(w, readTheme(s.DB()))
}

type themeReq struct {
	FabItems       []string `json:"fabItems"`
	FabLayout      string   `json:"fabLayout"`
	FeedImages     string   `json:"feedImages"`
	DarkTransition bool     `json:"darkTransition"`
	ExternalLink   bool     `json:"externalLink"`
	Logo           string   `json:"logo"`
	Icon           string   `json:"icon"`
}

func (s *Server) updateTheme(w http.ResponseWriter, r *http.Request) {
	var req themeReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	items, valid := normalizeFabItems(req.FabItems)
	if !valid {
		fail(w, http.StatusBadRequest, "悬浮菜单至少保留一个入口，且只支持首页、发帖、标签、收藏、我的")
		return
	}
	layout := strings.TrimSpace(req.FabLayout)
	if layout == "" {
		layout = "vertical"
	}
	if layout != "vertical" && layout != "horizontal" {
		fail(w, http.StatusBadRequest, "无效的悬浮菜单展开方向")
		return
	}
	if req.FeedImages != "none" && req.FeedImages != "right" {
		fail(w, http.StatusBadRequest, "无效的信息流配图模式")
		return
	}
	logo := strings.TrimSpace(req.Logo)
	icon := strings.TrimSpace(req.Icon)
	if logo != "" && !validAvatarURL(logo) {
		fail(w, http.StatusBadRequest, "Logo 需为 http(s) 链接或站内上传文件")
		return
	}
	if icon != "" && !validAvatarURL(icon) {
		fail(w, http.StatusBadRequest, "站点图标需为 http(s) 链接或站内上传文件")
		return
	}
	raw, _ := json.Marshal(items)
	db := s.DB()
	store.SetSetting(db, "theme.fab_items", string(raw))
	store.SetSetting(db, "theme.fab_layout", layout)
	store.SetSetting(db, "theme.feed_images", req.FeedImages)
	store.SetSetting(db, "theme.dark_transition", boolStr(req.DarkTransition))
	store.SetSetting(db, "theme.external_link", boolStr(req.ExternalLink))
	store.SetSetting(db, "theme.logo", logo)
	store.SetSetting(db, "theme.icon", icon)
	s.audit(currentUser(r).ID, "theme.update", "theme", 0, "更新主题配置")
	ok(w, readTheme(db))
}
