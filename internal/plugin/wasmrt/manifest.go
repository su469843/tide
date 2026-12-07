package wasmrt

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/hk0/tide/internal/plugin"
)

// Manifest describes a runtime-installable WASM plugin. It is stored next to
// the module as manifest.json and never contains code.
type Manifest struct {
	ID          string             `json:"id"`
	Name        string             `json:"name"`
	Version     string             `json:"version"`
	Description string             `json:"description,omitempty"`
	Entry       string             `json:"entry,omitempty"`
	Navigation  *plugin.Navigation `json:"navigation,omitempty"`
	Hooks       []string           `json:"hooks,omitempty"`
	Permissions []string           `json:"permissions,omitempty"`
	Limits      Limits             `json:"limits,omitempty"`
}

// Limits bounds the resources a single WASM call may consume. Values are
// upper bounds; zero falls back to the package defaults.
type Limits struct {
	MemoryPages uint32 `json:"memoryPages,omitempty"`
	TimeoutMs   uint32 `json:"timeoutMs,omitempty"`
	MaxRequest  int    `json:"maxRequestBytes,omitempty"`
	MaxResponse int    `json:"maxResponseBytes,omitempty"`
	Concurrency int    `json:"concurrency,omitempty"`
}

// Capability permissions granted to a sandboxed plugin through its manifest.
// Each op exposed by the host `tide.call` entry checks one of these.
const (
	PermUserRead      = "user.read"
	PermCoinsRead     = "coins.read"
	PermCoinsTransfer = "coins.transfer"
	PermKV            = "kv"
)

const (
	DefaultEntry       = "plugin.wasm"
	DefaultMemoryPages = 256 // 16 MiB
	DefaultTimeoutMs   = 100
	DefaultMaxRequest  = 1 << 20
	DefaultMaxResponse = 1 << 20
	DefaultConcurrency = 2
	maxManifestBytes   = 64 << 10
	maxModuleBytes     = 8 << 20
	manifestFileName   = "manifest.json"
)

var manifestIDPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,63}$`)

var hookNamePattern = regexp.MustCompile(`^[a-z0-9][a-z0-9._-]{0,63}$`)

// Normalize validates the manifest and fills defaults. It returns a copy with
// a safe entry filename and bounded limits.
func (m Manifest) Normalize() (Manifest, error) {
	m.ID = strings.TrimSpace(m.ID)
	m.Name = strings.TrimSpace(m.Name)
	m.Version = strings.TrimSpace(m.Version)
	m.Entry = strings.TrimSpace(m.Entry)
	if !manifestIDPattern.MatchString(m.ID) {
		return m, errors.New("插件标识无效，仅允许小写字母、数字与短横线")
	}
	if m.Name == "" {
		return m, errors.New("插件名称不能为空")
	}
	if m.Version == "" {
		return m, errors.New("插件版本不能为空")
	}
	if m.Entry == "" {
		m.Entry = DefaultEntry
	}
	if !validEntry(m.Entry) {
		return m, errors.New("入口模块文件名无效")
	}
	if m.Navigation != nil {
		nav := *m.Navigation
		nav.PluginID = ""
		if strings.TrimSpace(nav.Label) == "" || !strings.HasPrefix(nav.Path, "/") || strings.HasPrefix(nav.Path, "//") {
			return m, errors.New("插件导航配置无效")
		}
		m.Navigation = &nav
	}
	for _, hook := range m.Hooks {
		if !hookNamePattern.MatchString(strings.TrimSpace(hook)) {
			return m, fmt.Errorf("插件钩子名无效: %q", hook)
		}
	}
	seen := make(map[string]bool, len(m.Permissions))
	perms := make([]string, 0, len(m.Permissions))
	for _, perm := range m.Permissions {
		perm = strings.TrimSpace(perm)
		if perm == "" || seen[perm] {
			continue
		}
		seen[perm] = true
		perms = append(perms, perm)
	}
	m.Permissions = perms
	if m.Limits.MemoryPages == 0 {
		m.Limits.MemoryPages = DefaultMemoryPages
	}
	if m.Limits.MemoryPages > DefaultMemoryPages {
		return m, errors.New("插件内存上限超过运行时上限（16MiB）")
	}
	if m.Limits.TimeoutMs == 0 {
		m.Limits.TimeoutMs = DefaultTimeoutMs
	}
	if m.Limits.TimeoutMs > 5000 {
		return m, errors.New("插件超时上限过大")
	}
	if m.Limits.MaxRequest <= 0 {
		m.Limits.MaxRequest = DefaultMaxRequest
	}
	if m.Limits.MaxResponse <= 0 {
		m.Limits.MaxResponse = DefaultMaxResponse
	}
	if m.Limits.Concurrency <= 0 {
		m.Limits.Concurrency = DefaultConcurrency
	}
	if m.Limits.Concurrency > 16 {
		m.Limits.Concurrency = 16
	}
	return m, nil
}

func validEntry(name string) bool {
	if name == "" || strings.ContainsAny(name, `/\`) {
		return false
	}
	if name == "." || name == ".." {
		return false
	}
	return strings.HasSuffix(strings.ToLower(name), ".wasm")
}

// LoadManifest reads and validates a manifest file.
func LoadManifest(path string) (Manifest, error) {
	info, err := os.Stat(path)
	if err != nil {
		return Manifest{}, err
	}
	if info.Size() > maxManifestBytes {
		return Manifest{}, errors.New("manifest 文件过大")
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return Manifest{}, err
	}
	return ParseManifest(raw)
}

// ParseManifest decodes and validates manifest bytes.
func ParseManifest(raw []byte) (Manifest, error) {
	if len(raw) == 0 || len(raw) > maxManifestBytes {
		return Manifest{}, errors.New("manifest 内容无效")
	}
	var m Manifest
	if err := json.Unmarshal(raw, &m); err != nil {
		return Manifest{}, fmt.Errorf("manifest 解析失败: %w", err)
	}
	return m.Normalize()
}

// ReadPluginDir loads the manifest and module from a plugin directory.
func ReadPluginDir(dir string) (Manifest, []byte, error) {
	m, err := LoadManifest(filepath.Join(dir, manifestFileName))
	if err != nil {
		return Manifest{}, nil, err
	}
	module, err := os.ReadFile(filepath.Join(dir, m.Entry))
	if err != nil {
		return Manifest{}, nil, err
	}
	if len(module) > maxModuleBytes {
		return Manifest{}, nil, errors.New("插件模块过大")
	}
	return m, module, nil
}
