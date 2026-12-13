//go:build !tidehub

package appcenter

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/hk0/tide/internal/plugin"
)

// errHubOnly 由客户端构建的 stub 返回；Hub 构建里这些入口不存在。
var errHubOnly = errors.New("当前构建不含官方应用目录")

// Edition 是当前二进制的构建类型。默认构建（开源版）不包含官方应用中心的
// 发布、审核、开发者认证与 Hub 分发代码，只保留浏览、下载和本地安装。
const Edition = "client"

// isHub 在客户端构建里恒为 false。mode 配置只影响界面文案，无法让这份
// 二进制挂载 Hub 路由；即使有人直接把数据库里的 mode 改成 hub 也不会生效。
func isHub(plugin.Config) bool { return false }

func modeOf(plugin.Config) string { return ModeClient }

// mountHubRoutes 在客户端构建里是空实现，仅用于让公共路由代码编译通过。
func (s *service) mountHubRoutes(chi.Router, *plugin.Context) {}

// 以下入口只会被 Hub 专用分支调用。客户端构建保留最小 stub 以便公共代码
// 编译，运行时不会走到这里；真正的实现随 tidehub 标签一起被排除在二进制外。
func (s *service) localCatalog(*plugin.Context, string, string, string, string, int, int, plugin.Config) (*CatalogResponse, error) {
	return nil, errHubOnly
}

func (s *service) localAppDetail(*plugin.Context, string) (*AppDetail, error) {
	return nil, errHubOnly
}

func (s *service) purchasedFor(*plugin.Context, *App) bool { return true }

func (s *service) hubDownload(w http.ResponseWriter, _ *http.Request, _ *plugin.Context, _ string, _ plugin.Config) {
	plugin.Fail(w, http.StatusNotFound, "接口不存在")
}
