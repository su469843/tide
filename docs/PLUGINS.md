# 扩展与插件

> 文档索引：[全部文档](README.md) · [API](API.md) · [应用中心](APPS.md) · [主题](THEMES.md)

潮汐 Tide 的定位是单二进制社区。扩展遵循一个原则：通用能力进核心，场景能力走 JS 运行时插件，视觉差异交给主题。编译期 Go 插件仅作为遗留路径保留，不再新增。

## 安全边界

- 插件分两种形态：官方 Go 插件随 Tide 源码编译进二进制；第三方代码插件以受控 JS 脚本在运行时安装，无需重编译或重启。
- 不加载远程 JavaScript、动态库或本机原生进程；JS 由 goja 纯 Go 解释执行，只能访问宿主显式注入的 `tide` 能力对象。
- 插件停用后，其 `/api/plugins/{id}/*` 路由统一返回 JSON 404，核心论坛仍可完整使用。
- 插件不得改写核心表结构；需要存储时使用插件专属键值 `tide.kv` 或 `settings`。
- 插件失败不得中断核心写操作；强一致校验应显式返回错误。
- JS 插件受单次调用超时、请求/响应体积与并发数限制；超限直接返回错误，不影响宿主进程。

## 当前实现

核心注册表位于 `internal/plugin`：

| 文件 | 作用 |
| --- | --- |
| `types.go` | `Plugin`、`Definition`、`Context`、`Navigation`、钩子函数类型 |
| `registry.go` | 并发安全注册、已安装插件目录（系统与运行时常量）、启停持久化、动态导航与路由挂载 |
| `respond.go` | 插件统一 `{ok,data}` / `{ok,error}` 响应 |
| `communitypulse/` | 核心示例「社区脉搏」，不列入已安装插件 |
| `contentreview/` | 核心审核服务，不列入已安装插件 |
| `jsengine/` | JS 运行时插件引擎（清单、宿主能力、单 ZIP 安装） |

插件元数据包含 `id`、`name`、`version`、`description`、`official`、`system`、`defaults` 与可选 `navigation`。`id` 只允许小写字母、数字和短横线，导航路径必须以 `/` 开头且不得是协议相对地址。`system=true` 的插件始终启用，且不会写入启停状态。

## 30 分钟跑通：写一个 JS 插件

不需要 Go，也不需要重新编译 Tide。一个插件就是一个目录加一个 ZIP：

```text
tide_hello/
  manifest.json   清单：id、名称、版本、入口与权限
  main.js         入口脚本：handle(req) 处理路由，onHook(name, payload) 响应钩子
```

完整可运行示例在仓库 `examples/plugins/`：

- `tide_content-guard` —— 发布前拦截敏感词与过短内容（`content.before_publish`）
- `tide_link-badge` —— 给正文外链加域名角标（`content.link_actions`）
- `tide_heartbeat-ping` —— 定时推送心跳（`schedule`）

### 第 1 步：生成骨架

```bash
./scripts/tide new plugin tide_hello "示例插件"
```

会得到 `tide_hello/manifest.json`、`main.js` 与 `README.md`，目录名不合规时会自动补成 `tide_` 作者段。

### 第 2 步：写清单

```json
{
  "id": "tide_hello",
  "name": "示例插件",
  "version": "1.0.0",
  "description": "一句话说明这个插件做什么。",
  "entry": "main.js",
  "permissions": ["config.read"],
  "limits": { "timeoutMs": 2000, "maxRequestBytes": 1048576, "maxResponseBytes": 1048576, "concurrency": 4 }
}
```

| 字段 | 说明 |
| --- | --- |
| `id` | `作者标识_插件名称`，小写字母、数字、短横线，用一次下划线分隔 |
| `name` / `version` | 后台显示名与插件自己的版本号（和 Tide 版本无关） |
| `entry` | 入口脚本，必须在包内且以 `.js` 结尾 |
| `permissions` | 只声明真正用到的能力；没声明就调 `tide.config.get` 之类会直接抛错 |
| `limits` | 单次调用的超时、请求/响应体积与并发上限 |
| `schedule` | 可选，`{ "everyMinutes": 30 }`，需要定时钩子时加 |

