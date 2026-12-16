package jsengine

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/dop251/goja"

	"github.com/hk0/tide/internal/plugin"
)

func hookPayloadJSON(name string, raw any) (string, error) {
	switch name {
	case plugin.HookMailRender:
		p, ok := raw.(plugin.MailRenderPayload)
		if !ok {
			return "", errors.New("mail.render 载荷无效")
		}
		return jsonStr(map[string]any{"kind": p.Kind, "subject": p.Subject, "html": p.HTML, "vars": p.Vars})
	case plugin.HookImageBeforePublish:
		p, ok := raw.(plugin.ImageBeforePublishPayload)
		if !ok {
			return "", errors.New("image.before_publish 载荷无效")
		}
		return jsonStr(map[string]any{"name": p.Name, "data": base64.StdEncoding.EncodeToString(p.Data)})
	case plugin.HookContentLinkActions:
		p, ok := raw.(plugin.ContentLinkActionsPayload)
		if !ok {
			return "", errors.New("content.link_actions 载荷无效")
		}
		return jsonStr(map[string]any{"html": p.HTML, "host": p.Host})
	case plugin.HookTopicAfterCreate:
		p, ok := raw.(plugin.TopicAfterCreatePayload)
		if !ok || p.Topic == nil {
			return "", errors.New("topic.after_create 载荷无效")
		}
		t := p.Topic
		out := map[string]any{
			"id": t.ID, "title": t.Title, "categoryId": t.CategoryID, "userId": t.UserID,
			"createdAt": t.CreatedAt,
		}
		if r := []rune(t.RawBody); len(r) > 0 {
			if len(r) > 300 {
				r = r[:300]
			}
			out["rawBody"] = string(r)
		}
		if t.Category != nil {
			out["category"] = map[string]any{"id": t.Category.ID, "name": t.Category.Name, "slug": t.Category.Slug}
		}
		if t.User != nil {
			out["user"] = map[string]any{"id": t.User.ID, "username": t.User.Username, "nickname": t.User.Nickname}
		}
		return jsonStr(out)
	case plugin.HookContentBeforePublish:
		p, ok := raw.(plugin.ContentBeforePublishPayload)
		if !ok {
			return "", errors.New("content.before_publish 载荷无效")
		}
		return jsonStr(map[string]any{"text": p.Text, "kind": p.Kind})
	default:
		return jsonStr(raw)
	}
}

func hookResult(name string, exported any) (any, error) {
	if exported == nil {
		return nil, nil
	}
	raw, err := json.Marshal(exported)
	if err != nil {
		return nil, errors.New("钩子返回值无效")
	}
	switch name {
	case plugin.HookMailRender:
		var out struct {
			Subject string `json:"subject"`
			HTML    string `json:"html"`
		}
		if err := json.Unmarshal(raw, &out); err != nil {
			return nil, errors.New("钩子返回值无效")
		}
		return plugin.MailDecision{Subject: out.Subject, HTML: out.HTML}, nil
	case plugin.HookImageBeforePublish:
		var out struct {
			Blocked   bool   `json:"blocked"`
			Provider  string `json:"provider"`
			Reason    string `json:"reason"`
			Data      string `json:"data"`
			Extension string `json:"extension"`
		}
		if err := json.Unmarshal(raw, &out); err != nil {
			return nil, errors.New("钩子返回值无效")
		}
		decision := plugin.ImageDecision{Blocked: out.Blocked, Provider: out.Provider, Reason: out.Reason, Extension: out.Extension}
		if out.Data != "" {
			data, err := base64.StdEncoding.DecodeString(out.Data)
			if err != nil {
				return nil, errors.New("钩子图片数据无效")
			}
			decision.Data = data
		}
		return decision, nil
	case plugin.HookContentLinkActions:
		var out struct {
			HTML string `json:"html"`
		}
		if err := json.Unmarshal(raw, &out); err != nil {
			return nil, errors.New("钩子返回值无效")
		}
		return plugin.ContentLinkActionsDecision{HTML: out.HTML}, nil
	case plugin.HookContentBeforePublish:
		var out struct {
			Blocked  bool   `json:"blocked"`
			Provider string `json:"provider"`
			Reason   string `json:"reason"`
		}
		if err := json.Unmarshal(raw, &out); err != nil {
			return nil, errors.New("钩子返回值无效")
		}
		return plugin.ContentDecision{Blocked: out.Blocked, Provider: out.Provider, Reason: out.Reason}, nil
	default:
		return exported, nil
	}
}

