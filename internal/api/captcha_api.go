package api

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"strings"
	"time"

	"gorm.io/gorm"

	"github.com/hk0/tide/internal/captcha"
	"github.com/hk0/tide/internal/store"
)

const (
	captchaIMGWidth  = 300
	captchaIMGHeight = 220
	captchaTokenTTL  = 2 * time.Minute
)

var captchaModes = []string{"slider", "point", "text", "chars", "math"}

func normalizeCaptchaScene(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "register", "topic", "post", "checkin":
		return strings.ToLower(strings.TrimSpace(raw))
	default:
		return "login"
	}
}

type captchaToken struct {
	Scene   string
	Bind    string
	Expires time.Time
}

type securitySettings struct {
	Enabled      bool     `json:"enabled"`
	Login        bool     `json:"login"`
	Register     bool     `json:"register"`
	Topic        bool     `json:"topic"`
	Post         bool     `json:"post"`
	Modes        []string `json:"modes"`
	SliderRotate bool     `json:"sliderRotate"`
}

func defaultSecuritySettings() securitySettings {
	return securitySettings{Login: true, Register: true, Topic: true, Post: true, Modes: append([]string{}, captchaModes...), SliderRotate: true}
}

func normalizeCaptchaModes(in []string) []string {
	seen := map[string]bool{}
	out := make([]string, 0, len(captchaModes))
	for _, raw := range in {
		m := strings.ToLower(strings.TrimSpace(raw))
		if !seen[m] && containsString(captchaModes, m) {
			seen[m] = true
			out = append(out, m)
		}
	}
	if len(out) == 0 {
		return append([]string{}, captchaModes...)
	}
	return out
}

func readSecuritySettings(db *gorm.DB) securitySettings {
	def := defaultSecuritySettings()
	raw := store.GetSetting(db, "security.captcha_modes", "")
	modes := def.Modes
	if strings.TrimSpace(raw) != "" {
		modes = normalizeCaptchaModes(strings.Split(raw, ","))
	}
	return securitySettings{
		Enabled:      store.GetSetting(db, "security.captcha_enabled", "false") == "true",
		Login:        store.GetSetting(db, "security.captcha_login", "true") == "true",
		Register:     store.GetSetting(db, "security.captcha_register", "true") == "true",
		Topic:        store.GetSetting(db, "security.captcha_topic", "true") == "true",
		Post:         store.GetSetting(db, "security.captcha_post", "true") == "true",
		Modes:        modes,
		SliderRotate: store.GetSetting(db, "security.captcha_slider_rotate", "true") == "true",
	}
}

func (s *Server) sceneNeedsCaptcha(scene string) bool {
	cfg := readSecuritySettings(s.DB())
	if !cfg.Enabled {
		return false
	}
	switch scene {
	case "login":
		return cfg.Login
	case "register":
		return cfg.Register
	case "topic":
		return cfg.Topic
	case "post":
		return cfg.Post
	}
	return false
}

func securityPublic(db *gorm.DB) map[string]any {
	cfg := readSecuritySettings(db)
	return map[string]any{"enabled": cfg.Enabled, "login": cfg.Login, "register": cfg.Register, "topic": cfg.Topic, "post": cfg.Post}
}

func (s *Server) adminGetSecurity(w http.ResponseWriter, r *http.Request) {
	ok(w, readSecuritySettings(s.DB()))
}

func (s *Server) adminUpdateSecurity(w http.ResponseWriter, r *http.Request) {
	var req securitySettings
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	req.Modes = normalizeCaptchaModes(req.Modes)
	db := s.DB()
	store.SetSetting(db, "security.captcha_enabled", boolStr(req.Enabled))
	store.SetSetting(db, "security.captcha_login", boolStr(req.Login))
	store.SetSetting(db, "security.captcha_register", boolStr(req.Register))
	store.SetSetting(db, "security.captcha_topic", boolStr(req.Topic))
	store.SetSetting(db, "security.captcha_post", boolStr(req.Post))
	store.SetSetting(db, "security.captcha_modes", strings.Join(req.Modes, ","))
	store.SetSetting(db, "security.captcha_slider_rotate", boolStr(req.SliderRotate))
	s.invalidateSite()
	s.audit(currentUser(r).ID, "security.update", "settings", 0, "更新行为验证策略")
	ok(w, map[string]any{"saved": true})
}

