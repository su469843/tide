package jsengine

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

// Manifest describes a JS plugin stored as manifest.json + an entry script.
type Manifest struct {
	ID          string             `json:"id"`
	Name        string             `json:"name"`
	Version     string             `json:"version"`
	APIVersion  int                `json:"apiVersion,omitempty"`
	Description string             `json:"description,omitempty"`
	Entry       string             `json:"entry,omitempty"`
	Navigation  *plugin.Navigation `json:"navigation,omitempty"`
	Permissions []string           `json:"permissions,omitempty"`
	Limits      Limits             `json:"limits,omitempty"`
	Schedule    *Schedule          `json:"schedule,omitempty"`
}

// Schedule lets the host wake a plugin every N minutes through the
// "schedule" hook. The plugin decides what to do and returns quickly.
type Schedule struct {
	EveryMinutes int `json:"everyMinutes,omitempty"`
}

// Limits bounds a single invocation.
type Limits struct {
	TimeoutMs   int `json:"timeoutMs,omitempty"`
	MaxRequest  int `json:"maxRequestBytes,omitempty"`
	MaxResponse int `json:"maxResponseBytes,omitempty"`
	Concurrency int `json:"concurrency,omitempty"`
}

// Capability permissions granted to a plugin through its manifest.
const (
	PermUserRead       = "user.read"
	PermCoinsRead      = "coins.read"
	PermCoinsTransfer  = "coins.transfer"
	PermKV             = "kv"
	PermRedPacketFund  = "redpacket.fund"
	PermRedPacketClaim = "redpacket.claim"
	PermRedPacketRead  = "redpacket.read"
	PermHTTPRequest    = "http.request"
	PermHTTPProxy      = "http.proxy"
	PermConfigRead     = "config.read"
	PermConfigWrite    = "config.write"
	PermImageOptimize  = "image.optimize"
	PermWhoisDecorate  = "whois.decorate"
)

const (
	DefaultEntry       = "main.js"
	DefaultTimeoutMs   = 2000
	DefaultMaxRequest  = 1 << 20
	DefaultMaxResponse = 1 << 20
	DefaultConcurrency = 4
	MaxTimeoutMs       = 15000
	MaxConcurrency     = 16
	// MinScheduleMinutes 防止插件声明过于频繁的唤醒；宿主每分钟检查一次。
	MinScheduleMinutes = 1
	// MaxScheduleMinutes 上限为 7 天，超出视为配置错误。
	MaxScheduleMinutes = 7 * 24 * 60
	maxManifestBytes   = 64 << 10
	maxEntryBytes      = 512 << 10
	maxZipBytes        = 8 << 20
	maxZipFiles        = 128
	maxZipTotal        = 8 << 20
	manifestFileName   = "manifest.json"
)

var manifestIDPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,31}_[a-z0-9][a-z0-9-]{0,31}$`)

// Normalize validates and fills defaults, returning a safe copy.
func (m Manifest) Normalize() (Manifest, error) {
	m.ID = strings.TrimSpace(m.ID)
	m.Name = strings.TrimSpace(m.Name)
	m.Version = strings.TrimSpace(m.Version)
	m.Entry = strings.TrimSpace(m.Entry)
	if !manifestIDPattern.MatchString(m.ID) {
		return m, errors.New("插件标识需为 作者标识_插件名称，仅允许小写字母、数字、短横线与一个下划线")
	}
	if m.Name == "" {
		return m, errors.New("插件名称不能为空")
	}
	if m.Version == "" {
		return m, errors.New("插件版本不能为空")
	}
	if m.APIVersion == 0 {
		// Legacy packages written before API versioning are treated as v1.
		m.APIVersion = plugin.MinPluginAPIVersion
	}
	if m.APIVersion < plugin.MinPluginAPIVersion {
		return m, fmt.Errorf("插件 API 版本过低：需要 >= %d", plugin.MinPluginAPIVersion)
	}
	if m.APIVersion > plugin.PluginAPIVersion {
		return m, fmt.Errorf("插件需要更高的宿主 API：声明 v%d，当前支持 v%d，请升级 Tide", m.APIVersion, plugin.PluginAPIVersion)
	}
	if m.Entry == "" {
		m.Entry = DefaultEntry
	}
	if !validEntry(m.Entry) {
		return m, errors.New("入口脚本文件名无效")
	}
	if m.Navigation != nil {
		nav := *m.Navigation
		nav.PluginID = ""
		if strings.TrimSpace(nav.Label) == "" || !strings.HasPrefix(nav.Path, "/") || strings.HasPrefix(nav.Path, "//") {
			return m, errors.New("插件导航配置无效")
		}
		m.Navigation = &nav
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
	if m.Limits.TimeoutMs <= 0 {
		m.Limits.TimeoutMs = DefaultTimeoutMs
	}
	if m.Limits.TimeoutMs > MaxTimeoutMs {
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
	if m.Limits.Concurrency > MaxConcurrency {
		m.Limits.Concurrency = MaxConcurrency
	}
	if m.Schedule != nil {
		spec := *m.Schedule
		if spec.EveryMinutes <= 0 {
			return m, errors.New("插件定时配置需指定 everyMinutes")
		}
		if spec.EveryMinutes < MinScheduleMinutes {
			spec.EveryMinutes = MinScheduleMinutes
		}
		if spec.EveryMinutes > MaxScheduleMinutes {
			return m, errors.New("插件定时间隔过长，最大 7 天")
		}
		m.Schedule = &spec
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
	return strings.HasSuffix(strings.ToLower(name), ".js")
}

// APIVersionCompatible reports whether a declared API version can run on this
// host. Zero is treated as the legacy v1 baseline.
func APIVersionCompatible(apiVersion int) bool {
	if apiVersion == 0 {
		apiVersion = plugin.MinPluginAPIVersion
	}
	return apiVersion >= plugin.MinPluginAPIVersion && apiVersion <= plugin.PluginAPIVersion
}

var knownPermissions = map[string]bool{
	PermUserRead: true, PermCoinsRead: true, PermCoinsTransfer: true,
	PermKV: true, PermRedPacketFund: true, PermRedPacketClaim: true,
	PermRedPacketRead: true, PermHTTPRequest: true, PermHTTPProxy: true,
	PermConfigRead: true, PermConfigWrite: true, PermImageOptimize: true,
	PermWhoisDecorate: true,
}

// KnownPermission reports whether a permission name is part of the host
// whitelist. Unknown names are surfaced as install warnings instead of being
// silently ignored.
func KnownPermission(perm string) bool { return knownPermissions[perm] }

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

// ReadPluginDir loads manifest and entry script from a directory.
func ReadPluginDir(dir string) (Manifest, []byte, error) {
	m, err := LoadManifest(filepath.Join(dir, manifestFileName))
	if err != nil {
		return Manifest{}, nil, err
	}
	info, err := os.Stat(filepath.Join(dir, m.Entry))
	if err != nil {
		return Manifest{}, nil, err
	}
	if info.Size() > maxEntryBytes {
		return Manifest{}, nil, errors.New("脚本文件过大")
	}
	src, err := os.ReadFile(filepath.Join(dir, m.Entry))
	if err != nil {
		return Manifest{}, nil, err
	}
	return m, src, nil
}
