package jsengine

import (
	"encoding/json"
	"fmt"
	"strings"

	"github.com/hk0/tide/internal/plugin"
)

// InspectManifest is the manifest subset shown to administrators before an
// install. It intentionally excludes navigation and entry paths, which are not
// useful for a trust decision.
type InspectManifest struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	Version     string   `json:"version"`
	APIVersion  int      `json:"apiVersion"`
	Description string   `json:"description,omitempty"`
	Permissions []string `json:"permissions"`
	Limits      Limits   `json:"limits"`
	// Schedule 非空表示插件会按间隔接收 schedule 钩子，安装前就该让管理员看到。
	Schedule *Schedule `json:"schedule,omitempty"`
}

// InspectResult is a read-only summary of an uploaded plugin ZIP.
type InspectResult struct {
	SHA256     string          `json:"sha256"`
	Manifest   InspectManifest `json:"manifest"`
	Compatible bool            `json:"compatible"`
	Warnings   []string        `json:"warnings"`
}

var sensitivePermissions = map[string]string{
	PermCoinsTransfer: "该插件可以转移站内金币",
	PermRedPacketFund: "该插件可以动用站点的红包资金",
	PermHTTPRequest:   "该插件可以访问外部网络",
	PermHTTPProxy:     "该插件可以代理外部网络请求",
}

// InspectZip parses a plugin package without writing to disk or compiling the
// entry script. It shares archive, manifest, and entry validation with
// InstallZip so what the admin sees is what the install will accept.
func InspectZip(data []byte) (*InspectResult, error) {
	files, err := readZipFiles(data)
	if err != nil {
		return nil, err
	}
	raw, ok := files[manifestFileName]
	if !ok {
		return nil, fmt.Errorf("插件包缺少 manifest.json")
	}
	var declared Manifest
	if err := json.Unmarshal(raw, &declared); err != nil {
		return nil, fmt.Errorf("manifest 解析失败: %w", err)
	}
	declared.Entry = strings.TrimSpace(declared.Entry)
	if declared.Entry == "" {
		declared.Entry = DefaultEntry
	}
	if !validEntry(declared.Entry) {
		return nil, fmt.Errorf("入口脚本文件名无效")
	}
	if _, ok := files[declared.Entry]; !ok {
		return nil, fmt.Errorf("插件包缺少入口脚本 %s", declared.Entry)
	}

	result := &InspectResult{
		SHA256: SHA256Hex(data),
		Manifest: InspectManifest{
			ID:          strings.TrimSpace(declared.ID),
			Name:        strings.TrimSpace(declared.Name),
			Version:     strings.TrimSpace(declared.Version),
			APIVersion:  declared.APIVersion,
			Description: declared.Description,
			Permissions: normalizePermissions(declared.Permissions),
			Limits:      declared.Limits,
			Schedule:    declared.Schedule,
		},
		Compatible: APIVersionCompatible(declared.APIVersion),
		Warnings:   []string{},
	}
	if !result.Compatible {
		declaredVersion := declared.APIVersion
		if declaredVersion == 0 {
			declaredVersion = 1
		}
		result.Warnings = append(result.Warnings, fmt.Sprintf("插件声明 API v%d，当前宿主支持 v1–v%d，无法安装", declaredVersion, plugin.PluginAPIVersion))
		return result, nil
	}

	// Full validation, including ID/name/version/limits checks. Query the
	// normalized limits so the UI shows the effective runtime bounds.
	pkg, err := readZipPackage(data)
	if err != nil {
		return nil, err
	}
	result.Manifest = InspectManifest{
		ID:          pkg.manifest.ID,
		Name:        pkg.manifest.Name,
		Version:     pkg.manifest.Version,
		APIVersion:  pkg.manifest.APIVersion,
		Description: pkg.manifest.Description,
		Permissions: append([]string{}, pkg.manifest.Permissions...),
		Limits:      pkg.manifest.Limits,
		Schedule:    pkg.manifest.Schedule,
	}
	if pkg.manifest.Schedule != nil && pkg.manifest.Schedule.EveryMinutes > 0 {
		result.Warnings = append(result.Warnings, fmt.Sprintf("该插件每 %d 分钟会被唤醒一次执行定时任务", pkg.manifest.Schedule.EveryMinutes))
	}
	for _, perm := range pkg.manifest.Permissions {
		if !KnownPermission(perm) {
			result.Warnings = append(result.Warnings, "未知权限："+perm+"（宿主不会授予，调用会失败）")
			continue
		}
		if note, ok := sensitivePermissions[perm]; ok {
			result.Warnings = append(result.Warnings, note)
		}
	}
	return result, nil
}

func normalizePermissions(in []string) []string {
	seen := make(map[string]bool, len(in))
	out := make([]string, 0, len(in))
	for _, perm := range in {
		perm = strings.TrimSpace(perm)
		if perm == "" || seen[perm] {
			continue
		}
		seen[perm] = true
		out = append(out, perm)
	}
	return out
}
