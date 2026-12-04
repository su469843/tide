package api

import (
	"log"
	"net/http"
	"strings"
	"unicode/utf8"

	"gorm.io/gorm"

	"github.com/hk0/tide/internal/moderation"
	"github.com/hk0/tide/internal/plugin"
	"github.com/hk0/tide/internal/store"
)

// moderationSettings controls the built-in local keyword filter. Third-party
// review is provided by the official content-review plugin and configured
// separately, so the core keeps working without any external service.
type moderationSettings struct {
	Keywords string `json:"keywords"`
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
	if db == nil {
		return moderationSettings{}
	}
	return moderationSettings{Keywords: store.GetSetting(db, "moderation.keywords", "")}
}

func (s *Server) adminGetModeration(w http.ResponseWriter, r *http.Request) {
	ok(w, readModerationSettings(s.DB()))
}

func (s *Server) adminUpdateModeration(w http.ResponseWriter, r *http.Request) {
	var req moderationSettings
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	req.Keywords = strings.TrimSpace(req.Keywords)
	if utf8.RuneCountInString(req.Keywords) > 20000 {
		fail(w, http.StatusBadRequest, "关键词总长度不能超过 20000 字")
		return
	}
	store.SetSetting(s.DB(), "moderation.keywords", req.Keywords)
	s.audit(currentUser(r).ID, "moderation.update", "settings", 0, "更新本地敏感词策略")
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
	res, err := moderation.Check(r.Context(), localModerationOptions(readModerationSettings(s.DB())), req.Text)
	if err != nil {
		ok(w, map[string]any{"blocked": false, "error": err.Error()})
		return
	}
	ok(w, map[string]any{"blocked": res.Blocked, "reason": res.Reason, "provider": res.Provider})
}

func localModerationOptions(cfg moderationSettings) moderation.Options {
	return moderation.Options{Keywords: splitKeywords(cfg.Keywords)}
}

// moderateContent applies the built-in local keyword rules, then lets enabled
// review plugins inspect the same text. Plugin failures never bypass a local
// keyword hit; the plugin decides how to handle its own remote failures.
func (s *Server) moderateContent(w http.ResponseWriter, r *http.Request, kind string, parts ...string) bool {
	db := s.DB()
	if db == nil {
		return true
	}
	text := strings.Join(parts, "\n")
	cfg := readModerationSettings(db)
	res, err := moderation.Check(r.Context(), localModerationOptions(cfg), text)
	if err != nil {
		fail(w, http.StatusServiceUnavailable, "内容审核暂不可用，请稍后再试")
		return false
	}
	if res.Blocked {
		fail(w, http.StatusBadRequest, "内容未通过审核："+res.Reason)
		return false
	}

	results, err := s.plugins.Emit(r.Context(), s.pluginRuntime("", currentUser(r)), plugin.HookContentBeforePublish, plugin.ContentBeforePublishPayload{Text: text, Kind: kind})
	if err != nil {
		log.Printf("content review plugin: %v", err)
	}
	for _, result := range results {
		decision, ok := result.Value.(plugin.ContentDecision)
		if !ok || !decision.Blocked {
			continue
		}
		msg := "内容未通过审核"
		if decision.Reason != "" {
			msg += "：" + decision.Reason
		}
		fail(w, http.StatusBadRequest, msg)
		return false
	}
	return true
}

func (s *Server) moderateImage(w http.ResponseWriter, r *http.Request, data []byte, name, ext string, maxBytes int64) ([]byte, string, bool) {
	db := s.DB()
	if db == nil || len(data) == 0 {
		return data, ext, true
	}
	results, err := s.plugins.Emit(r.Context(), s.pluginRuntime("", currentUser(r)), plugin.HookImageBeforePublish, plugin.ImageBeforePublishPayload{Data: data, Name: name})
	if err != nil {
		log.Printf("image review plugin: %v", err)
	}
	for _, result := range results {
		decision, ok := result.Value.(plugin.ImageDecision)
		if !ok {
			continue
		}
		if decision.Blocked {
			msg := "图片未通过审核"
			if decision.Reason != "" {
				msg += "：" + decision.Reason
			}
			fail(w, http.StatusBadRequest, msg)
			return nil, ext, false
		}
		if len(decision.Data) == 0 {
			continue
		}
		if int64(len(decision.Data)) > maxBytes {
			fail(w, http.StatusBadRequest, "图片处理结果超过大小限制")
			return nil, ext, false
		}
		data = decision.Data
		if decision.Extension != "" {
			next := strings.ToLower(strings.TrimPrefix(decision.Extension, "."))
			if next == "jpeg" {
				next = "jpg"
			}
			meta, known := uploadTypeMeta(next)
			if !known || !meta.Image {
				fail(w, http.StatusBadRequest, "图片处理结果格式不受支持")
				return nil, ext, false
			}
			ext = next
		}
	}
	if len(data) > 0 {
		meta, known := uploadTypeMeta(ext)
		if !known || !meta.Image {
			fail(w, http.StatusBadRequest, "图片处理结果格式不受支持")
			return nil, ext, false
		}
		head := data
		if len(head) > 512 {
			head = head[:512]
		}
		if detected := strings.Split(http.DetectContentType(head), ";")[0]; detected != meta.Mime {
			fail(w, http.StatusBadRequest, "图片处理结果内容无效")
			return nil, ext, false
		}
	}
	return data, ext, true
}
