package appcenter

import (
	"net/http"

	"github.com/hk0/tide/internal/plugin"
)

func (s *service) me(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	user := currentUser(runtime)
	if user == nil {
		plugin.Fail(w, http.StatusUnauthorized, "请先登录")
		return
	}
	db := s.DB(runtime)
	var developer Developer
	hasDeveloper := db.Where("user_id = ?", user.ID).First(&developer).Error == nil
	var apps []App
	_ = db.Where("owner_id = ?", user.ID).Preload("Versions").Order("updated_at desc").Find(&apps).Error
	out := map[string]any{
		"developer": nil,
		"apps":      apps,
		"mode":      modeOf(s.settings(runtime)),
	}
	if hasDeveloper {
		out["developer"] = developer
	}
	plugin.OK(w, out)
}

func (s *service) myApps(w http.ResponseWriter, req *http.Request, runtime *plugin.Context) {
	user := currentUser(runtime)
	if user == nil {
		plugin.Fail(w, http.StatusUnauthorized, "请先登录")
		return
	}
	var apps []App
	if err := s.DB(runtime).Where("owner_id = ?", user.ID).Preload("Versions").
		Order("updated_at desc").Find(&apps).Error; err != nil {
		plugin.Fail(w, http.StatusInternalServerError, "应用列表读取失败")
		return
	}
	plugin.OK(w, map[string]any{"items": apps})
}
