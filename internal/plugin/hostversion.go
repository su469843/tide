package plugin

import (
	"strings"
	"sync"
)

// hostVersion 记录宿主站点（Tide）自身版本号。它由 api 包在启动时通过
// SetHostVersion 注入，供编译进二进制的插件做最低/最高 Tide 版本判断，
// 避免插件子包反向 import api 造成循环依赖。
var (
	hostVersionMu sync.RWMutex
	hostVersion   string
)

// SetHostVersion 注入站点版本号；空白值会被忽略，保留上一次的有效值。
func SetHostVersion(v string) {
	v = strings.TrimSpace(v)
	if v == "" {
		return
	}
	hostVersionMu.Lock()
	hostVersion = v
	hostVersionMu.Unlock()
}

// HostVersion 返回宿主站点版本号，未注入时返回空串。插件handler通常应
// 优先使用 Context.AppVersion（由 API 逐请求注入），本函数作为兜底。
func HostVersion() string {
	hostVersionMu.RLock()
	defer hostVersionMu.RUnlock()
	return hostVersion
}