### 第 3 步：响应一个请求

插件路由挂在 `/api/plugins/<id>/` 下，入口是全局函数 `handle(req)`，返回 `{ status, body }`，`body` 必须是字符串：

```js
function handle(req) {
  // req: { method, path, query, body }，query 是原始查询串（如 "limit=3"），需要自己解析
  if (req.method === "GET" && req.path === "/ping") {
    return { status: 200, body: JSON.stringify({ ok: true, data: { pong: true } }) };
  }
  return { status: 404, body: JSON.stringify({ ok: false, error: "未知路由" }) };
}
```

### 第 4 步：挂一个钩子

钩子才是插件和站点真正互动的地方。宿主同步调用 `onHook(name, payloadJSON)`，返回值会按钩子语义生效；`payloadJSON` 是字符串，先 `JSON.parse`：

```js
function onHook(name, payloadJSON) {
  if (name !== "content.before_publish") return null;
  var payload = JSON.parse(payloadJSON);
  var cfg = JSON.parse(tide.config.get() || "{}");   // 需要 config.read 权限
  if (String(cfg.bannedWords || "").split(",").some(function (w) {
        return w && payload.text.indexOf(w) >= 0;
      })) {
    return { blocked: true, provider: "tide_hello", reason: "内容包含不允许的词" };
  }
  return { blocked: false };
}
```

| 钩子 | 触发时机 | 载荷 | 返回 |
| --- | --- | --- | --- |
| `content.before_publish` | 主题/回复写入前 | `{text, kind}` | `{blocked, provider, reason}`，`blocked` 为真时拒绝发布 |
| `content.link_actions` | 正文渲染后、外链改写前 | `{html, host}` | `{html}` 替换正文；空字符串表示不改 |
| `image.before_publish` | 图片入库前 | `{name, data}`（`data` 为 base64） | `{blocked, reason, data, extension}`，可拒绝或替换图片 |
| `mail.render` | 发信前 | `{kind, subject, html, vars}` | `{subject, html}` 替换邮件内容 |
| `topic.after_create` | 主题落库后 | 主题对象 | 返回值忽略，适合做统计、通知 |
| `post.after_create` | 回复落库后 | `{topicId, postId, userId, topicAuthorId, floor}` | 忽略；适合首帖奖励、自动回复 |
| `user.registered` | 新账号创建后 | `{userId, username, nickname}` | 忽略；适合欢迎、初始化 |
| `checkin.after` | 签到成功后 | `{userId, day, points, streak}` | 忽略；适合签到奖励 |
| `schedule` | 到达 `everyMinutes` 时 | `{at, intervalMinutes}` | 任意可 JSON 化对象，仅用于记录 |

钩子可能对同一段内容触发多次，改写 HTML 时要幂等（`tide_link-badge` 用已有标记直接放行）。
需要什么能力就加什么能力：能力清单见下方「宿主能力」，没有的可以向官方提，宿主通过新增 `tide.*` 方法扩展，不改变已有接口。

### 第 5 步：打包、安装与重载

```bash
./scripts/tide pack tide_hello          # 生成 ZIP 与 SHA-256
./scripts/tide check tide_hello         # 只校验不打包
```

后台上传 ZIP：先看清单与权限，确认后写入磁盘并热加载，无需重启。改完 `main.js` 可以直接覆盖上传，或调 `POST /api/admin/plugins/runtime/{id}/reload`；升级前的版本会留备份，可一键回滚。

### 第 6 步：调试

- `tide.log(msg)` 写入插件日志，后台「插件日志」面板可见，不要打印用户正文。
- 超时、抛错只影响这一次调用，返回 500，核心论坛继续可用。
- 常见错误：权限没声明（`缺少权限: config.read`）、`body` 返回了对象而不是字符串、超过 `limits` 的体积或并发上限。

## 插件页面容器

插件不需要改前端也能有自己的页面。约定：

