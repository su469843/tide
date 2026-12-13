//go:build tidehub

package appcenter

import (
	"fmt"
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

type developerRequest struct {
	DisplayName string `json:"displayName"`
	RealName    string `json:"realName"`
	Contact     string `json:"contact"`
	Experience  string `json:"experience"`
	Portfolio   string `json:"portfolio"`
}

type appRequest struct {
	Name           string `json:"name"`
	Slug           string `json:"slug"`
	Kind           string `json:"kind"`
	Summary        string `json:"summary"`
	Description    string `json:"description"`
	Homepage       string `json:"homepage"`
	RepoURL        string `json:"repoUrl"`
	License        string `json:"license"`
	Version        string `json:"version"`
	MinTideVersion string `json:"minTideVersion"`
	MaxTideVersion string `json:"maxTideVersion"`
	DownloadURL    string `json:"downloadUrl"`
	SHA256         string `json:"sha256"`
	Changelog      string `json:"changelog"`
	// Channel 是首个版本的发布通道：stable（默认）或 beta，非法值回落 stable。
	Channel    string `json:"channel"`
	PriceCoins int    `json:"priceCoins"`
	Draft      bool   `json:"draft"`
}

type versionRequest struct {
	Version        string `json:"version"`
	MinTideVersion string `json:"minTideVersion"`
	MaxTideVersion string `json:"maxTideVersion"`
	DownloadURL    string `json:"downloadUrl"`
	SHA256         string `json:"sha256"`
	Changelog      string `json:"changelog"`
	// Channel 是发布通道：stable（默认）或 beta，非法值回落 stable。
	Channel string `json:"channel"`
}

func (s *service) applyDeveloper(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	settings := s.settings(runtime)
	if !isHub(settings) {
		plugin.Fail(w, http.StatusForbidden, "当前实例为只读应用目录")
		return
	}
	user := currentUser(runtime)
	if user == nil {
		plugin.Fail(w, http.StatusUnauthorized, "请先登录")
		return
	}
	var input developerRequest
	if err := decodeJSON(w, req, &input); err != nil {
		plugin.Fail(w, http.StatusBadRequest, err.Error())
		return
	}
	input.DisplayName = text(input.DisplayName, 60)
	input.RealName = text(input.RealName, 60)
	input.Contact = text(input.Contact, 160)
	input.Experience = text(input.Experience, 2000)
	input.Portfolio = text(input.Portfolio, 255)
	if err := validateDeveloper(input); err != nil {
		plugin.Fail(w, http.StatusBadRequest, err.Error())
		return
	}

	db := s.DB(runtime)
	var developer Developer
	err := db.Where("user_id = ?", user.ID).First(&developer).Error
	if err == nil {
		if developer.Status == DeveloperPending {
			plugin.Fail(w, http.StatusConflict, "开发者认证正在审核中")
			return
		}
		if developer.Status == DeveloperApproved {
			plugin.Fail(w, http.StatusConflict, "开发者认证已通过")
			return
		}
		developer.DisplayName = input.DisplayName
		developer.RealName = input.RealName
		developer.Contact = input.Contact
		developer.Experience = input.Experience
		developer.Portfolio = input.Portfolio
		developer.Status = DeveloperPending
		developer.ReviewNote = ""
		developer.ReviewedBy = 0
		developer.ReviewedAt = nil
		if err := db.Save(&developer).Error; err != nil {
			plugin.Fail(w, http.StatusInternalServerError, "开发者认证提交失败")
			return
		}
	} else if err != gorm.ErrRecordNotFound {
		plugin.Fail(w, http.StatusInternalServerError, "开发者认证读取失败")
		return
	} else {
		developer = Developer{
			UserID: user.ID, DisplayName: input.DisplayName, RealName: input.RealName,
			Contact: input.Contact, Experience: input.Experience, Portfolio: input.Portfolio,
			Status: DeveloperPending,
		}
		if err := db.Create(&developer).Error; err != nil {
			plugin.Fail(w, http.StatusInternalServerError, "开发者认证提交失败")
			return
		}
	}
	trackAudit(db, user.ID, "appcenter.developer.apply", "appcenter_developer", developer.ID, "提交开发者认证")
	plugin.OK(w, developer)
}

func (s *service) createApp(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	settings := s.settings(runtime)
	if !isHub(settings) {
		plugin.Fail(w, http.StatusForbidden, "当前实例为只读应用目录")
		return
	}
	user, developer, ok := s.publisher(w, runtime)
	if !ok {
		return
	}
	var input appRequest
	if err := decodeJSON(w, req, &input); err != nil {
		plugin.Fail(w, http.StatusBadRequest, err.Error())
		return
	}
	app, release, err := validateNewApp(input)
	if err != nil {
		plugin.Fail(w, http.StatusBadRequest, err.Error())
		return
	}
	if app.Kind == KindPlugin && !validAuthorSlug(app.Slug) {
		plugin.Fail(w, http.StatusBadRequest, "插件标识需为 作者标识_插件名称，例如 tide_music-search")
		return
	}
	if input.PriceCoins < 0 || input.PriceCoins > 1000000 {
		plugin.Fail(w, http.StatusBadRequest, "下载价格需为 0-1000000")
		return
	}
	app.PriceCoins = input.PriceCoins
	db := s.DB(runtime)
	var count int64
	db.Model(&App{}).Where("slug = ?", app.Slug).Count(&count)
	if count > 0 {
		plugin.Fail(w, http.StatusConflict, "应用标识已被使用")
		return
	}
	app.OwnerID = user.ID
	// 新建应用一律先落为草稿；draft=false（保存并提交）时在同一个事务里
	// 再走一次 submitForReview，保证 pending 状态只有一个入口，避免出现
	// 「创建即 pending、却无法再 submit 也无法补充版本」的死状态。
	app.Status = AppDraft
	release.Status = VersionPending
	err = db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&app).Error; err != nil {
			return err
		}
		release.AppID = app.ID
		if err := tx.Create(&release).Error; err != nil {
			return err
		}
		if !input.Draft {
			return submitForReview(tx, app.ID)
		}
		return nil
	})
	if err != nil {
		plugin.Fail(w, http.StatusInternalServerError, "应用创建失败")
		return
	}
	trackAudit(db, user.ID, "appcenter.app.create", "appcenter_app", app.ID, fmt.Sprintf("创建应用 %s，开发者 %d", app.Slug, developer.ID))
	plugin.OK(w, s.appWithVersions(db, app.ID))
}