type captchaChallengeResp struct {
	Type       string  `json:"type"`
	ID         string  `json:"id"`
	Image      string  `json:"image"`
	Prompt     string  `json:"prompt"`
	ExpiresIn  int     `json:"expiresIn"`
	Width      int     `json:"width"`
	Height     int     `json:"height"`
	Thumb      string  `json:"thumb,omitempty"`
	ThumbX     int     `json:"thumbX,omitempty"`
	ThumbY     int     `json:"thumbY,omitempty"`
	ThumbW     int     `json:"thumbW,omitempty"`
	ThumbH     int     `json:"thumbH,omitempty"`
	Rotate     bool    `json:"rotate,omitempty"`
	RotateInit float64 `json:"rotateInit,omitempty"`
	Count      int     `json:"count,omitempty"`
	Length     int     `json:"length,omitempty"`
}

func (s *Server) captchaBind(r *http.Request) string {
	sum := sha256.Sum256([]byte(r.RemoteAddr + "|" + r.UserAgent()))
	return hex.EncodeToString(sum[:8])
}

func (s *Server) captchaChallenge(w http.ResponseWriter, r *http.Request) {
	db := s.DB()
	if db == nil {
		fail(w, http.StatusServiceUnavailable, "站点尚未安装")
		return
	}
	scene := normalizeCaptchaScene(r.URL.Query().Get("scene"))
	if !s.sceneNeedsCaptcha(scene) {
		ok(w, map[string]any{"required": false})
		return
	}
	cfg := readSecuritySettings(db)
	mode := cfg.Modes[0]
	if len(cfg.Modes) > 1 {
		b := make([]byte, 1)
		_, _ = rand.Read(b)
		mode = cfg.Modes[int(b[0])%len(cfg.Modes)]
	}
	bind := s.captchaBind(r)
	switch mode {
	case "slider":
		ch, err := s.capSlider.NewBoundRotateBackdrops(scene, bind, cfg.SliderRotate, nil)
		if err != nil {
			fail(w, http.StatusInternalServerError, "验证码生成失败")
			return
		}
		ok(w, captchaChallengeResp{
			Type: "slider", ID: ch.ID, Image: ch.Image, Thumb: ch.Thumb,
			ThumbX: ch.ThumbX, ThumbY: ch.ThumbY, ThumbW: ch.ThumbW, ThumbH: ch.ThumbH,
			Rotate: ch.Rotate, RotateInit: ch.RotateInit, ExpiresIn: ch.ExpiresIn,
			Width: captchaIMGWidth, Height: captchaIMGHeight,
			Prompt: "拖动滑块完成拼图，并将拼图旋转到正位",
		})
	case "point":
		ch, err := s.capPoint.NewBound(scene, bind)
		if err != nil {
			fail(w, http.StatusInternalServerError, "验证码生成失败")
			return
		}
		ok(w, captchaChallengeResp{
			Type: "point", ID: ch.ID, Image: ch.Image, Prompt: ch.Prompt, Count: ch.Count,
			ExpiresIn: ch.ExpiresIn, Width: captchaIMGWidth, Height: captchaIMGHeight,
		})
	case "text":
		ch, err := s.capText.NewBound(scene, bind)
		if err != nil {
			fail(w, http.StatusInternalServerError, "验证码生成失败")
			return
		}
		ok(w, captchaChallengeResp{
			Type: "text", ID: ch.ID, Image: ch.Image, Prompt: ch.Prompt, Count: ch.Count,
			ExpiresIn: ch.ExpiresIn, Width: captchaIMGWidth, Height: captchaIMGHeight,
		})
	case "math":
		ch, err := s.capInput.NewMathBound(scene, bind)
		if err != nil {
			fail(w, http.StatusInternalServerError, "验证码生成失败")
			return
		}
		ok(w, captchaChallengeResp{
			Type: "math", ID: ch.ID, Image: ch.Image, Prompt: ch.Prompt, Length: ch.Length,
			Width: ch.Width, Height: ch.Height, ExpiresIn: ch.ExpiresIn,
		})
	default:
		ch, err := s.capInput.NewCharsBound(scene, bind)
		if err != nil {
			fail(w, http.StatusInternalServerError, "验证码生成失败")
			return
		}
		ok(w, captchaChallengeResp{
			Type: "chars", ID: ch.ID, Image: ch.Image, Prompt: ch.Prompt, Length: ch.Length,
			Width: ch.Width, Height: ch.Height, ExpiresIn: ch.ExpiresIn,
		})
	}
}