1. 插件实现 `GET /page`，返回声明式 JSON；
2. 清单里把导航指向 `/p/<插件 id>`；
3. 前端 `/p/:id` 统一渲染，只认白名单区块，**不渲染插件 HTML**。

页面响应：

```json
{
  "title": "会员中心",
  "description": "等级由积分、主题、回复与签到共同决定。",
  "blocks": [
    { "type": "stats", "items": [{ "label": "当前等级", "value": "Lv2" }] },
    { "type": "progress", "label": "距下一级", "value": 46, "max": 100, "caption": "还差 214 分" },
    { "type": "list", "items": [{ "title": "No.1 某人", "subtitle": "Lv5 · 远洋", "value": "6041 分", "href": "/u/1" }] },
    { "type": "actions", "items": [{ "label": "返回首页", "href": "/" }] }
  ]
}
```

可用区块：

| `type` | 字段 |
| --- | --- |
| `heading` | `text` |
| `text` | `text`（纯文本，保留换行） |
| `notice` | `text`、可选 `tone: "info" / "warn"` |
| `stats` | `items[]`：`label`、`value`、可选 `hint`，最多 12 个 |
| `progress` | `label`、`value`、`max`、可选 `caption` |
| `list` | `items[]`：`title`、可选 `subtitle` / `value` / `href` |
| `table` | `columns[]`、`rows[][]`，列最多 8 |
| `image` | `{src, alt?, href?, caption?}`：`src` 仅允许 `/uploads/`、`/api/plugins/` 前缀或 https 公网地址；`href` 同规则 | 单张图片卡片 |
| `markdown` | `text`（Markdown）；宿主渲染后写入 `html` 字段，前端渲染该 HTML | 文档正文 |
| `actions` | `items[]`：`label`、`href`、可选 `variant: "default" / "outline"` |

约束：

- 单页最多 30 个区块、列表/表格最多 100 行；文本由前端截断，避免插件撑爆页面。
- `href` 以 `/` 开头走站内路由，其余按外链处理并加 `noopener noreferrer nofollow`。
- 兼容性由插件自己保证：页面数据里不要放内部实现细节，改版只增字段不删字段。

导航是可选的：不写 `navigation` 时页面仍可通过 `/p/<id>` 直达，插件不会出现在站点的顶部导航里。

## 入口放在哪里：navigation.slot

插件声明 `navigation` 时可以指定 `slot`，决定入口出现在哪：

| slot | 位置 |
| --- | --- |
| `header`（默认） | 顶部导航 + 手机悬浮菜单，兼容未写 slot 的存量插件 |
| `quick` | 只进手机悬浮菜单 |
| `more` | 只进 `/more`「更多」聚合页 |
| `home` | 首页信息流顶部的轻量入口卡（分类 tabs 之下、列表之上），最多展示 3 个 |
| `none` | 不显示入口，页面仍可用 `/p/<id>` 直达 |

`home` 只做入口展示，不新增页面能力，页面本身仍由插件自己的路由提供；它不占用顶部导航和悬浮菜单，适合「想在首页露头、又不想挤 tab」的场景。首页最多渲染 3 个 `home` 入口，超出部分按插件 ID 顺序截断，前端不做分页。

建议第三方插件用 `more`：极简主题的顶部 tab 位置有限，聚合到「更多」比每个插件占一个 tab 更可持续；只有官方或用户明确要高频访问的插件才用 `header`。

`GET /api/site` 对应字段：`pluginNav`（header）、`pluginQuick`（quick，保留字段，手机悬浮菜单不渲染插件入口）、`pluginMore`（more）、`pluginHome`（home，首页版块行三点菜单）。`home` 入口只出现在 `pluginHome`，不会混入顶部导航或悬浮菜单。

## 个人主页面板

比新开页面更轻的做法，是把内容嵌进「我的」：会员等级、签到统计、成就这类信息本来就属于个人资料。