func (s *service) updateApp(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	if !isHub(s.settings(runtime)) {
		plugin.Fail(w, http.StatusForbidden, "当前实例为只读应用目录")
		return
	}
	user, _, ok := s.publisher(w, runtime)
	if !ok {
		return
	}
	app, ok := s.ownedApp(w, req, runtime, user.ID)
	if !ok {
		return
	}
	if app.Status != AppDraft && app.Status != AppRejected {
		plugin.Fail(w, http.StatusConflict, "当前状态不可修改应用资料")
		return
	}
	var input appRequest
	if err := decodeJSON(w, req, &input); err != nil {
		plugin.Fail(w, http.StatusBadRequest, err.Error())
		return
	}
	fields, err := validateAppMeta(input)
	if err != nil {
		plugin.Fail(w, http.StatusBadRequest, err.Error())
		return
	}
	if input.PriceCoins < 0 || input.PriceCoins > 1000000 {
		plugin.Fail(w, http.StatusBadRequest, "下载价格需为 0-1000000")
		return
	}
	db := s.DB(runtime)
	var count int64
	db.Model(&App{}).Where("slug = ? AND id <> ?", fields.Slug, app.ID).Count(&count)
	if count > 0 {
		plugin.Fail(w, http.StatusConflict, "应用标识已被使用")
		return
	}
	if err := db.Model(&App{}).Where("id = ?", app.ID).Updates(map[string]any{
		"name": fields.Name, "slug": fields.Slug, "kind": fields.Kind,
		"summary": fields.Summary, "description": fields.Description,
		"homepage": fields.Homepage, "repo_url": fields.RepoURL, "license": fields.License,
		"price_coins": input.PriceCoins,
	}).Error; err != nil {
		plugin.Fail(w, http.StatusInternalServerError, "应用保存失败")
		return
	}
	trackAudit(db, user.ID, "appcenter.app.update", "appcenter_app", app.ID, "更新应用资料 "+fields.Slug)
	plugin.OK(w, s.appWithVersions(db, app.ID))
}

func (s *service) createVersion(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	if !isHub(s.settings(runtime)) {
		plugin.Fail(w, http.StatusForbidden, "当前实例为只读应用目录")
		return
	}
	user, _, ok := s.publisher(w, runtime)
	if !ok {
		return
	}
	app, ok := s.ownedApp(w, req, runtime, user.ID)
	if !ok {
		return
	}
	if app.Status == AppArchived || app.Status == AppPending {
		plugin.Fail(w, http.StatusConflict, "当前状态不可提交新版本")
		return
	}
	var input versionRequest
	if err := decodeJSON(w, req, &input); err != nil {
		plugin.Fail(w, http.StatusBadRequest, err.Error())
		return
	}
	release, err := validateVersion(input)
	if err != nil {
		plugin.Fail(w, http.StatusBadRequest, err.Error())
		return
	}
	db := s.DB(runtime)
	// 唯一性按 (应用, 通道, 版本号) 判断：stable 与 beta 可以各自发布
	// 同一个版本号（例如 stable 1.2.0 与 beta 1.2.0 并行）。
	var count int64
	channelScope(db.Model(&AppVersion{}).Where("app_id = ? AND version = ?", app.ID, release.Version), release.Channel).
		Count(&count)
	if count > 0 {
		plugin.Fail(w, http.StatusConflict, "该通道下版本号已存在")
		return
	}
	release.AppID = app.ID
	release.Status = VersionPending
	if err := db.Create(&release).Error; err != nil {
		plugin.Fail(w, http.StatusInternalServerError, "版本创建失败")
		return
	}
	trackAudit(db, user.ID, "appcenter.version.create", "appcenter_app", app.ID,
		"提交版本 "+release.Version+channelLabel(release.Channel))
	plugin.OK(w, s.appWithVersions(db, app.ID))
}

