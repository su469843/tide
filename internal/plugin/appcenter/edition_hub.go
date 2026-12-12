//go:build tidehub

package appcenter

import "github.com/hk0/tide/internal/plugin"

// Edition 是当前二进制的构建类型。只有带 tidehub 标签构建的官方二进制
// 才包含发布、审核、开发者认证与 Hub 分发代码。
const Edition = "hub"

func modeOf(settings plugin.Config) string {
	if value, ok := settings[ConfigMode].(string); ok && value != "" {
		return value
	}
	return ModeClient
}

func isHub(settings plugin.Config) bool {
	return modeOf(settings) == ModeHub
}