- 清单写 `"panels": ["profile"]`；
- 实现 `GET /profile`，返回 `{ "blocks": [...] }`，区块类型与页面容器完全一致；
- 登录用户打开自己的主页（`/u/<自己>`，底部「我的」直达）时，宿主拉取所有 `profile` 面板并依次渲染；未登录或看别人主页不显示；
- 面板不占顶部导航，也不需要 `navigation`。

`GET /api/site` 的 `profilePanels` 会列出当前启用且声明了 `profile` 的插件：`[{pluginId,label}]`，前端据此拉取 `/api/plugins/<id>/profile`（客户端仍要按插件启用状态容错，插件停用后接口返回 404）。

示例：`examples/plugins/tide_member-level` 把等级、称号、进度与成员榜嵌进「我的」，不再提供独立页面。

## 编写编译期插件（仅遗留）

> 编译期 Go 插件只保留给随官方构建的系统能力，第三方扩展请走上文的 JS 运行时路径。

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

处理请求时，`plugin.Context` 提供 `User`、`Registry`、`DB`、`Settings` 与 `Log`。`User` 是当前登录用户，未登录为 `nil`；`Registry` 可用于读取或管理已安装插件（系统组件与运行时插件）。

## 钩子实现（核心开发者）

JS 插件看到的钩子契约见上文「第 4 步：挂一个钩子」。以下是宿主侧的实现约定：新增钩子时在 `internal/plugin/types.go` 定义稳定常量与强类型 payload，并在核心写入点调用 `Registry.Emit`。

| 事件 | 时机 | 说明 |
| --- | --- | --- |
| `topic.after_create` | 主题写库后 | 通知、索引、观察统计；失败只记录日志 |
| `content.before_publish` | 主题、回复写库前 | 远程文本审核；返回 `ContentDecision`，失败按插件 `failOpen` 放行或拒绝 |
| `image.before_publish` | 上传图片入库前 | 远程图片审核或压缩；返回 `ImageDecision`，可拦截，也可通过 `Data`/`Extension` 替换图片字节 |
| `mail.render` | 发送 HTML 邮件前 | 返回 `MailDecision` 替换主题或正文；变量由宿主按类型白名单提供 |
| `content.link_actions` | 正文渲染后、外链改写前 | 返回 `ContentLinkActionsDecision` 改写正文 HTML，适用于链接旁动作按钮 |
| `schedule` | 按插件声明的间隔 | 宿主每分钟给一次节拍，插件自己判断是否到点；用于摘要推送、站外备份搬运、数据同步等周期任务 |

Hook 结果是 `{pluginId,value}` 列表，调用方按业务需要消费。

钩子的 `runtime.Settings` 由 Registry 按插件 ID 从 `plugin.{id}.config` 加载后再合并 `Defaults`，不会复用调用方或其他插件的配置。插件自行调用 `Registry.Emit` 时同样成立。

## 配置与启停

- 启停键为 `plugin.{id}.enabled`，每次请求实时读取，修改后立即生效。
- 公共配置键为 `plugin.{id}.config`；Registry 合并插件 `Defaults`，再交给可选 `NormalizeConfig` 校验。钩子执行前会单独加载所属插件的配置。
- `/api/site` 的 `pluginNav` 只包含已启用的系统组件与运行时插件导航。
- 系统组件始终启用；运行时插件在后台「应用中心 → 已安装插件」启停。应用分发设置位于「应用中心 → 设置」，仅官方 Hub 可见。

## 官方系统插件「应用中心」

- 页面：`/apps`、`/apps/developer`、`/apps/:slug`
- 插件 ID：`app-center`，模式与接口见 `docs/APPS.md`。
- 能力：社区主题/插件目录、开发者认证、发布审核、推荐位、下载分发与 SHA-256 校验。
- 安全边界：只做目录与下载跳转，不远程加载或执行扩展代码。

## 官方内置插件「第三方内容审核」

