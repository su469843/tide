package appcenter

import (
	"strconv"
	"strings"

	"github.com/hk0/tide/internal/plugin"
)

// compareVersion 比较两个语义化版本号，返回 -1、0、1。
func compareVersion(a, b string) int {
	partsA := versionNumbers(a)
	partsB := versionNumbers(b)
	for i := 0; i < 3; i++ {
		if partsA[i] < partsB[i] {
			return -1
		}
		if partsA[i] > partsB[i] {
			return 1
		}
	}
	return 0
}

func versionNumbers(value string) [3]int {
	value = strings.SplitN(value, "-", 2)[0]
	value = strings.SplitN(value, "+", 2)[0]
	parts := strings.Split(value, ".")
	var out [3]int
	for i := 0; i < len(parts) && i < 3; i++ {
		out[i], _ = strconv.Atoi(parts[i])
	}
	return out
}

// hostVersion 返回当前运行中 Tide 站点的真实版本号。API 层会在每个请求的
// plugin.Context 里注入 VERSION（Context.AppVersion）；注册表级的
// plugin.HostVersion 是兜底，覆盖没有逐请求上下文的调用（如测试、定时钩子）。
// 注意不能用 appcenter 自己的包版本 Version（那是插件版本，不是站点版本）。
func hostVersion(runtime *plugin.Context) string {
	if runtime != nil {
		if value := strings.TrimSpace(runtime.AppVersion); value != "" {
			return value
		}
	}
	return strings.TrimSpace(plugin.HostVersion())
}

// tideVersionCompatible 判断宿主版本是否落在应用声明的 [min, max] 区间内。
// 空边界视为不限制；宿主版本未知时放行，避免在版本号未注入的构建里误杀。
func tideVersionCompatible(host, min, max string) bool {
	host = strings.TrimSpace(host)
	if host == "" || !validVersion(host) {
		return true
	}
	if min != "" && compareVersion(host, min) < 0 {
		return false
	}
	if max != "" && compareVersion(host, max) > 0 {
		return false
	}
	return true
}
