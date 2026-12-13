package api

import (
	"context"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"

	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

const dateLayout = "2006-01-02"

type interactionSettings struct {
	Enabled       bool   `json:"enabled"`
	Mode          string `json:"mode"`
	Points        int    `json:"points"`
	StreakBonus   int    `json:"streakBonus"`
	CaptionOn     bool   `json:"captchaOn"`
	MaxStreakMult int    `json:"maxStreakMult"`
}

func normalizeCheckinMode(mode string) string {
	if strings.ToLower(strings.TrimSpace(mode)) == "manual" {
		return "manual"
	}
	return "auto"
}

func defaultInteractionSettings() interactionSettings {
	return interactionSettings{Enabled: true, Mode: "auto", Points: 3, StreakBonus: 1, MaxStreakMult: 6}
}

func readInteractionSettings(db *gorm.DB) interactionSettings {
	def := defaultInteractionSettings()
	readInt := func(key string, fallback int) int {
		if v, err := strconv.Atoi(strings.TrimSpace(store.GetSetting(db, key, ""))); err == nil {
			return v
		}
		return fallback
	}
	return interactionSettings{
		Enabled:       store.GetSetting(db, "interaction.checkin_enabled", "true") == "true",
		Mode:          normalizeCheckinMode(store.GetSetting(db, "interaction.checkin_mode", "auto")),
		Points:        readInt("interaction.checkin_points", def.Points),
		StreakBonus:   readInt("interaction.checkin_bonus", def.StreakBonus),
		CaptionOn:     store.GetSetting(db, "interaction.checkin_captcha", "false") == "true",
		MaxStreakMult: readInt("interaction.checkin_max_streak", def.MaxStreakMult),
	}
}

type checkinTask struct {
	ID       uint   `json:"id"`
	Title    string `json:"title"`
	Action   string `json:"action"`
	Goal     int    `json:"goal"`
	Reward   int    `json:"reward"`
	Period   string `json:"period"`
	Progress int    `json:"progress"`
	Claimed  bool   `json:"claimed"`
}

type checkinStatus struct {
	Enabled     bool            `json:"enabled"`
	Mode        string          `json:"mode"`
	CheckedIn   bool            `json:"checkedIn"`
	Streak      int             `json:"streak"`
	Points      int             `json:"points"`
	Balance     int             `json:"balance"`
	TodayPoints int             `json:"todayPoints"`
	CaptchaOn   bool            `json:"captchaOn"`
	Tasks       []checkinTask   `json:"tasks"`
	History     []store.CheckIn `json:"history"`
}

func actionCount(db *gorm.DB, userID uint, action, periodKey string, since time.Time) int64 {
	if userID == 0 {
		return 0
	}
	var n int64
	switch action {
	case "checkin":
		db.Model(&store.CheckIn{}).Where("user_id = ? AND day = ?", userID, periodKey).Count(&n)
		return n
	case "post", "topic":
		db.Model(&store.Topic{}).Where("user_id = ? AND created_at >= ? AND deleted = ?", userID, since, false).Count(&n)
		return n
	case "reply":
		db.Model(&store.Post{}).Where("user_id = ? AND created_at >= ?", userID, since).Count(&n)
		return n
	}
	return 0
}

func periodStart(task store.InteractionTask, day string) string {
	if task.Period == "once" {
		return task.CreatedAt.Format(dateLayout)
	}
	return day
}

func claimedKey(task store.InteractionTask, day string) string {
	if task.Period == "once" {
		return "once"
	}
	return day
}

func buildCheckinTasks(db *gorm.DB, userID uint, cfg interactionSettings, day string, loc *time.Location) []checkinTask {
	var tasks []store.InteractionTask
	db.Where("enabled = ?", true).Order("position asc, id asc").Find(&tasks)
	startOfDay, _ := time.ParseInLocation(dateLayout, day, loc)
	out := make([]checkinTask, 0, len(tasks))
	for _, t := range tasks {
		since := startOfDay
		if t.Period == "once" && t.CreatedAt.After(since) {
			since = t.CreatedAt
		}
		progress := int(actionCount(db, userID, t.Action, day, since))
		if t.Action == "checkin" && t.Period == "daily" {
			progress = int(actionCount(db, userID, "checkin", day, since))
		}
		claimed := false
		if userID > 0 {
			var n int64
			db.Model(&store.TaskClaim{}).Where("user_id = ? AND task_id = ? AND period_key = ?", userID, t.ID, claimedKey(t, day)).Count(&n)
			claimed = n > 0
		}
		out = append(out, checkinTask{
			ID: t.ID, Title: t.Title, Action: t.Action, Goal: t.Goal, Reward: t.Reward,
			Period: t.Period, Progress: progress, Claimed: claimed,
		})
	}
	return out
}

func (s *Server) getCheckin(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	if db == nil {
		fail(w, http.StatusServiceUnavailable, "站点尚未安装")
		return
	}
	cfg := readInteractionSettings(db)
	u := currentUser(r)
	userID := uint(0)
	if u != nil {
		userID = u.ID
	}
	day := s.now().Format(dateLayout)
	resp := checkinStatus{
		Enabled: cfg.Enabled, Mode: cfg.Mode, CaptchaOn: cfg.CaptionOn, Points: cfg.Points,
		Tasks:   buildCheckinTasks(db, userID, cfg, day, s.siteLoc()),
		History: []store.CheckIn{},
	}
	if resp.Tasks == nil {
		resp.Tasks = []checkinTask{}
	}
	if userID > 0 {
		var today store.CheckIn
		if err := db.Where("user_id = ? AND day = ?", userID, day).First(&today).Error; err == nil {
			resp.CheckedIn = true
			resp.Streak = today.Streak
			resp.TodayPoints = today.Points
		}
		var profile store.User
		if err := db.Select("points").First(&profile, userID).Error; err == nil {
			resp.Balance = profile.Points
		}
		var history []store.CheckIn
		db.Where("user_id = ?", userID).Order("day desc").Limit(14).Find(&history)
		if history != nil {
			resp.History = history
		}
	}
	ok(w, resp)
}

type checkinAward struct {
	Title  string `json:"title"`
	Reward int    `json:"reward"`
}

func (s *Server) createCheckin(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	cfg := readInteractionSettings(db)
	if !cfg.Enabled {
		fail(w, http.StatusForbidden, "签到功能未开启")
		return
	}
	var req struct {
		CaptchaToken string `json:"captchaToken"`
	}
	_ = decode(r, &req)
	if cfg.CaptionOn && !s.requireCaptchaToken(w, r, "checkin", req.CaptchaToken) {
		return
	}
	u := currentUser(r)
	res, err := s.settleCheckin(u.ID, cfg)
	if err != nil {
		fail(w, http.StatusInternalServerError, "签到失败，请稍后再试")
		return
	}
	ok(w, res)
}

func (s *Server) settleSessionCheckin(sess *store.Session, userID uint, cfg interactionSettings) (map[string]any, error) {
	if sess == nil || !cfg.Enabled || cfg.Mode != "auto" || sess.CheckInDay == s.now().Format(dateLayout) {
		return nil, nil
	}
	res, err := s.settleCheckin(userID, cfg)
	if err != nil {
		return nil, err
	}
	sess.CheckInDay = s.now().Format(dateLayout)
	s.DB().Model(&store.Session{}).Where("token = ?", sess.Token).UpdateColumn("check_in_day", sess.CheckInDay)
	return res, nil
}

func (s *Server) settleCheckin(userID uint, cfg interactionSettings) (map[string]any, error) {
	db := s.DB()
	day := s.now().Format(dateLayout)
	var existing store.CheckIn
	if err := db.Where("user_id = ? AND day = ?", userID, day).First(&existing).Error; err == nil {
		var balance int
		db.Model(&store.User{}).Where("id = ?", userID).Select("points").Scan(&balance)
		return map[string]any{"checkedIn": true, "streak": existing.Streak, "todayPoints": existing.Points, "balance": balance, "awarded": []checkinAward{}, "duplicate": true}, nil
	}
	streak := 1
	yesterday := s.now().AddDate(0, 0, -1).Format(dateLayout)
	var prev store.CheckIn
	if err := db.Where("user_id = ? AND day = ?", userID, yesterday).First(&prev).Error; err == nil {
		streak = prev.Streak + 1
	}
	mult := streak - 1
	if mult > cfg.MaxStreakMult {
		mult = cfg.MaxStreakMult
	}
	if mult < 0 {
		mult = 0
	}
	points := cfg.Points + cfg.StreakBonus*mult
	record := store.CheckIn{UserID: userID, Day: day, Points: points, Streak: streak, CreatedAt: time.Now()}
	if err := db.Create(&record).Error; err != nil {
		return nil, err
	}
	total := points
	awarded := []checkinAward{}
	var tasks []store.InteractionTask
	db.Where("enabled = ?", true).Order("position asc, id asc").Find(&tasks)
	startOfDay, _ := time.ParseInLocation(dateLayout, day, s.siteLoc())
	for _, t := range tasks {
		since := startOfDay
		if t.Period == "once" && t.CreatedAt.After(since) {
			since = t.CreatedAt
		}
		progress := int(actionCount(db, userID, t.Action, day, since))
		if progress < t.Goal {
			continue
		}
		key := claimedKey(t, day)
		claim := store.TaskClaim{UserID: userID, TaskID: t.ID, PeriodKey: key, Reward: t.Reward, CreatedAt: time.Now()}
		if err := db.Create(&claim).Error; err != nil {
			continue
		}
		total += t.Reward
		awarded = append(awarded, checkinAward{Title: t.Title, Reward: t.Reward})
	}
	db.Model(&store.User{}).Where("id = ?", userID).UpdateColumn("points", gorm.Expr("COALESCE(points, 0) + ?", total))
	var balance int
	db.Model(&store.User{}).Where("id = ?", userID).Select("points").Scan(&balance)
	s.audit(userID, "interaction.checkin", "user", userID, "每日签到")
	s.emitPlugin(context.Background(), plugin.HookCheckinAfter, plugin.CheckinAfterPayload{
		UserID: userID, Day: day, Points: points, Streak: streak,
	}, nil)
	return map[string]any{
		"checkedIn": true, "streak": streak, "todayPoints": points, "balance": balance,
		"awarded": awarded, "tasks": buildCheckinTasks(db, userID, cfg, day, s.siteLoc()),
	}, nil
}

type interactionStats struct {
	Settings interactionSettings     `json:"settings"`
	Tasks    []store.InteractionTask `json:"tasks"`
	Recent   []store.CheckIn         `json:"recent"`
	Days     []interactionDay        `json:"days"`
	Today    interactionTotals       `json:"today"`
	Total    interactionTotals       `json:"total"`
}
type interactionDay struct {
	Day     string `json:"day"`
	Checkin int64  `json:"checkin"`
	Topics  int64  `json:"topics"`
	Posts   int64  `json:"posts"`
}
type interactionTotals struct {
	Checkin int64 `json:"checkin"`
	Topics  int64 `json:"topics"`
	Posts   int64 `json:"posts"`
	Users   int64 `json:"users"`
	Points  int64 `json:"points"`
}

func (s *Server) adminGetInteractions(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	days := 14
	if v, err := strconv.Atoi(r.URL.Query().Get("days")); err == nil && v >= 3 && v <= 90 {
		days = v
	}
	resp := interactionStats{Settings: readInteractionSettings(db), Days: []interactionDay{}}
	db.Order("position asc, id asc").Find(&resp.Tasks)
	if resp.Tasks == nil {
		resp.Tasks = []store.InteractionTask{}
	}
	db.Preload("User").Order("created_at desc").Limit(30).Find(&resp.Recent)
	if resp.Recent == nil {
		resp.Recent = []store.CheckIn{}
	}
	today := s.now().Format(dateLayout)
	db.Model(&store.CheckIn{}).Where("day = ?", today).Count(&resp.Today.Checkin)
	db.Model(&store.Topic{}).Where("created_at >= ? AND deleted = ?", s.startOfDay(today), false).Count(&resp.Today.Topics)
	db.Model(&store.Post{}).Where("created_at >= ?", s.startOfDay(today)).Count(&resp.Today.Posts)
	db.Model(&store.CheckIn{}).Count(&resp.Total.Checkin)
	db.Model(&store.Topic{}).Where("deleted = ?", false).Count(&resp.Total.Topics)
	db.Model(&store.Post{}).Count(&resp.Total.Posts)
	db.Model(&store.CheckIn{}).Distinct("user_id").Count(&resp.Total.Users)
	db.Model(&store.User{}).Select("COALESCE(SUM(points),0)").Scan(&resp.Total.Points)
	for i := days - 1; i >= 0; i-- {
		d := s.now().AddDate(0, 0, -i).Format(dateLayout)
		row := interactionDay{Day: d}
		db.Model(&store.CheckIn{}).Where("day = ?", d).Count(&row.Checkin)
		db.Model(&store.Topic{}).Where("created_at >= ? AND created_at < ? AND deleted = ?", s.startOfDay(d), s.startOfDay(d).AddDate(0, 0, 1), false).Count(&row.Topics)
		db.Model(&store.Post{}).Where("created_at >= ? AND created_at < ?", s.startOfDay(d), s.startOfDay(d).AddDate(0, 0, 1)).Count(&row.Posts)
		resp.Days = append(resp.Days, row)
	}
	ok(w, resp)
}

func (s *Server) startOfDay(day string) time.Time {
	t, _ := time.ParseInLocation(dateLayout, day, s.siteLoc())
	return t
}

type interactionSettingsReq struct {
	interactionSettings
}

func (s *Server) adminUpdateInteractionSettings(w http.ResponseWriter, r *http.Request) {
	var req interactionSettingsReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if req.Points < 0 || req.Points > 1000 || req.StreakBonus < 0 || req.StreakBonus > 100 ||
		req.MaxStreakMult < 0 || req.MaxStreakMult > 60 {
		fail(w, http.StatusBadRequest, "奖励数值超出允许范围")
		return
	}
	db := s.DB()
	store.SetSetting(db, "interaction.checkin_enabled", boolStr(req.Enabled))
	store.SetSetting(db, "interaction.checkin_mode", normalizeCheckinMode(req.Mode))
	store.SetSetting(db, "interaction.checkin_points", strconv.Itoa(req.Points))
	store.SetSetting(db, "interaction.checkin_bonus", strconv.Itoa(req.StreakBonus))
	store.SetSetting(db, "interaction.checkin_max_streak", strconv.Itoa(req.MaxStreakMult))
	store.SetSetting(db, "interaction.checkin_captcha", boolStr(req.CaptionOn))
	s.audit(currentUser(r).ID, "interaction.settings", "settings", 0, "更新签到奖励配置")
	ok(w, map[string]any{"saved": true})
}

type interactionTaskReq struct {
	Title    string `json:"title"`
	Action   string `json:"action"`
	Goal     int    `json:"goal"`
	Reward   int    `json:"reward"`
	Period   string `json:"period"`
	Enabled  bool   `json:"enabled"`
	Position int    `json:"position"`
}

var interactionActions = map[string]bool{"checkin": true, "post": true, "reply": true, "topic": true}

func (req *interactionTaskReq) normalize() string {
	req.Title = trim(req.Title)
	req.Action = strings.ToLower(trim(req.Action))
	req.Period = strings.ToLower(trim(req.Period))
	if req.Period != "once" {
		req.Period = "daily"
	}
	if l := len([]rune(req.Title)); l < 2 || l > 60 {
		return "任务标题需为 2-60 字"
	}
	if !interactionActions[req.Action] {
		return "任务类型无效"
	}
	if req.Goal < 1 || req.Goal > 1000 {
		return "目标次数需为 1-1000"
	}
	if req.Reward < 0 || req.Reward > 10000 {
		return "奖励积分需为 0-10000"
	}
	return ""
}

func taskFromReq(req interactionTaskReq) store.InteractionTask {
	return store.InteractionTask{
		Title: req.Title, Action: req.Action, Goal: req.Goal, Reward: req.Reward,
		Period: req.Period, Enabled: req.Enabled, Position: req.Position,
	}
}

func (s *Server) adminCreateInteractionTask(w http.ResponseWriter, r *http.Request) {
	var req interactionTaskReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if msg := req.normalize(); msg != "" {
		fail(w, http.StatusBadRequest, msg)
		return
	}
	task := taskFromReq(req)
	if err := s.DB().Create(&task).Error; err != nil {
		fail(w, http.StatusInternalServerError, "创建任务失败")
		return
	}
	s.audit(currentUser(r).ID, "interaction.task.create", "task", task.ID, "新增互动任务："+task.Title)
	ok(w, task)
}

func (s *Server) adminUpdateInteractionTask(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseUint(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		fail(w, http.StatusBadRequest, "无效的任务编号")
		return
	}
	var req interactionTaskReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if msg := req.normalize(); msg != "" {
		fail(w, http.StatusBadRequest, msg)
		return
	}
	var task store.InteractionTask
	if err := s.DB().First(&task, id).Error; err != nil {
		fail(w, http.StatusNotFound, "任务不存在")
		return
	}
	s.DB().Model(&task).Updates(map[string]any{
		"title": req.Title, "action": req.Action, "goal": req.Goal, "reward": req.Reward,
		"period": req.Period, "enabled": req.Enabled, "position": req.Position,
	})
	s.audit(currentUser(r).ID, "interaction.task.update", "task", task.ID, "更新互动任务："+task.Title)
	ok(w, task)
}

func (s *Server) adminDeleteInteractionTask(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseUint(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		fail(w, http.StatusBadRequest, "无效的任务编号")
		return
	}
	if err := s.DB().Delete(&store.InteractionTask{}, id).Error; err != nil {
		fail(w, http.StatusInternalServerError, "删除任务失败")
		return
	}
	s.audit(currentUser(r).ID, "interaction.task.delete", "task", uint(id), "删除互动任务")
	ok(w, map[string]any{"deleted": true})
}

func (s *Server) publicInteractionInfo(w http.ResponseWriter, r *http.Request) {
	cfg := readInteractionSettings(s.DB())
	ok(w, map[string]any{"enabled": cfg.Enabled})
}
