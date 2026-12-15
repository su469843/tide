package api

import (
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"slices"
	"strings"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/store"
	themeRegistry "github.com/hk0/tide/internal/theme"
)

var fabAllowed = []string{"home", "compose", "tags", "bookmarks", "me"}

type themeSettings struct {
	FabItems       []string `json:"fabItems"`
	FabLayout      string   `json:"fabLayout"`
	FeedImages     string   `json:"feedImages"`
	FeedDensity    string   `json:"feedDensity"`
	DarkTransition bool     `json:"darkTransition"`
	ExternalLink   bool     `json:"externalLink"`
	Logo           string   `json:"logo"`
	Icon           string   `json:"icon"`
	HeaderCode     string   `json:"headerCode"`
	FooterCode     string   `json:"footerCode"`
}

func defaultTheme() themeSettings {
	return themeSettings{
		FabItems:       append([]string{}, fabAllowed...),
		FabLayout:      "vertical",
		FeedImages:     "none",
		FeedDensity:    "standard",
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
	switch store.GetSetting(db, "theme.feed_images", "none") {
	case "none", "right", "aura":
		out.FeedImages = store.GetSetting(db, "theme.feed_images", "none")
	}
	switch store.GetSetting(db, "theme.feed_density", "standard") {
	case "compact", "standard", "relaxed":
		out.FeedDensity = store.GetSetting(db, "theme.feed_density", "standard")
	}
	switch store.GetSetting(db, "theme.fab_layout", "vertical") {
	case "vertical", "horizontal":
		out.FabLayout = store.GetSetting(db, "theme.fab_layout", "vertical")
	}
	out.DarkTransition = store.GetSetting(db, "theme.dark_transition", "true") == "true"
	out.ExternalLink = store.GetSetting(db, "theme.external_link", "true") == "true"
	out.Logo = store.GetSetting(db, "theme.logo", "")
	out.Icon = store.GetSetting(db, "theme.icon", "")
	out.HeaderCode = store.GetSetting(db, "theme.header_code", "")
	out.FooterCode = store.GetSetting(db, "theme.footer_code", "")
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
	FeedDensity    string   `json:"feedDensity"`
	DarkTransition bool     `json:"darkTransition"`
	ExternalLink   bool     `json:"externalLink"`
	Logo           string   `json:"logo"`
	Icon           string   `json:"icon"`
	HeaderCode     string   `json:"headerCode"`
	FooterCode     string   `json:"footerCode"`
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
	if req.FeedImages != "none" && req.FeedImages != "right" && req.FeedImages != "aura" {
		fail(w, http.StatusBadRequest, "无效的信息流配图模式")
		return
	}
	density := strings.TrimSpace(req.FeedDensity)
	if density == "" {
		density = "standard"
	}
	if density != "compact" && density != "standard" && density != "relaxed" {
		fail(w, http.StatusBadRequest, "无效的列表密度")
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
	headerCode := strings.TrimSpace(req.HeaderCode)
	footerCode := strings.TrimSpace(req.FooterCode)
	if len([]rune(headerCode)) > 20000 || len([]rune(footerCode)) > 20000 {
		fail(w, http.StatusBadRequest, "头部或页脚代码不能超过 20000 字")
		return
	}
	raw, _ := json.Marshal(items)
	db := s.DB()
	store.SetSetting(db, "theme.fab_items", string(raw))
	store.SetSetting(db, "theme.fab_layout", layout)
	store.SetSetting(db, "theme.feed_images", req.FeedImages)
	store.SetSetting(db, "theme.feed_density", density)
	store.SetSetting(db, "theme.dark_transition", boolStr(req.DarkTransition))
	store.SetSetting(db, "theme.external_link", boolStr(req.ExternalLink))
	store.SetSetting(db, "theme.logo", logo)
	store.SetSetting(db, "theme.icon", icon)
	store.SetSetting(db, "theme.header_code", headerCode)
	store.SetSetting(db, "theme.footer_code", footerCode)
	s.audit(currentUser(r).ID, "theme.update", "theme", 0, "更新主题配置")
	s.invalidateSite()
	ok(w, readTheme(db))
}

func readThemeConfigs(db *gorm.DB) map[string]map[string]any {
	configs := map[string]map[string]any{}
	if db == nil {
		return configs
	}
	raw := strings.TrimSpace(store.GetSetting(db, "site.theme_configs", ""))
	_ = json.Unmarshal([]byte(raw), &configs)
	if configs == nil {
		configs = map[string]map[string]any{}
	}
	return configs
}

func normalizedThemeConfigs(db *gorm.DB) map[string]any {
	stored := readThemeConfigs(db)
	out := map[string]any{}
	for _, definition := range themeRegistry.Catalog() {
		out[definition.ID] = themeRegistry.Config(definition.ID, stored[definition.ID])
	}
	return out
}

func activeThemeID(db *gorm.DB) string {
	if db == nil {
		return themeRegistry.DefaultID
	}
	return themeRegistry.Resolve(store.GetSetting(db, "site.active_theme", themeRegistry.DefaultID)).ID
}

func readActiveTheme(db *gorm.DB) map[string]any {
	return readThemeByID(db, activeThemeID(db))
}

// readThemePreview 返回指定主题的只读预览，不修改全站 active_theme。
// 预览配置使用主题包默认值，避免把生产主题配置带到演示地址。
func readThemePreview(db *gorm.DB, id string) map[string]any {
	definition, found := themeRegistry.Lookup(id)
	if !found || definition.Source != themeRegistry.SourceExternal {
		return nil
	}
	return themeDefinitionJSON(db, definition, nil)
}

func readThemeByID(db *gorm.DB, id string) map[string]any {
	definition := themeRegistry.Resolve(id)
	return themeDefinitionJSON(db, definition, readThemeConfigs(db)[id])
}

func themeDefinitionJSON(db *gorm.DB, definition themeRegistry.Definition, stored map[string]any) map[string]any {
	id := definition.ID
	out := map[string]any{
		"id": id, "name": definition.Name, "description": definition.Description,
		"source": definition.Source, "version": definition.Version, "author": definition.Author,
		"light": definition.Light, "dark": definition.Dark,
		"config":    themeRegistry.Config(id, stored),
		"clientUrl": definition.ClientURL,
	}
	if definition.CSS != "" {
		out["css"] = definition.CSS
	}
	return out
}

func adminThemeCatalog(db *gorm.DB) map[string]any {
	return map[string]any{
		"items": themeRegistry.Catalog(), "activeId": activeThemeID(db), "configs": normalizedThemeConfigs(db),
	}
}

func (s *Server) adminThemes(w http.ResponseWriter, r *http.Request) {
	ok(w, adminThemeCatalog(s.DB()))
}

func (s *Server) updateThemes(w http.ResponseWriter, r *http.Request) {
	var req struct {
		ActiveID string         `json:"activeId"`
		ThemeID  string         `json:"themeId"`
		Config   map[string]any `json:"config"`
	}
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	req.ActiveID = strings.TrimSpace(req.ActiveID)
	req.ThemeID = strings.TrimSpace(req.ThemeID)
	if req.ActiveID == "" && req.ThemeID == "" {
		fail(w, http.StatusBadRequest, "请选择主题或提供主题配置")
		return
	}
	if req.ActiveID != "" {
		if _, found := themeRegistry.Lookup(req.ActiveID); !found {
			fail(w, http.StatusBadRequest, "主题不存在")
			return
		}
	}
	if req.ThemeID != "" {
		if _, found := themeRegistry.Lookup(req.ThemeID); !found {
			fail(w, http.StatusBadRequest, "主题不存在")
			return
		}
	}
	db := s.DB()
	if req.ActiveID != "" {
		store.SetSetting(db, "site.active_theme", themeRegistry.Resolve(req.ActiveID).ID)
	}
	if req.ThemeID != "" {
		configs := readThemeConfigs(db)
		id := themeRegistry.Resolve(req.ThemeID).ID
		configs[id] = themeRegistry.Config(id, req.Config)
		raw, _ := json.Marshal(configs)
		store.SetSetting(db, "site.theme_configs", string(raw))
	}
	s.audit(currentUser(r).ID, "theme.select", "theme", 0, "更新主题选择或独立配置")
	s.invalidateSite()
	ok(w, adminThemeCatalog(db))
}

const maxThemeUploadBytes = 4 << 20

func (s *Server) reloadThemes(w http.ResponseWriter, r *http.Request) {
	err := themeRegistry.ReloadExternal()
	s.invalidateSite()
	data := adminThemeCatalog(s.DB())
	data["errors"] = themeLoadErrors(err)
	ok(w, data)
}

func (s *Server) installTheme(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxThemeUploadBytes+(1<<20))
	file, _, err := r.FormFile("file")
	if err != nil {
		fail(w, http.StatusBadRequest, "请选择要上传的主题包（zip）")
		return
	}
	defer file.Close()
	data, err := io.ReadAll(io.LimitReader(file, maxThemeUploadBytes+1))
	if err != nil || len(data) == 0 {
		fail(w, http.StatusBadRequest, "读取主题包失败")
		return
	}
	definition, installErr := themeRegistry.InstallZip(themeRegistry.ExternalDir(), data)
	s.invalidateSite()
	if definition.ID == "" {
		fail(w, http.StatusBadRequest, installErr.Error())
		return
	}
	s.audit(currentUser(r).ID, "theme.install", "theme", 0, "安装主题 "+definition.ID)
	ok(w, themeInstallResult(s.DB(), definition, installErr))
}

// uninstallTheme 卸载第三方主题。内置主题与当前启用的主题不允许删除，
// 避免把站点直接打回默认外观却没有任何提示。
func (s *Server) uninstallTheme(w http.ResponseWriter, r *http.Request) {
	id := strings.ToLower(strings.TrimSpace(chi.URLParam(r, "id")))
	if id == "" {
		fail(w, http.StatusBadRequest, "缺少主题 ID")
		return
	}
	definition, found := themeRegistry.Lookup(id)
	if !found {
		fail(w, http.StatusNotFound, "主题不存在")
		return
	}
	if definition.Source != themeRegistry.SourceExternal {
		fail(w, http.StatusBadRequest, "内置主题随程序发布，无法卸载")
		return
	}
	if activeThemeID(s.DB()) == id {
		fail(w, http.StatusBadRequest, "该主题正在使用中，请先切换到其它主题再卸载")
		return
	}

	err := themeRegistry.Remove(id)
	s.invalidateSite()
	if err != nil {
		if _, still := themeRegistry.Lookup(id); still {
			fail(w, http.StatusBadRequest, err.Error())
			return
		}
		// 目录已删除，只是重扫时别的主题包有问题：照常返回，附带提示。
		ok(w, map[string]any{"removed": id, "warning": err.Error()})
		return
	}

	if configs := readThemeConfigs(s.DB()); configs != nil {
		if _, exists := configs[id]; exists {
			delete(configs, id)
			if raw, marshalErr := json.Marshal(configs); marshalErr == nil {
				store.SetSetting(s.DB(), "site.theme_configs", string(raw))
			}
		}
	}
	s.audit(currentUser(r).ID, "theme.uninstall", "theme", 0, "卸载主题 "+id+"（"+definition.Name+"）")
	ok(w, map[string]any{"removed": id})
}

// themeAsset 返回主题包 assets 目录内的图片/字体。主题只读，文件名不可越界。
func (s *Server) themeAsset(w http.ResponseWriter, r *http.Request) {
	id := strings.ToLower(strings.TrimSpace(chi.URLParam(r, "id")))
	definition, found := themeRegistry.Lookup(id)
	if !found || definition.Source != themeRegistry.SourceExternal {
		http.NotFound(w, r)
		return
	}
	dir, exists := themeRegistry.PackagePath(definition.ID)
	if !exists {
		http.NotFound(w, r)
		return
	}
	rel := strings.Trim(strings.TrimSpace(chi.URLParam(r, "*")), "/")
	rel = strings.ReplaceAll(rel, "\\", "/")
	if rel == "" || strings.Contains(rel, "..") {
		http.NotFound(w, r)
		return
	}
	clean := path.Clean(rel)
	if clean != rel || clean == "." || strings.HasPrefix(clean, "../") {
		http.NotFound(w, r)
		return
	}
	switch strings.ToLower(path.Ext(clean)) {
	case ".png", ".jpg", ".jpeg", ".webp", ".svg", ".woff2", ".woff", ".ttf", ".js":
	default:
		http.NotFound(w, r)
		return
	}
	target := filepath.Join(dir, "assets", filepath.FromSlash(clean))
	if info, err := os.Stat(target); err != nil || info.IsDir() || info.Size() > 8<<20 {
		http.NotFound(w, r)
		return
	}
	if relToDir, err := filepath.Rel(dir, target); err != nil || strings.HasPrefix(relToDir, "..") {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	http.ServeFile(w, r, target)
}

// themePreview 以最短路径返回主题包内的预览图，供后台主题卡片与市场列表使用。
func (s *Server) themePreview(w http.ResponseWriter, r *http.Request) {
	id := strings.ToLower(strings.TrimSpace(chi.URLParam(r, "id")))
	definition, found := themeRegistry.Lookup(id)
	if !found || definition.Preview == "" {
		http.NotFound(w, r)
		return
	}
	dir, exists := themeRegistry.PackagePath(definition.ID)
	if !exists {
		http.NotFound(w, r)
		return
	}
	target := filepath.Join(dir, filepath.FromSlash(definition.Preview))
	// 双保险：清单已做过路径校验，这里再确认最终路径没跳出主题目录。
	if rel, relErr := filepath.Rel(dir, target); relErr != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=86400")
	http.ServeFile(w, r, target)
}

func themeInstallResult(db *gorm.DB, definition themeRegistry.Definition, installErr error) map[string]any {
	return map[string]any{
		"theme":   definition,
		"catalog": adminThemeCatalog(db),
		"errors":  themeLoadErrors(installErr),
	}
}

func themeLoadErrors(err error) []string {
	if err == nil {
		return []string{}
	}
	parts := strings.Split(err.Error(), "\n")
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		if trimmed := strings.TrimSpace(part); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}