- 插件 ID：`content-review`，作为核心审核服务默认启用，后台「安全管理 → 内容审核」配置；不再出现在「已安装插件」列表，远程审核仍由设置中的 `enabled` 开关控制。
- 能力：主题与回复写库前做远程文本审核，图片上传入库前做远程图片审核；核心本地敏感词始终保留，云端不可用时可按 `failOpen` 放行或拒绝。
- 设置：`GET/PUT /admin/settings`，字段 `enabled`、`endpoint`、`failOpen`、`textEnabled`、`imageEnabled`、`scene`；`endpoint` 必须是无凭据 HTTPS 地址。
- 测试：`POST /admin/test`（JSON `text`）与 `POST /admin/test-image`（multipart `file`，最大 10MB）。
- 权限：读取和修改设置、执行测试均需 `content` 权限；操作写入审计日志。
- 边界：插件只调用 HTTPS 网关，不加载远程代码；停用或关闭 `enabled` 后核心只做本地关键词审核。

## 官方插件（JS 运行时）

0.13.4 起，图片压缩、邮件模板、域名 WHOIS、音乐搜索改为随二进制分发的 **JS 运行时插件**，源码位于仓库 `plugins/` 目录，安装到 `data/plugins/` 后由 goja 引擎加载，无需重新编译即可启停。插件 ID 遵循 `作者标识_插件名称` 规范，官方插件使用 `tide_` 前缀。

| 插件 ID | 名称 | 钩子 / 路由 | 说明 |
| --- | --- | --- | --- |
| `tide_image-optimizer` | 图片压缩 | `image.before_publish` | JPEG/PNG 按最大边长与质量压缩，处理 EXIF 方向，限制 2400 万像素 |
| `tide_mail-template` | 邮件发信模板 | `mail.render` | 欢迎/验证/通知/测试邮件模板；设置 `GET/PUT /api/plugins/tide_mail-template/admin/settings`、预览 `POST /api/plugins/tide_mail-template/admin/preview` |
| `tide_domain-whois` | 域名 WHOIS | `content.link_actions` | 为正文可注册域名追加 WHOIS 图标，站内弹窗查询 RDAP 注册信息 |
| `tide_music-search` | 音乐搜索 | `GET /api/plugins/tide_music-search/{search,song,url,lyric,platforms,stream}` | 聚合 QQ/网易云/酷我/酷狗/咪咕/汽水音乐，服务端缓存与限速；帖子通过 `[music](平台:歌曲ID)` 渲染播放器与同步歌词 |
| `tide_daily-wallpaper` | 每日壁纸 | `GET /api/plugins/tide_daily-wallpaper/{today,img,history,page,status,profile}` | 从 Bing 每日壁纸取图，同源图片代理与历史归档 |
| `tide_docs` | 文档中心 | `GET /api/plugins/tide_docs/{page,doc,list}` | Markdown 文档发布与目录导航，内容存插件 KV |
| `tide_webhook` | 事件推送 | `topic.after_create` / `post.after_create` / `user.registered` / `checkin.after` | 把发帖、回复、注册、签到推送到 Telegram/Discord/企业微信/钉钉/飞书或通用 Webhook |

重依赖能力由 Go 侧提供，JS 只做编排与读取配置：图片压缩复用 `internal/imageopt`，外链装饰复用 `internal/linkactions`，媒体代理复用宿主的 `http.proxy`（允许 http/https、多跳重定向，浏览器 UA，拨号阶段阻断内网地址）。

### 已移除：编译期官方插件

0.13.4 起旧的编译期实现（`internal/plugin/official/`，旧 ID 如 `music-search`、`image-optimizer`）已删除，`-tags official` 不再编入这些插件，官方能力全部由上方运行时 JS 插件提供。升级旧部署时，数据库里遗留的 `plugin.<旧ID>.config/.enabled` 设置项不再生效，对应能力以 `tide_*` 插件为准。

运行时插件源码位于仓库 `plugins/tide_*`，通过 `//go:embed all:plugins` 内嵌进二进制；进程启动时若 `data/plugins/<id>/manifest.json` 不存在则自动释放，已存在的目录保持不变。运维也可经「应用中心 → 已安装插件」上传 ZIP 包覆盖。

