package jsengine

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"time"

	"github.com/dop251/goja"

	"github.com/hk0/tide/internal/plugin"
)

// Plugin wraps a compiled JS program as a core plugin.Plugin.
type Plugin struct {
	manifest Manifest
	prog     *goja.Program
	sem      chan struct{}
}

// New wraps a compiled program. The manifest must already be normalized.
func New(manifest Manifest, prog *goja.Program) *Plugin {
	return &Plugin{manifest: manifest, prog: prog, sem: make(chan struct{}, manifest.Limits.Concurrency)}
}

// Manifest returns the normalized manifest.
func (p *Plugin) Manifest() Manifest { return p.manifest }

// Build returns the registry-facing plugin backed by the JS program.
func (p *Plugin) Build() plugin.Plugin {
	def := plugin.Definition{
		ID:             p.manifest.ID,
		Name:           p.manifest.Name,
		Version:        p.manifest.Version,
		Description:    p.manifest.Description,
		Official:       false,
		Runtime:        true,
		DefaultEnabled: true,
		Defaults:       plugin.Config{},
		Navigation:     p.manifest.Navigation,
		Panels:         p.manifest.Panels,
	}
	return plugin.Plugin{
		Definition: def,
		Routes: func(rt *plugin.Context) http.Handler {
			return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				p.serveHTTP(w, r, rt)
			})
		},
		Hooks: map[string]plugin.HookFunc{
			plugin.HookTopicAfterCreate:     p.hookTopicAfterCreate,
			plugin.HookUserRegistered:       p.hookUserRegistered,
			plugin.HookPostAfterCreate:      p.hookPostAfterCreate,
			plugin.HookCheckinAfter:         p.hookCheckinAfter,
			plugin.HookMailRender:           p.hookMail,
			plugin.HookImageBeforePublish:   p.hookImage,
			plugin.HookContentLinkActions:   p.hookLinks,
			plugin.HookContentBeforePublish: p.hookContent,
			plugin.HookSchedule:             p.hookSchedule,
		},
	}
}

func (p *Plugin) serveHTTP(w http.ResponseWriter, r *http.Request, rt *plugin.Context) {
	start := time.Now()
	recorder := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
	w = recorder
	var callErr string
	defer func() {
		entry := LogEntry{
			At: start, PluginID: p.manifest.ID, Kind: "route", Name: r.URL.Path,
			Status: recorder.status, DurationMs: time.Since(start).Milliseconds(), Error: callErr,
		}
		if entry.Error == "" && entry.Status >= http.StatusBadRequest {
			entry.Error = fmt.Sprintf("HTTP %d", entry.Status)
		}
		recordLog(entry)
	}()
	failCall := func(status int, message string) {
		callErr = message
		writeError(w, status, message)
	}

	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, int64(p.manifest.Limits.MaxRequest)))
	if err != nil {
		failCall(http.StatusRequestEntityTooLarge, "请求体过大")
		return
	}
	timeout := time.Duration(p.manifest.Limits.TimeoutMs) * time.Millisecond
	select {
	case p.sem <- struct{}{}:
		defer func() { <-p.sem }()
	case <-time.After(timeout):
		failCall(http.StatusGatewayTimeout, "插件繁忙")
		return
	}

	vm := newVM(rt, p.manifest)
	req := map[string]any{
		"method": r.Method,
		"path":   r.URL.Path,
		"query":  r.URL.RawQuery,
		"body":   string(body),
	}
	if err := vm.Set("__req", req); err != nil {
		failCall(http.StatusInternalServerError, "插件初始化失败")
		return
	}
	timer := time.AfterFunc(timeout, func() { vm.Interrupt("timeout") })
	defer timer.Stop()

	if _, err := vm.RunProgram(p.prog); err != nil {
		status, message := pluginFailure(err)
		failCall(status, message)
		return
	}
	fn, ok := goja.AssertFunction(vm.Get("handle"))
	if !ok {
		failCall(http.StatusInternalServerError, "插件缺少 handle 函数")
		return
	}
	val, err := fn(goja.Undefined(), vm.Get("__req"))
	if err != nil {
		status, message := pluginFailure(err)
		failCall(status, message)
		return
	}
	if val == nil || goja.IsUndefined(val) || goja.IsNull(val) {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	obj := val.ToObject(vm)
	if proxy := obj.Get("proxy"); proxy != nil && !goja.IsUndefined(proxy) && !goja.IsNull(proxy) {
		p.serveProxy(w, r, proxy.String())
		return
	}
	status := int(obj.Get("status").ToInteger())
	if status < 100 || status > 599 {
		status = http.StatusOK
	}
	bodyStr := obj.Get("body").String()
	if bodyStr == "" && !goja.IsUndefined(obj.Get("body")) {
		bodyStr = "{}"
	}
	if len(bodyStr) > p.manifest.Limits.MaxResponse {
		failCall(http.StatusBadGateway, "插件响应过大")
		return
	}
	// 页面块里的图片地址在出站前统一过滤，避免插件把任意地址塞进 <img>。
	bodyStr = sanitizePageImageBlocks(r.URL.Path, bodyStr)
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(status)
	_, _ = io.WriteString(w, bodyStr)
}

// statusRecorder captures the status written to the client for diagnostics
// without interfering with streaming responses.
type statusRecorder struct {
	http.ResponseWriter
	status int
	wrote  bool
}

func (s *statusRecorder) WriteHeader(status int) {
	if !s.wrote {
		s.status = status
		s.wrote = true
	}
	s.ResponseWriter.WriteHeader(status)
}

func (s *statusRecorder) Write(b []byte) (int, error) {
	if !s.wrote {
		s.wrote = true
	}
	return s.ResponseWriter.Write(b)
}

func pluginFailure(err error) (int, string) {
	var interrupted *goja.InterruptedError
	if errors.As(err, &interrupted) {
		return http.StatusGatewayTimeout, "插件执行超时"
	}
	return http.StatusInternalServerError, "插件执行失败: " + err.Error()
}

func writeError(w http.ResponseWriter, status int, message string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{"ok": false, "error": message})
}
