package wasmrt

import (
	"context"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/hk0/tide/internal/plugin"
	"github.com/tetratelabs/wazero"
	"github.com/tetratelabs/wazero/api"
)

// Request is the JSON envelope passed to the guest for every call.
type Request struct {
	Kind    string            `json:"kind"`
	Method  string            `json:"method,omitempty"`
	Path    string            `json:"path,omitempty"`
	Query   string            `json:"query,omitempty"`
	Headers map[string]string `json:"headers,omitempty"`
	Body    string            `json:"body,omitempty"`
	Name    string            `json:"name,omitempty"`
	Payload json.RawMessage   `json:"payload,omitempty"`
}

// Response is the JSON envelope returned by the guest.
type Response struct {
	Status     int               `json:"status,omitempty"`
	Headers    map[string]string `json:"headers,omitempty"`
	Body       string            `json:"body,omitempty"`
	BodyBase64 string            `json:"bodyBase64,omitempty"`
	Result     json.RawMessage   `json:"result,omitempty"`
	Error      string            `json:"error,omitempty"`
	OK         *bool             `json:"ok,omitempty"`
}

// Plugin wraps a compiled WASM module as a core plugin.Plugin.
type Plugin struct {
	manifest Manifest
	rt       *Runtime
	compiled wazero.CompiledModule
	sem      chan struct{}
}

// New wraps a compiled module. The manifest must already be normalized.
func New(rt *Runtime, manifest Manifest, compiled wazero.CompiledModule) *Plugin {
	return &Plugin{
		manifest: manifest,
		rt:       rt,
		compiled: compiled,
		sem:      make(chan struct{}, manifest.Limits.Concurrency),
	}
}

// Manifest returns the normalized manifest.
func (p *Plugin) Manifest() Manifest { return p.manifest }

// Build returns the registry-facing plugin backed by the WASM module.
func (p *Plugin) Build() plugin.Plugin {
	hooks := make(map[string]plugin.HookFunc, len(p.manifest.Hooks))
	for _, name := range p.manifest.Hooks {
		name := name
		hooks[name] = func(ctx context.Context, rt *plugin.Context, payload any) (any, error) {
			return p.invokeHook(ctx, rt, name, payload)
		}
	}
	def := plugin.Definition{
		ID:             p.manifest.ID,
		Name:           p.manifest.Name,
		Version:        p.manifest.Version,
		Description:    p.manifest.Description,
		Official:       true,
		Runtime:        true,
		DefaultEnabled: true,
		Defaults:       plugin.Config{},
		Navigation:     p.manifest.Navigation,
	}
	return plugin.Plugin{
		Definition: def,
		Routes: func(rt *plugin.Context) http.Handler {
			return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				p.serveHTTP(w, r, rt)
			})
		},
		Hooks: hooks,
	}
}

func (p *Plugin) invokeHook(ctx context.Context, rt *plugin.Context, name string, payload any) (any, error) {
	var raw json.RawMessage
	if payload != nil {
		encoded, err := json.Marshal(payload)
		if err != nil {
			return nil, fmt.Errorf("hook 参数序列化失败: %w", err)
		}
		raw = encoded
	}
	resp, err := p.call(ctx, rt, Request{Kind: "hook", Name: name, Payload: raw})
	if err != nil {
		return nil, err
	}
	if resp.Error != "" {
		return nil, errors.New(resp.Error)
	}
	if resp.Result == nil {
		return nil, nil
	}
	return resp.Result, nil
}