插件引擎只保留 JS 运行时（goja）：后续插件一律按 JS 引擎开发，不再提供编译期 Go 插件或其它运行时。「应用中心 → 已安装插件」只列出 JS 运行时插件，不再区分编译期/系统插件；上传、启停与卸载都在这里完成。

「应用目录」只把运行时 JS 插件识别为已安装（`installed=true`、`runtime=zip`、可配置），使目录与「已安装插件」一致；主题仍是声明式 bundle（`runtime=theme`）。

## JS 运行时插件

除编译期 Go 插件外，Tide 支持上传一个 ZIP 包热安装 JS 插件，运行在 goja 纯 Go 引擎中，不需要重启或重新编译。作者只写 JavaScript 与 manifest.json，不涉及任何编译流程。相关实现位于 `internal/plugin/jsengine`，安装目录为 `data/plugins/<id>/`。

### 一键脚手架

想最快写出第一个插件，用仓库自带的 `scripts/tide`：

```bash
./scripts/tide new plugin my-plugin "我的插件"   # 生成 manifest.json + main.js + README
# 编辑 manifest.json / main.js …
./scripts/tide pack my-plugin                    # 产出 dist/my-plugin.zip 与 SHA-256
./scripts/tide check my-plugin                   # 只校验不产出（复用官方打包规则）
```

生成的骨架默认采用 `tide_` 作者段（id 形如 `tide_my-plugin`）；若目录名本身已是「作者标识_插件名称」（如 `acme_widgets`），则直接沿用。`pack` 自动识别插件/主题并调用 `scripts/pack-plugin.sh` / `scripts/pack-theme.sh` 做同一套校验（id 规范、入口存在、`schedule.everyMinutes` 范围、8MB 上限等），拿到的 ZIP 直接在后台「应用中心 → 已安装插件」上传安装。可运行的完整示例见 `examples/plugins/heartbeat-ping`。

磁盘结构：

```text
data/plugins/<id>/
  manifest.json   插件清单
  main.js         入口脚本（文件名由 manifest.entry 指定，必须位于包内且以 .js 结尾）
  assets/...      可选静态资源
```

清单示例：

```json
{
  "id": "tide_hello-js",
  "name": "Hello JS",
  "version": "1.0.0",
  "description": "示例插件",
  "entry": "main.js",
  "navigation": { "label": "示例", "path": "/hello-js" },
  "permissions": ["user.read"],
  "limits": { "timeoutMs": 2000, "maxRequestBytes": 1048576, "maxResponseBytes": 1048576, "concurrency": 4 }
}
```

需要周期执行时再加一段：

```json
{ "schedule": { "everyMinutes": 30 } }
```

`everyMinutes` 取值 1–10080（7 天）。宿主每分钟检查一次，只有到点才真正进沙箱调用 `onHook("schedule", payload)`，`payload` 为 `{"at":"2026-12-12T10:00:00+08:00","intervalMinutes":30}`。进程重启后从「现在 + 间隔」重新计时，不会在重启瞬间把所有任务一起触发；覆盖安装会重置计时。

`id` 遵循 `作者标识_插件名称` 规范：小写字母、数字与短横线，作者段与名称段之间用一个下划线连接（如 `tide_music-search`），用于隔离不同作者的插件。`timeoutMs` 最大 15000，并发数最大 16，单包解压上限 8MB、文件数上限 128。

入口脚本导出全局函数 `handle(req)`，返回 `{ status, body }`，`body` 为字符串（通常是 `JSON.stringify` 的结果）：

```js
function handle(req) {
  // req: { method, path, query, body }，query 是原始查询串（如 "limit=3"），需要自己解析
  if (req.method === "GET" && req.path === "/ping") {
    return { status: 200, body: JSON.stringify({ ok: true, data: { pong: true } }) };
  }
  return { status: 404, body: JSON.stringify({ ok: false, error: "未知路由" }) };
}
```

宿主注入的 `tide` 能力对象（按 `permissions` 细粒度授权，未声明的调用抛错）：

