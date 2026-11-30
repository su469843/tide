package api

import (
	"net/http"
	"strings"
	"unicode/utf8"

	"gorm.io/gorm"

	"github.com/hk0/tide/internal/moderation"
	"github.com/hk0/tide/internal/store"
)

type tencentModeration struct {
	SecretID  string `json:"secretId"`
	SecretKey string `json:"secretKey,omitempty"`
	HasSecret bool   `json:"hasSecret"`
	Region    string `json:"region"`
	Endpoint  string `json:"endpoint"`
	Service   string `json:"service"`
}

type aliyunModeration struct {
	AccessKeyID     string `json:"accessKeyId"`
	AccessKeySecret string `json:"accessKeySecret,omitempty"`
	HasSecret       bool   `json:"hasSecret"`
	Region          string `json:"region"`
	Endpoint        string `json:"endpoint"`
}

type hk0Moderation struct {
	Endpoint string `json:"endpoint"`
}

type moderationSettings struct {
	Enabled  bool              `json:"enabled"`
	Provider string            `json:"provider"`
	Keywords string            `json:"keywords"`
	FailOpen bool              `json:"failOpen"`
	Tencent  tencentModeration `json:"tencent"`
	Aliyun   aliyunModeration  `json:"aliyun"`
	HK0      hk0Moderation     `json:"hk0"`
}

func defaultModerationSettings() moderationSettings {
	return moderationSettings{
		Provider: "local",
		FailOpen: true,
		Tencent: tencentModeration{
			Region:   "ap-guangzhou",
			Endpoint: "https://api.hk0.cc",
			Service:  "tms",
		},
		Aliyun: aliyunModeration{
			Region:   "cn-shanghai",
			Endpoint: "https://green.cn-shanghai.aliyuncs.com",
		},
		HK0: hk0Moderation{Endpoint: "https://api.hk0.cc"},
	}
}

func splitKeywords(raw string) []string {
	raw = strings.ReplaceAll(raw, "，", "\n")
	raw = strings.ReplaceAll(raw, ",", "\n")
	raw = strings.ReplaceAll(raw, "、", "\n")
	seen := map[string]bool{}
	out := make([]string, 0, 64)
	for _, line := range strings.Split(raw, "\n") {
		kw := strings.TrimSpace(line)
		if kw == "" || seen[kw] {
			continue
		}
		seen[kw] = true
		out = append(out, kw)
		if len(out) >= 1000 {
			break
		}
	}
	return out
}

func readModerationSettings(db *gorm.DB) moderationSettings {
	def := defaultModerationSettings()
	return moderationSettings{
		Enabled:  store.GetSetting(db, "moderation.enabled", "false") == "true",
		Provider: moderation.NormalizeProvider(store.GetSetting(db, "moderation.provider", "local")),
		Keywords: store.GetSetting(db, "moderation.keywords", ""),
		FailOpen: store.GetSetting(db, "moderation.fail_open", "true") == "true",
		Tencent: tencentModeration{
			SecretID:  store.GetSetting(db, "moderation.tencent_secret_id", ""),
			SecretKey: store.GetSetting(db, "moderation.tencent_secret_key", ""),
			Region:    store.GetSetting(db, "moderation.tencent_region", def.Tencent.Region),
			Endpoint:  store.GetSetting(db, "moderation.tencent_endpoint", def.Tencent.Endpoint),
			Service:   store.GetSetting(db, "moderation.tencent_service", def.Tencent.Service),
		},
		Aliyun: aliyunModeration{
			AccessKeyID:     store.GetSetting(db, "moderation.aliyun_access_key_id", ""),
			AccessKeySecret: store.GetSetting(db, "moderation.aliyun_access_key_secret", ""),
			Region:          store.GetSetting(db, "moderation.aliyun_region", def.Aliyun.Region),
			Endpoint:        store.GetSetting(db, "moderation.aliyun_endpoint", def.Aliyun.Endpoint),
		},
		HK0: hk0Moderation{
			Endpoint: store.GetSetting(db, "moderation.hk0_endpoint", def.HK0.Endpoint),
		},
	}
}

func publicModerationSettings(db *gorm.DB) moderationSettings {
	s := readModerationSettings(db)
	s.Tencent.HasSecret = s.Tencent.SecretKey != ""
	s.Tencent.SecretKey = ""
	s.Aliyun.HasSecret = s.Aliyun.AccessKeySecret != ""
	s.Aliyun.AccessKeySecret = ""
	return s
}

func (s *Server) adminGetModeration(w http.ResponseWriter, r *http.Request) {
	ok(w, publicModerationSettings(s.DB()))
}

