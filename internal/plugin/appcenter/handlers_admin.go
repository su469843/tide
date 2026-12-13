//go:build tidehub

package appcenter

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

type reviewRequest struct {
	Action string `json:"action"`
	Note   string `json:"note"`
}

func (s *service) adminOverview(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	db := s.DB(runtime)
	var pendingDevelopers, pendingApps, pendingVersions, publishedApps int64
	_ = db.Model(&Developer{}).Where("status = ?", DeveloperPending).Count(&pendingDevelopers).Error
	_ = db.Model(&App{}).Where("status = ?", AppPending).Count(&pendingApps).Error
	_ = db.Model(&AppVersion{}).Where("status = ?", VersionPending).Count(&pendingVersions).Error
	_ = db.Model(&App{}).Where("status = ?", AppPublished).Count(&publishedApps).Error
	var downloads struct {
		Total int64
	}
	_ = db.Model(&App{}).Select("COALESCE(SUM(downloads), 0) AS total").Scan(&downloads).Error
	settings := s.settings(runtime)
	plugin.OK(w, map[string]any{
		"mode": modeOf(settings), "hubUrl": hubURL(settings),
		"pendingDevelopers": pendingDevelopers, "pendingApps": pendingApps,
		"pendingVersions": pendingVersions, "publishedApps": publishedApps,
		"downloads": downloads.Total,
	})
}

func (s *service) adminExtensions(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	if runtime.Registry == nil {
		plugin.Fail(w, http.StatusServiceUnavailable, "插件注册表不可用")
		return
	}
	plugin.OK(w, map[string]any{"items": runtime.Registry.Installed()})
}