func (p *Plugin) hookTopicAfterCreate(ctx context.Context, rt *plugin.Context, raw any) (any, error) {
	return p.callHook(ctx, rt, plugin.HookTopicAfterCreate, raw)
}

func (p *Plugin) hookUserRegistered(ctx context.Context, rt *plugin.Context, raw any) (any, error) {
	return p.callHook(ctx, rt, plugin.HookUserRegistered, raw)
}

func (p *Plugin) hookPostAfterCreate(ctx context.Context, rt *plugin.Context, raw any) (any, error) {
	return p.callHook(ctx, rt, plugin.HookPostAfterCreate, raw)
}

func (p *Plugin) hookCheckinAfter(ctx context.Context, rt *plugin.Context, raw any) (any, error) {
	return p.callHook(ctx, rt, plugin.HookCheckinAfter, raw)
}

func (p *Plugin) hookMail(ctx context.Context, rt *plugin.Context, raw any) (any, error) {
	return p.callHook(ctx, rt, plugin.HookMailRender, raw)
}

func (p *Plugin) hookImage(ctx context.Context, rt *plugin.Context, raw any) (any, error) {
	return p.callHook(ctx, rt, plugin.HookImageBeforePublish, raw)
}

func (p *Plugin) hookLinks(ctx context.Context, rt *plugin.Context, raw any) (any, error) {
	return p.callHook(ctx, rt, plugin.HookContentLinkActions, raw)
}

func (p *Plugin) hookContent(ctx context.Context, rt *plugin.Context, raw any) (any, error) {
	return p.callHook(ctx, rt, plugin.HookContentBeforePublish, raw)
}

func (p *Plugin) callHook(ctx context.Context, rt *plugin.Context, name string, raw any) (result any, err error) {
	start := time.Now()
	defer func() {
		entry := LogEntry{At: start, PluginID: p.manifest.ID, Kind: "hook", Name: name, Status: 200, DurationMs: time.Since(start).Milliseconds()}
		if err != nil {
			entry.Error = err.Error()
			if strings.Contains(entry.Error, "超时") {
				entry.Status = 504
			} else {
				entry.Status = 500
			}
		}
		recordLog(entry)
	}()
	payload, err := hookPayloadJSON(name, raw)
	if err != nil {
		return nil, err
	}
	timeout := time.Duration(p.manifest.Limits.TimeoutMs) * time.Millisecond
	if timeout <= 0 {
		timeout = time.Duration(DefaultTimeoutMs) * time.Millisecond
	}
	vm := newVM(rt, p.manifest)
	if err := vm.Set("__hookName", name); err != nil {
		return nil, err
	}
	if err := vm.Set("__hookPayload", payload); err != nil {
		return nil, err
	}
	done := make(chan struct{})
	timer := time.AfterFunc(timeout, func() {
		vm.Interrupt("timeout")
		close(done)
	})
	defer func() {
		timer.Stop()
		select {
		case <-done:
		default:
			close(done)
		}
	}()
	if _, err := vm.RunProgram(p.prog); err != nil {
		return nil, hookErr(err)
	}
	fn, ok := goja.AssertFunction(vm.Get("onHook"))
	if !ok {
		return nil, nil
	}
	value, err := fn(goja.Undefined(), vm.Get("__hookName"), vm.Get("__hookPayload"))
	if err != nil {
		return nil, hookErr(err)
	}
	if value == nil || goja.IsUndefined(value) || goja.IsNull(value) {
		return nil, nil
	}
	if ctx != nil {
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		default:
		}
	}
	return hookResult(name, value.Export())
}

func hookErr(err error) error {
	var interrupted *goja.InterruptedError
	if errors.As(err, &interrupted) {
		return errors.New("插件执行超时")
	}
	return err
}