// submitForReview 把草稿/被拒应用送进待审队列，并清空上一轮审核痕迹。
// 创建（保存并提交）与 /submit 共用这一处状态迁移，避免两条路径写出不一致的
// pending 状态。
func submitForReview(tx *gorm.DB, appID uint) error {
	return tx.Model(&App{}).Where("id = ?", appID).Updates(map[string]any{
		"status": AppPending, "review_note": "", "reviewed_by": 0, "reviewed_at": nil,
	}).Error
}

func (s *service) submitApp(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	if !isHub(s.settings(runtime)) {
		plugin.Fail(w, http.StatusForbidden, "当前实例为只读应用目录")
		return
	}
	user, _, ok := s.publisher(w, runtime)
	if !ok {
		return
	}
	app, ok := s.ownedApp(w, req, runtime, user.ID)
	if !ok {
		return
	}
	if app.Status != AppDraft && app.Status != AppRejected && app.Status != AppPending {
		plugin.Fail(w, http.StatusConflict, "当前状态不可提交审核")
		return
	}
	db := s.DB(runtime)
	var pending int64
	db.Model(&AppVersion{}).Where("app_id = ? AND status = ?", app.ID, VersionPending).Count(&pending)
	if pending == 0 {
		plugin.Fail(w, http.StatusBadRequest, "请先添加待审版本")
		return
	}
	if app.Status == AppPending {
		// 已在待审队列：重复提交按幂等成功返回当前应用，而不是 409。
		plugin.OK(w, s.appWithVersions(db, app.ID))
		return
	}
	if err := submitForReview(db, app.ID); err != nil {
		plugin.Fail(w, http.StatusInternalServerError, "提交审核失败")
		return
	}
	trackAudit(db, user.ID, "appcenter.app.submit", "appcenter_app", app.ID, "提交应用审核")
	plugin.OK(w, s.appWithVersions(db, app.ID))
}

func (s *service) archiveApp(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	if !isHub(s.settings(runtime)) {
		plugin.Fail(w, http.StatusForbidden, "当前实例为只读应用目录")
		return
	}
	user := currentUser(runtime)
	if user == nil {
		plugin.Fail(w, http.StatusUnauthorized, "请先登录")
		return
	}
	app, ok := s.ownedApp(w, req, runtime, user.ID)
	if !ok {
		return
	}
	db := s.DB(runtime)
	if err := db.Model(&App{}).Where("id = ?", app.ID).Update("status", AppArchived).Error; err != nil {
		plugin.Fail(w, http.StatusInternalServerError, "应用归档失败")
		return
	}
	trackAudit(db, user.ID, "appcenter.app.archive", "appcenter_app", app.ID, "归档应用 "+app.Slug)
	plugin.OK(w, map[string]any{"archived": true})
}

func (s *service) publisher(w http.ResponseWriter, runtime *plugin.Context) (*store.User, *Developer, bool) {
	user := currentUser(runtime)
	if user == nil {
		plugin.Fail(w, http.StatusUnauthorized, "请先登录")
		return nil, nil, false
	}
	var developer Developer
	if err := s.DB(runtime).Where("user_id = ? AND status = ?", user.ID, DeveloperApproved).First(&developer).Error; err != nil {
		plugin.Fail(w, http.StatusForbidden, "请先完成开发者认证")
		return nil, nil, false
	}
	return user, &developer, true
}

func (s *service) ownedApp(w http.ResponseWriter, req *http.Request, runtime *plugin.Context, ownerID uint) (*App, bool) {
	id, err := strconv.ParseUint(chi.URLParam(req, "id"), 10, 64)
	if err != nil || id == 0 {
		plugin.Fail(w, http.StatusBadRequest, "应用编号无效")
		return nil, false
	}
	var app App
	if err := s.DB(runtime).Where("id = ? AND owner_id = ?", id, ownerID).First(&app).Error; err != nil {
		plugin.Fail(w, http.StatusNotFound, "应用不存在")
		return nil, false
	}
	return &app, true
}

func (s *service) appWithVersions(db *gorm.DB, id uint) *App {
	var app App
	_ = db.Where("id = ?", id).Preload("Versions").First(&app).Error
	return &app
}