type captchaVerifyReq struct {
	ID         string               `json:"id"`
	Type       string               `json:"type"`
	Scene      string               `json:"scene"`
	X          int                  `json:"x"`
	Y          int                  `json:"y"`
	Rotation   float64              `json:"rotation"`
	TrackWidth float64              `json:"trackWidth"`
	Trail      []captcha.TrailPoint `json:"trail"`
	Clicks     []captcha.Click      `json:"clicks"`
	Value      string               `json:"value"`
}

func captchaReasonText(reason string) string {
	switch reason {
	case "expired", "unknown":
		return "验证已过期，请刷新重试"
	case "context":
		return "网络环境发生变化，请刷新重试"
	case "too_fast":
		return "操作过快，请稍后重试"
	case "rotate":
		return "拼图角度未对准"
	case "miss":
		return "位置偏差过大"
	case "trail_risk", "trail_order", "trail_jump", "trail_fast":
		return "轨迹异常，请重新拖动"
	case "mismatch":
		return "答案不正确"
	case "count":
		return "请按提示完成全部点选"
	case "no_id":
		return "验证已失效，请刷新重试"
	default:
		return "验证未通过，请重试"
	}
}

func (s *Server) captchaVerify(w http.ResponseWriter, r *http.Request) {
	var req captchaVerifyReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	scene := normalizeCaptchaScene(req.Scene)
	if !s.sceneNeedsCaptcha(scene) {
		fail(w, http.StatusBadRequest, "当前场景无需验证")
		return
	}
	bind := s.captchaBind(r)
	var passed bool
	var reason string
	switch req.Type {
	case "slider":
		if s.capSlider.Ref(req.ID) != scene {
			fail(w, http.StatusBadRequest, captchaReasonText("unknown"))
			return
		}
		passed, reason, _ = s.capSlider.VerifyTrailBound(req.ID, req.X, req.Y, req.Rotation, req.Trail, req.TrackWidth, bind)
		if passed {
			passed = s.capSlider.Consume(req.ID)
		}
	case "point":
		if s.capPoint.Ref(req.ID) != scene {
			fail(w, http.StatusBadRequest, captchaReasonText("unknown"))
			return
		}
		passed, reason, _ = s.capPoint.VerifyClicksBound(req.ID, req.Clicks, bind)
		if passed {
			passed = s.capPoint.Consume(req.ID)
		}
	case "text":
		if s.capText.Ref(req.ID) != scene {
			fail(w, http.StatusBadRequest, captchaReasonText("unknown"))
			return
		}
		passed, reason, _ = s.capText.VerifyClicksBound(req.ID, req.Clicks, bind)
		if passed {
			passed = s.capText.Consume(req.ID)
		}
	case "chars", "math":
		if s.capInput.Ref(req.ID) != scene {
			fail(w, http.StatusBadRequest, captchaReasonText("unknown"))
			return
		}
		passed, reason, _ = s.capInput.VerifyInputBound(req.ID, req.Value, bind)
		if passed {
			passed = s.capInput.Consume(req.ID)
		}
	default:
		fail(w, http.StatusBadRequest, "未知的验证类型")
		return
	}
	if !passed {
		ok(w, map[string]any{"ok": false, "reason": reason, "message": captchaReasonText(reason)})
		return
	}
	token := s.issueCaptchaToken(scene, bind)
	ok(w, map[string]any{"ok": true, "token": token})
}

func (s *Server) issueCaptchaToken(scene, bind string) string {
	buf := make([]byte, 24)
	_, _ = rand.Read(buf)
	token := hex.EncodeToString(buf)
	s.capMu.Lock()
	defer s.capMu.Unlock()
	now := time.Now()
	for k, v := range s.capTokens {
		if now.After(v.Expires) {
			delete(s.capTokens, k)
		}
	}
	s.capTokens[token] = captchaToken{Scene: scene, Bind: bind, Expires: now.Add(captchaTokenTTL)}
	return token
}

func (s *Server) consumeCaptchaToken(token, scene, bind string) bool {
	token = strings.TrimSpace(token)
	if token == "" {
		return false
	}
	s.capMu.Lock()
	defer s.capMu.Unlock()
	entry, exists := s.capTokens[token]
	if !exists {
		return false
	}
	delete(s.capTokens, token)
	if time.Now().After(entry.Expires) || entry.Scene != scene || entry.Bind != bind {
		return false
	}
	return true
}

func (s *Server) requireCaptchaToken(w http.ResponseWriter, r *http.Request, scene, token string) bool {
	if !s.sceneNeedsCaptcha(scene) {
		return true
	}
	if !s.consumeCaptchaToken(token, scene, s.captchaBind(r)) {
		fail(w, http.StatusBadRequest, "请先完成安全验证")
		return false
	}
	return true
}
