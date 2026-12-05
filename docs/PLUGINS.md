# 扩展与插件

潮汐 Tide 的定位是单二进制社区。扩展遵循一个原则：通用能力进核心，场景能力走编译期插件，视觉差异交给主题。

## 安全边界

- 插件是 Go 包，必须随 Tide 源码一起编译进二进制。
- 不支持运行时上传、下载、加载第三方代码，不接受远程 JavaScript 或动态库。
- 插件停用后，其 `/api/plugins/{id}/*` 路由统一返回 JSON 404，核心论坛仍可完整使用。
- 插件不得改写核心表结构；需要存储时使用独立表并以 `plugin_` 前缀命名，或写入 `settings`。
- 插件失败不得中断核心写操作；强一致校验应显式返回错误。

## 当前实现

核心注册表位于 `internal/plugin`：

| 文件 | 作用 |
| --- | --- |
| `types.go` | `Plugin`、`Definition`、`Context`、`Navigation`、钩子函数类型 |
| `registry.go` | 并发安全注册、官方插件目录、启停持久化、动态导航与路由挂载 |
| `respond.go` | 插件统一 `{ok,data}` / `{ok,error}` 响应 |
| `communitypulse/` | 官方示例「社区脉搏」 |
| `contentreview/` | 官方内置插件「第三方内容审核」 |

插件元数据包含 `id`、`name`、`version`、`description`、`official`、`system`、`defaults` 与可选 `navigation`。`id` 只允许小写字母、数字和短横线，导航路径必须以 `/` 开头且不得是协议相对地址。`system=true` 的插件始终启用，且不会写入启停状态。

## 编写插件

```go
package example

import (
    "net/http"

    "github.com/hk0/tide/internal/plugin"
)

func New() plugin.Plugin {
    return plugin.Plugin{
        Definition: plugin.Definition{
            ID:          "example",
            Name:        "示例插件",
            Version:     "0.1.0",
            Description: "演示路由、配置与钩子。",
            Official:    true,
            Defaults:    plugin.Config{"limit": 3},
            Navigation: &plugin.Navigation{
                Label: "示例",
                Path:  "/apps/example",
            },
        },
        Routes: func(runtime *plugin.Context) http.Handler {
            return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
                plugin.OK(w, map[string]any{"configured": runtime.Settings})
            })
        },
    }
}
```

在 `internal/api/server.go` 启动阶段显式注册：

```go
if err := example.Register(s.plugins); err != nil {
    log.Fatalf("register example plugin: %v", err)
}
```

插件路由相对挂载在 `/api/plugins/example/`。前端页面需在编译时加入静态路由，例如 `/apps/example`，并通过公开 `pluginNav` 显示导航。

处理请求时，`plugin.Context` 提供 `User`、`Registry`、`DB`、`Settings` 与 `Log`。`User` 是当前登录用户，未登录为 `nil`；`Registry` 可用于读取或管理编译期插件，例如应用中心内置扩展页。

## 钩子

| 事件 | 时机 | 说明 |
| --- | --- | --- |
| `topic.after_create` | 主题写库后 | 通知、索引、观察统计；失败只记录日志 |
| `content.before_publish` | 主题、回复写库前 | 远程文本审核；返回 `ContentDecision`，失败按插件 `failOpen` 放行或拒绝 |
| `image.before_publish` | 上传图片入库前 | 远程图片审核或压缩；返回 `ImageDecision`，可拦截，也可通过 `Data`/`Extension` 替换图片字节 |
| `mail.render` | 发送 HTML 邮件前 | 返回 `MailDecision` 替换主题或正文；变量由宿主按类型白名单提供 |
| `content.link_actions` | 正文渲染后、外链改写前 | 返回 `ContentLinkActionsDecision` 改写正文 HTML，适用于链接旁动作按钮 |

新增钩子时，在 `internal/plugin/types.go` 定义稳定常量和强类型 payload，并在核心写入点调用 `Registry.Emit`。Hook 结果是 `{pluginId,value}` 列表，调用方按业务需要消费。

钩子的 `runtime.Settings` 由 Registry 按插件 ID 从 `plugin.{id}.config` 加载后再合并 `Defaults`，不会复用调用方或其他插件的配置。插件自行调用 `Registry.Emit` 时同样成立。

## 配置与启停

- 启停键为 `plugin.{id}.enabled`，每次请求实时读取，修改后立即生效。
- 公共配置键为 `plugin.{id}.config`；Registry 合并插件 `Defaults`，再交给可选 `NormalizeConfig` 校验。钩子执行前会单独加载所属插件的配置。
- `/api/site` 的 `pluginNav` 只包含已启用的官方插件导航；系统插件始终出现在导航中。
- 内置扩展的启停与应用分发设置位于「应用中心」后台：`/api/plugins/app-center/admin/extensions` 与 `/settings`。