| 能力 | 权限 | 说明 |
| --- | --- | --- |
| `tide.hostVersion` | 无 | 宿主 Tide 版本，字符串，仅用于展示与日志 |
| `tide.user()` | `user.read` | 当前登录用户 `{id,name,role}` |
| `tide.members.get(userId)` | `user.read` | 成员统计 `{id,name,role,group,coins,points,topics,posts,checkins,streak,joinedDays}`；`0` 表示当前用户 |
| `tide.members.top(limit)` | `user.read` | 按积分排序的成员统计列表，`limit` 1–50，默认 10 |
| `tide.balance()` | `coins.read` | `{coins,points,rate}` |
| `tide.transfer(toUserId, coins, memo)` | `coins.transfer` | 调用者向他人转账，事务内双笔记账 |
| `tide.grantCoins(userId, coins, memo)` | `coins.grant` | 给成员发放金币；单次 ≤1000、每插件每日 ≤5000，写审计日志 |
| `tide.kv.get/set/del(key[,value])` | `kv` | 插件专属键值存储，按插件 ID 隔离 |
| `tide.redpacket.fund(topicId,coins,count,message,replyRequired)` | `redpacket.fund` | 发红包，宿主原子托管资金 |
| `tide.redpacket.claim(packetId)` | `redpacket.claim` | 领取一个红包份额 |
| `tide.redpacket.list(topicId)` / `tide.redpacket.active()` | `redpacket.read` | 查询主题红包 / 广场红包 |
| `tide.http.request(method,url,headersJSON,body)` | `http.request` | 发起 HTTPS 请求（仅公网、最多 3 跳重定向、16MB 上限），返回 `{status,body}` |
| `tide.http.proxy`（媒体代理） | `http.proxy` | `/api/plugins/<id>/stream` 由宿主转发上游音频/视频，阻断内网地址 |
| `tide.config.get/save(json)` | `config.read` / `config.write` | 读取/保存插件设置，按插件 ID 隔离 |
| `tide.image.optimize(base64,optionsJSON)` | `image.optimize` | 压缩图片，返回 `{blocked,reason,extension,data}` |
| `tide.whois.decorate(html,siteHost,optionsJSON)` | `whois.decorate` | 为正文外链追加 WHOIS 按钮，复用 `internal/linkactions` |

除 `tide.log(msg)` 外，涉及数据的能力返回 JSON 字符串，脚本用 `JSON.parse` 读取。金币等资金操作全部在宿主事务内完成，插件无法直接改写余额。

### 定时任务的写法

运行时插件只有一个入口 `onHook(name, payloadJSON)`，按 `name` 分派；`schedule` 也走这里：

```js
function onHook(name, payloadJSON) {
  if (name !== "schedule") return null;              // 其他钩子不处理就返回 null
  var payload = JSON.parse(payloadJSON || "{}");
  var cfg = JSON.parse(tide.config.get() || "{}");
  if (!cfg.webhookUrl) return { skipped: true };     // 没配置就别刷错误日志
  var res = JSON.parse(tide.http.request("POST", cfg.webhookUrl,
    JSON.stringify({ "Content-Type": "application/json" }),
    JSON.stringify({ at: payload.at, version: tide.hostVersion })));
  if (res.status >= 400) throw new Error("webhook " + res.status);
  return { status: res.status };
}
```

约束与细节：

- 钩子必须快速返回，超时由 `limits.timeoutMs` 控制（默认 2000ms，上限 15000ms），超时会被中断并记一条 `504`。
- 返回值会被序列化进日志摘要，不要回传大对象；不要把 token 写进返回值。
- 未声明 `schedule` 的插件不会被唤醒；声明的间隔会写进安装确认页，管理员能看到「每 N 分钟唤醒一次」。
- 完整可运行示例：`examples/plugins/heartbeat-ping`。

### 改完代码怎么立刻看到效果