func (s *Server) adminUpdateModeration(w http.ResponseWriter, r *http.Request) {
	var req moderationSettings
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	provider := moderation.NormalizeProvider(req.Provider)
	req.Provider = provider
	req.Keywords = strings.TrimSpace(req.Keywords)
	if utf8.RuneCountInString(req.Keywords) > 20000 {
		fail(w, http.StatusBadRequest, "关键词总长度不能超过 20000 字")
		return
	}
	req.Tencent.Endpoint = strings.TrimSpace(req.Tencent.Endpoint)
	req.Tencent.Region = strings.TrimSpace(req.Tencent.Region)
	req.Tencent.Service = strings.TrimSpace(req.Tencent.Service)
	req.Tencent.SecretID = strings.TrimSpace(req.Tencent.SecretID)
	req.Aliyun.Endpoint = strings.TrimSpace(req.Aliyun.Endpoint)
	req.Aliyun.Region = strings.TrimSpace(req.Aliyun.Region)
	req.Aliyun.AccessKeyID = strings.TrimSpace(req.Aliyun.AccessKeyID)
	req.HK0.Endpoint = strings.TrimRight(strings.TrimSpace(req.HK0.Endpoint), "/")
	if req.Enabled {
		switch provider {
		case "tencent":
			if req.Tencent.SecretID == "" || (req.Tencent.SecretKey == "" && !req.Tencent.HasSecret) {
				fail(w, http.StatusBadRequest, "启用腾讯云审核前请填写 SecretId 与 SecretKey")
				return
			}
		case "aliyun":
			if req.Aliyun.AccessKeyID == "" || (req.Aliyun.AccessKeySecret == "" && !req.Aliyun.HasSecret) {
				fail(w, http.StatusBadRequest, "启用阿里云审核前请填写 AccessKeyId 与 AccessKeySecret")
				return
			}
		}
	}
	db := s.DB()
	store.SetSetting(db, "moderation.enabled", boolStr(req.Enabled))
	store.SetSetting(db, "moderation.provider", provider)
	store.SetSetting(db, "moderation.keywords", req.Keywords)
	store.SetSetting(db, "moderation.fail_open", boolStr(req.FailOpen))
	store.SetSetting(db, "moderation.tencent_secret_id", req.Tencent.SecretID)
	if req.Tencent.SecretKey != "" {
		store.SetSetting(db, "moderation.tencent_secret_key", req.Tencent.SecretKey)
	}
	store.SetSetting(db, "moderation.tencent_region", req.Tencent.Region)
	store.SetSetting(db, "moderation.tencent_endpoint", req.Tencent.Endpoint)
	store.SetSetting(db, "moderation.tencent_service", req.Tencent.Service)
	store.SetSetting(db, "moderation.aliyun_access_key_id", req.Aliyun.AccessKeyID)
	if req.Aliyun.AccessKeySecret != "" {
		store.SetSetting(db, "moderation.aliyun_access_key_secret", req.Aliyun.AccessKeySecret)
	}
	store.SetSetting(db, "moderation.aliyun_region", req.Aliyun.Region)
	store.SetSetting(db, "moderation.aliyun_endpoint", req.Aliyun.Endpoint)
	store.SetSetting(db, "moderation.hk0_endpoint", req.HK0.Endpoint)
	s.audit(currentUser(r).ID, "moderation.update", "settings", 0, "更新内容审核策略")
	ok(w, map[string]any{"saved": true})
}

func (s *Server) adminTestModeration(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Text string `json:"text"`
	}
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	req.Text = strings.TrimSpace(req.Text)
	if req.Text == "" {
		fail(w, http.StatusBadRequest, "请输入测试文本")
		return
	}
	if utf8.RuneCountInString(req.Text) > 2000 {
		fail(w, http.StatusBadRequest, "测试文本不能超过 2000 字")
		return
	}
	res, err := moderation.Check(r.Context(), s.moderationOptions(), req.Text)
	if err != nil {
		ok(w, map[string]any{"blocked": false, "error": err.Error()})
		return
	}
	ok(w, map[string]any{"blocked": res.Blocked, "reason": res.Reason, "provider": res.Provider})
}

func (s *Server) moderationOptions() moderation.Options {
	db := s.DB()
	cfg := readModerationSettings(db)
	return moderation.Options{
		Enabled:  cfg.Enabled,
		Provider: cfg.Provider,
		Keywords: splitKeywords(cfg.Keywords),
		FailOpen: cfg.FailOpen,
		Tencent: moderation.TencentOptions{
			SecretID:  cfg.Tencent.SecretID,
			SecretKey: cfg.Tencent.SecretKey,
			Region:    cfg.Tencent.Region,
			Endpoint:  cfg.Tencent.Endpoint,
			Service:   cfg.Tencent.Service,
		},
		Aliyun: moderation.AliyunOptions{
			AccessKeyID:     cfg.Aliyun.AccessKeyID,
			AccessKeySecret: cfg.Aliyun.AccessKeySecret,
			Region:          cfg.Aliyun.Region,
			Endpoint:        cfg.Aliyun.Endpoint,
		},
		HK0: moderation.HK0Options{Endpoint: cfg.HK0.Endpoint},
	}
}

// moderateContent blocks user submissions that hit local keywords or the
// configured cloud review. Cloud errors follow the fail-open setting.
func (s *Server) moderateContent(w http.ResponseWriter, r *http.Request, parts ...string) bool {
	db := s.DB()
	if db == nil {
		return true
	}
	cfg := readModerationSettings(db)
	if !cfg.Enabled && strings.TrimSpace(cfg.Keywords) == "" {
		return true
	}
	text := strings.Join(parts, "\n")
	res, err := moderation.Check(r.Context(), s.moderationOptions(), text)
	if err != nil {
		if cfg.FailOpen {
			return true
		}
		fail(w, http.StatusServiceUnavailable, "内容审核暂不可用，请稍后再试")
		return false
	}
	if res.Blocked {
		msg := "内容未通过审核"
		if res.Reason != "" {
			msg += "：" + res.Reason
		}
		fail(w, http.StatusBadRequest, msg)
		return false
	}
	return true
}

func (s *Server) moderateImage(w http.ResponseWriter, r *http.Request, data []byte) bool {
	db := s.DB()
	if db == nil || len(data) == 0 {
		return true
	}
	cfg := readModerationSettings(db)
	if !cfg.Enabled || cfg.Provider != "hk0" {
		return true
	}
	res, err := moderation.CheckImage(r.Context(), s.moderationOptions(), data)
	if err != nil {
		if cfg.FailOpen {
			return true
		}
		fail(w, http.StatusServiceUnavailable, "图片审核暂不可用，请稍后再试")
		return false
	}
	if res.Blocked {
		msg := "图片未通过审核"
		if res.Reason != "" {
			msg += "：" + res.Reason
		}
		fail(w, http.StatusBadRequest, msg)
		return false
	}
	return true
}