## 官方系统插件「应用中心」

- 页面：`/apps`、`/apps/developer`、`/apps/:slug`
- 插件 ID：`app-center`，模式与接口见 `docs/APPS.md`。
- 能力：社区主题/插件目录、开发者认证、发布审核、推荐位、内置扩展启停、下载分发与 SHA-256 校验。
- 安全边界：只做目录与下载跳转，不远程加载或执行扩展代码。

## 官方内置插件「第三方内容审核」

- 插件 ID：`content-review`，默认启用，可在应用中心「内置扩展」自由停用；启用后挂载 `/api/plugins/content-review`，远程审核仍由设置中的 `enabled` 开关控制。
- 能力：主题与回复写库前做远程文本审核，图片上传入库前做远程图片审核；核心本地敏感词始终保留，云端不可用时可按 `failOpen` 放行或拒绝。
- 设置：`GET/PUT /admin/settings`，字段 `enabled`、`endpoint`、`failOpen`、`textEnabled`、`imageEnabled`、`scene`；`endpoint` 必须是无凭据 HTTPS 地址。
- 测试：`POST /admin/test`（JSON `text`）与 `POST /admin/test-image`（multipart `file`，最大 10MB）。
- 权限：读取和修改设置、执行测试均需 `content` 权限；操作写入审计日志。
- 边界：插件只调用 HTTPS 网关，不加载远程代码；停用或关闭 `enabled` 后核心只做本地关键词审核。

## 官方专属插件（official 构建）

以下插件位于 `internal/plugin/official/`，只通过 `-tags official` 编译进官方 Hub，社区版默认构建不包含：

| 插件 ID | 名称 | 钩子 | 说明 |
| --- | --- | --- | --- |
| `image-optimizer` | 图片压缩 | `image.before_publish` | JPEG/PNG 按最大边长与质量压缩，处理 EXIF 方向，限制 2400 万像素与 2 个并发槽 |
| `mail-template` | 邮件发信模板 | `mail.render` | 欢迎、验证、通知、测试邮件模板；变量白名单、HTML 自动转义、设置与预览接口 |
| `domain-whois` | 域名 WHOIS | `content.link_actions` | 为正文可注册域名追加 WHOIS 图标，点击在站内弹窗查询 RDAP 注册信息（需 Tide 0.9.10+） |
| `music-search` | 音乐搜索 | 路由 | 聚合 QQ/网易云/酷我/酷狗/咪咕/汽水音乐，提供 `GET /api/plugins/music-search/{search,song,url,lyric,platforms}`，服务端缓存与限速；帖子通过 `[music](平台:歌曲ID)` 渲染播放器与同步歌词 |

官方构建命令：

```bash
go build -tags official -trimpath -o tide .
```

以上插件默认关闭。管理员在应用中心详情页点击「一键安装」即启用（`POST /api/plugins/app-center/apps/{slug}/install`），立即生效，无需手动部署或重编译；「停用」为对应 `uninstall`。`mail-template` 的设置与预览接口为 `GET/PUT /api/plugins/mail-template/admin/settings`、`POST /api/plugins/mail-template/admin/preview`，需要 `settings` 权限。`music-search` 启用后其路由才可访问，禁用时前端播放器会提示插件不可用。

官方插件包由 `scripts/package_official_plugins.py` 生成，输出到 `dist/official-plugins/`，包含源码、`manifest.json` 与安装说明，用于审阅与二进制的 `-tags official` 构建。一键安装只翻转已编译插件的启用状态，目录/详情接口用 `compiled`、`installed`、`installable`、`runtime` 字段反映真实状态。

## 官方应用「社区脉搏」

- 页面：`/apps/community-pulse`
- 接口：`GET /api/plugins/community-pulse/summary`
- 能力：社区统计、近期主题、7 日活跃用户、主题创建钩子观察计数。
- 配置：`recentLimit`，默认 3，范围 1–10。

## 后续扩展

- 通知等核心能力逐步迁移为官方插件，继续验证钩子覆盖面。
- 在保持编译期注册和单二进制部署的前提下，补充插件专属设置页与权限声明。
- 插件按形态分层扩展，避免随数量增长反复重编核心二进制：
  - 声明式插件（主题、邮件模板、WHOIS 链接规则等）用清单 + 模板/规则描述，运行时安装，覆盖增长主力。
  - 代码插件走 WASM 沙盒运行时（版本化宿主 API、资源限制），未就绪前应用中心显示「运行能力未就绪」。
  - 依赖重库的官方插件（如图片压缩）保留 `official` 构建或转 WASM 模块，数量受控。
- 前端插件页面注册机制仍保持静态路由，不引入远程代码加载。
