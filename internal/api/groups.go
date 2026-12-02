package api

import (
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/store"
)

var groupPermOptions = []string{
	store.PermAdminAccess,
	store.PermContent,
	store.PermReports,
	store.PermMembers,
	store.PermSettings,
	store.PermTheme,
	store.PermMedia,
	store.PermEmoji,
	store.PermAudit,
	store.PermApps,
	store.PermAppsReview,
}

func regexpSlug(slug string) bool {
	if len(slug) < 2 || len(slug) > 32 {
		return false
	}
	for _, r := range slug {
		if (r < 'a' || r > 'z') && (r < '0' || r > '9') && r != '-' {
			return false
		}
	}
	return true
}

func validGroupPerm(p string) bool {
	if p == store.PermAll {
		return true
	}
	for _, item := range groupPermOptions {
		if item == p {
			return true
		}
	}
	return false
}

func buildPerms(list []string) (string, bool) {
	seen := map[string]bool{}
	out := make([]string, 0, len(list))
	for _, p := range list {
		p = strings.TrimSpace(p)
		if p == "" || seen[p] {
			continue
		}
		if !validGroupPerm(p) {
			return "", false
		}
		seen[p] = true
		out = append(out, p)
	}
	if seen[store.PermAll] {
		return store.PermAll, true
	}
	return strings.Join(out, ","), true
}

func (s *Server) adminGroups(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	var groups []store.UserGroup
	db.Order("position asc, id asc").Find(&groups)
	type row struct {
		GroupID uint
		Total   int64
	}
	var rows []row
	db.Model(&store.User{}).Select("group_id as group_id, count(*) as total").Group("group_id").Scan(&rows)
	counts := map[uint]int64{}
	for _, it := range rows {
		counts[it.GroupID] = it.Total
	}
	for i := range groups {
		groups[i].Permissions = groups[i].PermissionList()
		groups[i].UserCount = counts[groups[i].ID]
	}
	ok(w, map[string]any{"items": groups, "permissions": groupPermOptions})
}

type groupReq struct {
	Name        string   `json:"name"`
	Slug        string   `json:"slug"`
	Description string   `json:"description"`
	Color       string   `json:"color"`
	Permissions []string `json:"permissions"`
	IsDefault   bool     `json:"isDefault"`
	Position    int      `json:"position"`
}

func (s *Server) adminCreateGroup(w http.ResponseWriter, r *http.Request) {
	var req groupReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	req.Name = trim(req.Name)
	req.Slug = strings.ToLower(trim(req.Slug))
	req.Description = trim(req.Description)
	req.Color = trim(req.Color)
	if len([]rune(req.Name)) < 1 || len([]rune(req.Name)) > 32 {
		fail(w, http.StatusBadRequest, "组名需为 1-32 字")
		return
	}
	if !regexpSlug(req.Slug) {
		fail(w, http.StatusBadRequest, "标识需为 2-32 位小写字母、数字或短横线")
		return
	}
	if req.Color == "" {
		req.Color = "zinc"
	}
	if len([]rune(req.Description)) > 160 {
		fail(w, http.StatusBadRequest, "简介不能超过 160 字")
		return
	}
	perms, valid := buildPerms(req.Permissions)
	if !valid {
		fail(w, http.StatusBadRequest, "包含无效的权限项")
		return
	}
	db := s.DB()
	var exists int64
	db.Model(&store.UserGroup{}).Where("slug = ?", req.Slug).Count(&exists)
	if exists > 0 {
		fail(w, http.StatusConflict, "该标识已被使用")
		return
	}
	group := store.UserGroup{
		Name: req.Name, Slug: req.Slug, Description: req.Description, Color: req.Color,
		Perms: perms, IsDefault: req.IsDefault, Position: req.Position,
	}
	err := db.Transaction(func(tx *gorm.DB) error {
		if req.IsDefault {
			if err := tx.Model(&store.UserGroup{}).Where("is_default = ?", true).Update("is_default", false).Error; err != nil {
				return err
			}
		}
		return tx.Create(&group).Error
	})
	if err != nil {
		fail(w, http.StatusInternalServerError, "创建失败")
		return
	}
	s.audit(currentUser(r).ID, "group.create", "group", group.ID, group.Name)
	group.Permissions = group.PermissionList()
	ok(w, group)
}

func (s *Server) adminUpdateGroup(w http.ResponseWriter, r *http.Request) {
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的用户组编号")
		return
	}
	var req groupReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	db := s.DB()
	var group store.UserGroup
	if err := db.First(&group, id).Error; err != nil {
		fail(w, http.StatusNotFound, "用户组不存在")
		return
	}
	req.Name = trim(req.Name)
	req.Description = trim(req.Description)
	req.Color = trim(req.Color)
	if len([]rune(req.Name)) < 1 || len([]rune(req.Name)) > 32 {
		fail(w, http.StatusBadRequest, "组名需为 1-32 字")
		return
	}
	if len([]rune(req.Description)) > 160 {
		fail(w, http.StatusBadRequest, "简介不能超过 160 字")
		return
	}
	if req.Color == "" {
		req.Color = "zinc"
	}
	perms, valid := buildPerms(req.Permissions)
	if !valid {
		fail(w, http.StatusBadRequest, "包含无效的权限项")
		return
	}
	if group.Slug == "admin" {
		perms = store.PermAll
	}
	if group.IsDefault && !req.IsDefault {
		fail(w, http.StatusBadRequest, "请先把其他用户组设为默认组")
		return
	}
	updates := map[string]any{
		"name": req.Name, "description": req.Description, "color": req.Color,
		"perms": perms, "position": req.Position,
	}
	err := db.Transaction(func(tx *gorm.DB) error {
		if req.IsDefault && !group.IsDefault {
			if err := tx.Model(&store.UserGroup{}).Where("is_default = ?", true).Update("is_default", false).Error; err != nil {
				return err
			}
			updates["is_default"] = true
		}
		return tx.Model(&group).Updates(updates).Error
	})
	if err != nil {
		fail(w, http.StatusInternalServerError, "保存失败")
		return
	}
	db.First(&group, id)
	group.Permissions = group.PermissionList()
	s.audit(currentUser(r).ID, "group.update", "group", group.ID, group.Name)
	ok(w, group)
}

func (s *Server) adminDeleteGroup(w http.ResponseWriter, r *http.Request) {
	id, valid := strconvUint(chi.URLParam(r, "id"))
	if !valid {
		fail(w, http.StatusBadRequest, "无效的用户组编号")
		return
	}
	db := s.DB()
	var group store.UserGroup
	if err := db.First(&group, id).Error; err != nil {
		fail(w, http.StatusNotFound, "用户组不存在")
		return
	}
	if group.Slug == "admin" {
		fail(w, http.StatusBadRequest, "管理员组不能删除")
		return
	}
	if group.IsDefault {
		fail(w, http.StatusBadRequest, "默认用户组不能删除，请先设置其他默认组")
		return
	}
	var fallback store.UserGroup
	if err := db.Where("is_default = ?", true).Order("position asc").First(&fallback).Error; err != nil {
		fail(w, http.StatusBadRequest, "缺少可用的默认用户组")
		return
	}
	err := db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&store.User{}).Where("group_id = ?", group.ID).Update("group_id", fallback.ID).Error; err != nil {
			return err
		}
		return tx.Delete(&group).Error
	})
	if err != nil {
		fail(w, http.StatusInternalServerError, "删除失败")
		return
	}
	s.audit(currentUser(r).ID, "group.delete", "group", group.ID, group.Name)
	ok(w, map[string]any{"deleted": true})
}