- 开发时直接改服务器上的 `data/plugins/<id>/main.js`，调 `POST /api/admin/plugins/runtime/{id}/reload` 即可重新编译并生效，不必重新打包上传；启用状态保持，定时计时会重置。
- 正式交付仍走 ZIP：`./scripts/pack-plugin.sh <插件目录>` 会校验清单字段、入口文件、权限声明与定时间隔，打包后在插件目录内生成 ZIP（不带父目录）并打印 SHA-256，安装时把它填进 `sha256` 即可校验包完整性。
- 日志：后台插件卡片的「日志」对话框看最近 50 条；完整记录按行 JSON 落在 `data/logs/plugins/<id>.log`，单文件 1MB 后滚动为 `.log.1`，可直接 `tail -f` / `grep`，不进审计库。
- 只做本地包导入：不提供「填链接安装」。服务端主动访问外部地址会引入 SSRF 面，且下载内容与页面展示之间仍可能被替换；插件包请先下载到本机，核对 SHA-256 后再上传。

**站外备份为什么不内置**：站点备份只保留 `data/backups/` 本地快照（可配间隔与份数），内核不接对象存储、不存第三方凭证。异地副本按插件思路做——宿主计划开放两个只读能力 `backup.list()`（名称、时间、大小）与 `backup.read(name)`（返回 base64 或临时下载地址），插件拿到后用 `tide.http.request` 推到 S3 预签名地址或其他接收端。届时权限仍限定 `apps.manage`，每次读取写审计日志，且不能删除或篡改快照。

安装：管理接口（需要 `apps.manage` 权限）只保留一个上传入口，落盘前会先 `InspectZip` 并展示权限。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/admin/plugins/runtime` | 列出运行时插件及启用状态 |
| `POST` | `/api/admin/plugins/runtime` | `multipart/form-data`，`file` 为 ZIP 包，可选 `sha256` 用于校验包摘要；校验清单、防路径穿越、编译脚本后原子落盘（临时目录 + rename）并立即启用 |
| `POST` | `/api/admin/plugins/runtime/{id}/reload` | 从磁盘重新编译并注册，保持启用状态；开发时改完脚本直接调用 |
| `DELETE` | `/api/admin/plugins/runtime/{id}` | 停用并注销运行时插件，保留磁盘文件以便恢复 |

ZIP 包内必须包含 `manifest.json` 与入口脚本（默认 `main.js`）。管理员在后台「应用中心 → 已安装插件」上传安装、启停与卸载。上传时若提供 `sha256`，服务端会先核对包摘要，不匹配则拒绝安装；响应返回 `{ manifest, sha256 }` 便于记录。

## 稳定契约：不设 API 版本，也不弃用

插件和宿主之间只有一份契约，没有 v1/v2/v3。与 Typecho 的插件模型一致：写一次，长期可用。

- **只增不改**：新增能力、字段、钩子直接进入现有契约；`handle(req)` 签名、`/api/plugins/<id>/*` 路由、权限名、`{status, body}` 返回结构、已有 `tide.*` 方法的入参与返回字段都不改变语义。
- **不设版本号**：`manifest.json` 不需要 `apiVersion`，旧包带着该字段会被忽略，不影响安装；`tide.apiVersion`、`tide.compat`、`tide.supports()` 已移除，不要依赖。
- **不弃用**：不会为了换接口而让旧插件失效，也不设弃用期。缺能力就往契约里补（例如要读站点配置就加 `tide.config.get`），不另开一代接口。
- **升级无需重打包**：Tide 升级后插件照常加载；只有插件自己要用新能力时才需要改代码重新上传。
- 唯一例外是安全修复：某个能力被证明可以被滥用时，宿主会缩小其授权范围，并在更新说明里写清影响，不会静默改变返回值。

`tide.hostVersion` 只读，仅用于展示或日志；判断能力是否可用看 `manifest.permissions` 与宿主是否提供该能力，不要用版本号做分支。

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
  - 代码插件走 JS 运行时（版本化宿主 API、资源限制），已支持单 ZIP 上传安装；重依赖能力（图片压缩、外链装饰）由 Go 宿主以权限化方法暴露，JS 只做编排。
  - 现有四款官方插件已迁移为运行时 JS，后续新增官方能力默认走运行时，`official` 构建仅保留历史遗留插件。
- 前端插件页面注册机制仍保持静态路由，不引入远程代码加载。