func (p *Plugin) serveHTTP(w http.ResponseWriter, r *http.Request, rt *plugin.Context) {
	maxReq := p.manifest.Limits.MaxRequest
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, int64(maxReq)))
	if err != nil {
		writeError(w, http.StatusRequestEntityTooLarge, "请求体过大")
		return
	}
	headers := make(map[string]string, len(r.Header))
	for key, values := range r.Header {
		headers[key] = strings.Join(values, ",")
	}
	req := Request{
		Kind:    "http",
		Method:  r.Method,
		Path:    r.URL.Path,
		Query:   r.URL.RawQuery,
		Headers: headers,
	}
	if len(body) > 0 {
		req.Body = string(body)
	}
	resp, err := p.call(r.Context(), rt, req)
	if err != nil {
		writeError(w, http.StatusBadGateway, pluginErrorMessage(err))
		return
	}
	if resp.Error != "" {
		writeError(w, http.StatusBadGateway, "插件执行失败")
		return
	}
	status := resp.Status
	if status < 100 || status > 599 {
		status = http.StatusOK
	}
	for key, value := range resp.Headers {
		switch strings.ToLower(key) {
		case "content-type", "cache-control", "etag", "last-modified":
			w.Header().Set(key, value)
		}
	}
	if w.Header().Get("Content-Type") == "" {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
	}
	w.Header().Set("X-Content-Type-Options", "nosniff")
	payload := []byte(resp.Body)
	if resp.BodyBase64 != "" {
		decoded, decodeErr := base64.StdEncoding.DecodeString(resp.BodyBase64)
		if decodeErr != nil {
			writeError(w, http.StatusBadGateway, "插件响应编码无效")
			return
		}
		payload = decoded
	}
	w.WriteHeader(status)
	_, _ = w.Write(payload)
}

func (p *Plugin) call(ctx context.Context, rt *plugin.Context, req Request) (Response, error) {
	if !p.rt.Available() || p.compiled == nil {
		return Response{}, errors.New("WASM 运行时不可用")
	}
	input, err := json.Marshal(req)
	if err != nil {
		return Response{}, fmt.Errorf("请求序列化失败: %w", err)
	}
	if len(input) > p.manifest.Limits.MaxRequest {
		return Response{}, errors.New("请求过大")
	}
	timeout := time.Duration(p.manifest.Limits.TimeoutMs) * time.Millisecond
	callCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	callCtx = withHostEnv(callCtx, &hostEnv{
		runtime:  rt,
		pluginID: p.manifest.ID,
		perms:    permissionSet(p.manifest.Permissions),
	})

	select {
	case p.sem <- struct{}{}:
	case <-callCtx.Done():
		return Response{}, callCtx.Err()
	}
	defer func() { <-p.sem }()

	module, err := p.rt.rt.InstantiateModule(callCtx, p.compiled, wazero.NewModuleConfig().WithStartFunctions())
	if err != nil {
		return Response{}, fmt.Errorf("实例化失败: %w", err)
	}
	defer func() { _ = module.Close(context.Background()) }()

	mem := module.Memory()
	alloc := module.ExportedFunction("tide_alloc")
	handle := module.ExportedFunction("tide_handle")
	if mem == nil || alloc == nil || handle == nil {
		return Response{}, errors.New("插件缺少必需导出")
	}
	ptr, err := alloc.Call(callCtx, uint64(len(input)))
	if err != nil {
		return Response{}, err
	}
	if len(ptr) == 0 {
		return Response{}, errors.New("分配返回为空")
	}
	offset := uint32(ptr[0])
	if uint64(offset)+uint64(len(input)) > uint64(mem.Size()) {
		return Response{}, errors.New("插件内存不足")
	}
	if !mem.Write(offset, input) {
		return Response{}, errors.New("写入插件内存失败")
	}
	out, err := handle.Call(callCtx, uint64(offset), uint64(len(input)))
	if err != nil {
		return Response{}, err
	}
	if len(out) == 0 {
		return Response{}, errors.New("处理返回为空")
	}
	return p.readResponse(mem, uint32(out[0]))
}

func (p *Plugin) readResponse(mem api.Memory, offset uint32) (Response, error) {
	lengthBytes, ok := mem.Read(offset, 4)
	if !ok {
		return Response{}, errors.New("读取插件响应长度失败")
	}
	length := binary.LittleEndian.Uint32(lengthBytes)
	if length == 0 {
		return Response{}, errors.New("插件响应为空")
	}
	if int64(length) > int64(p.manifest.Limits.MaxResponse) {
		return Response{}, errors.New("插件响应过大")
	}
	body, ok := mem.Read(offset+4, length)
	if !ok {
		return Response{}, errors.New("读取插件响应失败")
	}
	var resp Response
	if err := json.Unmarshal(body, &resp); err != nil {
		return Response{}, fmt.Errorf("插件响应解析失败: %w", err)
	}
	return resp, nil
}

func pluginErrorMessage(err error) string {
	if errors.Is(err, context.DeadlineExceeded) {
		return "插件执行超时"
	}
	return "插件执行失败"
}

func writeError(w http.ResponseWriter, status int, message string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{"ok": false, "error": message})
}