func (s *service) adminUpdateExtension(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	if runtime.Registry == nil {
		plugin.Fail(w, http.StatusServiceUnavailable, "插件注册表不可用")
		return
	}
	id := strings.TrimSpace(chi.URLParam(req, "id"))
	var input struct {
		Enabled bool `json:"enabled"`
	}
	if err := decodeJSON(w, req, &input); err != nil {
		plugin.Fail(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := runtime.Registry.SetEnabled(id, input.Enabled); err != nil {
		switch {
		case errors.Is(err, plugin.ErrUnknownPlugin):
			plugin.Fail(w, http.StatusNotFound, "插件不存在")
		case errors.Is(err, plugin.ErrNotOfficial):
			plugin.Fail(w, http.StatusForbidden, "仅支持管理系统组件")
		case errors.Is(err, plugin.ErrSystemPlugin):
			plugin.Fail(w, http.StatusConflict, "系统插件不可停用")
		default:
			plugin.Fail(w, http.StatusInternalServerError, "更新扩展状态失败")
		}
		return
	}
	user := currentUser(runtime)
	trackAudit(s.DB(runtime), user.ID, "appcenter.extension.update", "plugin", 0, id+" 启用状态："+boolText(input.Enabled))
	for _, item := range runtime.Registry.Installed() {
		if item.ID == id {
			plugin.OK(w, item)
			return
		}
	}
	plugin.Fail(w, http.StatusNotFound, "插件不存在")
}

func (s *service) adminSettings(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	plugin.OK(w, s.settings(runtime))
}

func (s *service) adminUpdateSettings(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	var raw plugin.Config
	if err := decodeJSON(w, req, &raw); err != nil {
		plugin.Fail(w, http.StatusBadRequest, err.Error())
		return
	}
	settings, err := normalizeConfig(raw)
	if err != nil {
		plugin.Fail(w, http.StatusBadRequest, err.Error())
		return
	}
	encoded, err := json.Marshal(settings)
	if err != nil {
		plugin.Fail(w, http.StatusInternalServerError, "应用中心设置保存失败")
		return
	}
	store.SetSetting(s.DB(runtime), "plugin."+ID+".config", string(encoded))
	user := currentUser(runtime)
	trackAudit(s.DB(runtime), user.ID, "appcenter.settings.update", "plugin", 0, "更新应用中心设置")
	plugin.OK(w, settings)
}

func (s *service) adminDevelopers(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	status := strings.TrimSpace(req.URL.Query().Get("status"))
	if status != "" && !IsDeveloperStatus(status) {
		plugin.Fail(w, http.StatusBadRequest, "开发者状态无效")
		return
	}
	query := s.DB(runtime).Preload("User").Order("created_at desc, id desc")
	if status != "" {
		query = query.Where("status = ?", status)
	}
	var items []Developer
	if err := query.Find(&items).Error; err != nil {
		plugin.Fail(w, http.StatusInternalServerError, "开发者列表读取失败")
		return
	}
	plugin.OK(w, map[string]any{"items": items})
}

func (s *service) adminReviewDeveloper(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	id, ok := pathID(w, req, "id")
	if !ok {
		return
	}
	var input reviewRequest
	if err := decodeJSON(w, req, &input); err != nil {
		plugin.Fail(w, http.StatusBadRequest, err.Error())
		return
	}
	input.Action = strings.ToLower(strings.TrimSpace(input.Action))
	input.Note = text(input.Note, 500)
	if input.Note == "" && (input.Action == "reject" || input.Action == "revoke") {
		plugin.Fail(w, http.StatusBadRequest, "拒绝或撤销认证时请填写审核说明")
		return
	}
	db := s.DB(runtime)
	var developer Developer
	if err := db.First(&developer, id).Error; err != nil {
		plugin.Fail(w, http.StatusNotFound, "开发者不存在")
		return
	}
	next := ""
	switch input.Action {
	case "approve":
		if developer.Status == DeveloperApproved {
			plugin.Fail(w, http.StatusConflict, "开发者认证已通过")
			return
		}
		next = DeveloperApproved
	case "reject":
		if developer.Status != DeveloperPending {
			plugin.Fail(w, http.StatusConflict, "当前状态不可拒绝")
			return
		}
		next = DeveloperRejected
	case "revoke":
		if developer.Status != DeveloperApproved {
			plugin.Fail(w, http.StatusConflict, "仅已通过认证的开发者可撤销")
			return
		}
		next = DeveloperRevoked
	default:
		plugin.Fail(w, http.StatusBadRequest, "审核动作无效")
		return
	}
	now := time.Now()
	if err := db.Model(&Developer{}).Where("id = ?", developer.ID).Updates(map[string]any{
		"status": next, "review_note": input.Note, "reviewed_by": currentUser(runtime).ID, "reviewed_at": &now,
	}).Error; err != nil {
		plugin.Fail(w, http.StatusInternalServerError, "开发者认证更新失败")
		return
	}
	trackAudit(db, currentUser(runtime).ID, "appcenter.developer.review", "appcenter_developer", developer.ID, input.Action+" "+input.Note)
	var dTitle, dBody string
	switch next {
	case DeveloperApproved:
		dTitle = "开发者认证已通过"
		dBody = "你已获得开发者资格，可以创建应用、提交新版本并跟踪审核。"
	case DeveloperRejected:
		dTitle = "开发者认证未通过"
		dBody = "审核说明：" + firstNonEmpty(input.Note, "可以补充资料后重新提交。")
	case DeveloperRevoked:
		dTitle = "开发者认证已被撤销"
		dBody = "审核说明：" + firstNonEmpty(input.Note, "如有疑问请联系管理员。")
	}
	notifyPublisher(db, developer.UserID, currentUser(runtime).ID, "appcenter_developer", dTitle, dBody, "/apps/developer")
	plugin.OK(w, map[string]any{"status": next})
}

func (s *service) adminApps(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	status := strings.TrimSpace(req.URL.Query().Get("status"))
	if status != "" && !IsAppStatus(status) {
		plugin.Fail(w, http.StatusBadRequest, "应用状态无效")
		return
	}
	query := s.DB(runtime).Preload("Owner").Preload("Versions").Order("updated_at desc, id desc")
	if status != "" {
		query = query.Where("status = ?", status)
	}
	var items []App
	if err := query.Find(&items).Error; err != nil {
		plugin.Fail(w, http.StatusInternalServerError, "应用列表读取失败")
		return
	}
	plugin.OK(w, map[string]any{"items": items})
}

func (s *service) adminUpdateApp(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	id, ok := pathID(w, req, "id")
	if !ok {
		return
	}
	var input struct {
		Featured *bool `json:"featured"`
	}
	if err := decodeJSON(w, req, &input); err != nil {
		plugin.Fail(w, http.StatusBadRequest, err.Error())
		return
	}
	if input.Featured == nil {
		plugin.Fail(w, http.StatusBadRequest, "没有需要更新的字段")
		return
	}
	db := s.DB(runtime)
	var app App
	if err := db.First(&app, id).Error; err != nil {
		plugin.Fail(w, http.StatusNotFound, "应用不存在")
		return
	}
	if err := db.Model(&App{}).Where("id = ?", app.ID).Update("featured", *input.Featured).Error; err != nil {
		plugin.Fail(w, http.StatusInternalServerError, "应用更新失败")
		return
	}
	trackAudit(db, currentUser(runtime).ID, "appcenter.app.update", "appcenter_app", app.ID, "设置推荐："+boolText(*input.Featured))
	plugin.OK(w, s.appWithVersions(db, app.ID))
}

func (s *service) adminReviewApp(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	id, ok := pathID(w, req, "id")
	if !ok {
		return
	}
	var input reviewRequest
	if err := decodeJSON(w, req, &input); err != nil {
		plugin.Fail(w, http.StatusBadRequest, err.Error())
		return
	}
	input.Action = strings.ToLower(strings.TrimSpace(input.Action))
	input.Note = text(input.Note, 500)
	if input.Note == "" && input.Action == "reject" {
		plugin.Fail(w, http.StatusBadRequest, "拒绝应用时请填写审核说明")
		return
	}
	db := s.DB(runtime)
	var app App
	if err := db.First(&app, id).Error; err != nil {
		plugin.Fail(w, http.StatusNotFound, "应用不存在")
		return
	}
	if app.Status != AppPending {
		plugin.Fail(w, http.StatusConflict, "当前应用不在待审状态")
		return
	}
	now := time.Now()
	nextStatus := AppPublished
	versionStatus := VersionPublished
	if input.Action == "reject" {
		nextStatus = AppRejected
		versionStatus = VersionRejected
	} else if input.Action != "approve" {
		plugin.Fail(w, http.StatusBadRequest, "审核动作无效")
		return
	}
	// 应用首次上架的应用级审核会一次性发布当前所有待审版本（含 beta），
	// 之后新增的版本只走版本级审核；两种审核都不改 channel 字段。
	err := db.Transaction(func(tx *gorm.DB) error {
		updates := map[string]any{
			"status": nextStatus, "review_note": input.Note,
			"reviewed_by": currentUser(runtime).ID, "reviewed_at": &now,
		}
		if nextStatus == AppPublished {
			updates["published_at"] = &now
		}
		if err := tx.Model(&App{}).Where("id = ?", app.ID).Updates(updates).Error; err != nil {
			return err
		}
		return tx.Model(&AppVersion{}).Where("app_id = ? AND status = ?", app.ID, VersionPending).Updates(map[string]any{
			"status": versionStatus, "review_note": input.Note,
			"reviewed_by": currentUser(runtime).ID, "reviewed_at": &now,
			"published_at": func() *time.Time {
				if versionStatus == VersionPublished {
					return &now
				}
				return nil
			}(),
		}).Error
	})
	if err != nil {
		plugin.Fail(w, http.StatusInternalServerError, "应用审核失败")
		return
	}
	trackAudit(db, currentUser(runtime).ID, "appcenter.app.review", "appcenter_app", app.ID, input.Action+" "+input.Note)
	if nextStatus == AppPublished {
		notifyPublisher(db, app.OwnerID, currentUser(runtime).ID, "appcenter_app",
			"应用《"+app.Name+"》已发布", "审核通过，你的应用已上架，成员可在应用中心浏览与下载。", "/apps/developer")
	} else {
		notifyPublisher(db, app.OwnerID, currentUser(runtime).ID, "appcenter_app",
			"应用《"+app.Name+"》未通过审核", "审核说明："+firstNonEmpty(input.Note, "请修改后重新提交。"), "/apps/developer")
	}
	plugin.OK(w, map[string]any{"status": nextStatus})
}

func (s *service) adminReviewVersion(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	appID, ok := pathID(w, req, "id")
	if !ok {
		return
	}
	versionID, ok := pathID(w, req, "versionId")
	if !ok {
		return
	}
	var input reviewRequest
	if err := decodeJSON(w, req, &input); err != nil {
		plugin.Fail(w, http.StatusBadRequest, err.Error())
		return
	}
	input.Action = strings.ToLower(strings.TrimSpace(input.Action))
	input.Note = text(input.Note, 500)
	if input.Note == "" && input.Action == "reject" {
		plugin.Fail(w, http.StatusBadRequest, "拒绝版本时请填写审核说明")
		return
	}
	db := s.DB(runtime)
	var app App
	if err := db.First(&app, appID).Error; err != nil {
		plugin.Fail(w, http.StatusNotFound, "应用不存在")
		return
	}
	if app.Status != AppPublished {
		plugin.Fail(w, http.StatusConflict, "请先审核应用")
		return
	}
	var release AppVersion
	if err := db.Where("id = ? AND app_id = ?", versionID, app.ID).First(&release).Error; err != nil {
		plugin.Fail(w, http.StatusNotFound, "版本不存在")
		return
	}
	if release.Status != VersionPending {
		plugin.Fail(w, http.StatusConflict, "当前版本不在待审状态")
		return
	}
	now := time.Now()
	nextStatus := VersionPublished
	if input.Action == "reject" {
		nextStatus = VersionRejected
	} else if input.Action != "approve" {
		plugin.Fail(w, http.StatusBadRequest, "审核动作无效")
		return
	}
	updates := map[string]any{
		"status": nextStatus, "review_note": input.Note,
		"reviewed_by": currentUser(runtime).ID, "reviewed_at": &now,
	}
	if nextStatus == VersionPublished {
		updates["published_at"] = &now
	}
	if err := db.Model(&AppVersion{}).Where("id = ?", release.ID).Updates(updates).Error; err != nil {
		plugin.Fail(w, http.StatusInternalServerError, "版本审核失败")
		return
	}
	// 版本级审核只改这一行：通过后仅该版本可被下载，另一通道的最新版本
	// 完全不受影响。
	trackAudit(db, currentUser(runtime).ID, "appcenter.version.review", "appcenter_app", app.ID,
		input.Action+" "+release.Version+channelLabel(release.Channel)+" "+input.Note)
	if nextStatus == VersionPublished {
		notifyPublisher(db, app.OwnerID, currentUser(runtime).ID, "appcenter_version",
			"应用《"+app.Name+"》v"+release.Version+channelLabel(release.Channel)+" 已发布",
			"新版本审核通过，现已可被下载。", "/apps/developer")
	} else {
		notifyPublisher(db, app.OwnerID, currentUser(runtime).ID, "appcenter_version",
			"应用《"+app.Name+"》v"+release.Version+channelLabel(release.Channel)+" 未通过审核",
			"审核说明："+firstNonEmpty(input.Note, "请修改后重新提交。"), "/apps/developer")
	}
	plugin.OK(w, map[string]any{"status": nextStatus})
}

func (s *service) adminArchiveVersion(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	appID, ok := pathID(w, req, "id")
	if !ok {
		return
	}
	versionID, ok := pathID(w, req, "versionId")
	if !ok {
		return
	}
	db := s.DB(runtime)
	var app App
	if err := db.First(&app, appID).Error; err != nil {
		plugin.Fail(w, http.StatusNotFound, "应用不存在")
		return
	}
	var release AppVersion
	if err := db.Where("id = ? AND app_id = ?", versionID, app.ID).First(&release).Error; err != nil {
		plugin.Fail(w, http.StatusNotFound, "版本不存在")
		return
	}
	if release.Status == VersionArchived {
		plugin.Fail(w, http.StatusConflict, "版本已下架")
		return
	}
	if release.Status == VersionPending {
		plugin.Fail(w, http.StatusConflict, "待审版本请先完成审核")
		return
	}
	if err := db.Model(&AppVersion{}).Where("id = ?", release.ID).Update("status", VersionArchived).Error; err != nil {
		plugin.Fail(w, http.StatusInternalServerError, "版本下架失败")
		return
	}
	trackAudit(db, currentUser(runtime).ID, "appcenter.version.archive", "appcenter_app", app.ID,
		"下架版本 "+release.Version+channelLabel(release.Channel))
	plugin.OK(w, map[string]any{"status": VersionArchived})
}

func pathID(w http.ResponseWriter, req *http.Request, name string) (uint, bool) {
	value, err := strconv.ParseUint(chi.URLParam(req, name), 10, 64)
	if err != nil || value == 0 {
		plugin.Fail(w, http.StatusBadRequest, "编号无效")
		return 0, false
	}
	return uint(value), true
}

func boolText(value bool) string {
	if value {
		return "true"
	}
	return "false"
}
