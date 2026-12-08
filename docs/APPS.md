# 应用中心

> 文档索引：[全部文档](README.md) · [API](API.md) · [插件](PLUGINS.md)

应用中心是 Tide 编译期官方系统插件 `app-center`，用于浏览、下载、发布和审核社区主题与插件。插件 ID 为 `app-center`，前台入口为 `/apps`，接口前缀为 `/api/plugins/app-center`。

## 运行模式

| 模式 | 适用 | 能力 |
| --- | --- | --- |
| `client` | 自建社区 | 只读官方 Hub 目录并下载；后台不显示应用中心，认证、发布、审核与管理接口均返回 403 |
| `hub` | 官方站点 | 接收开发者认证、应用发布、版本审核、推荐与下载分发 |

官方 Hub 可在后台「应用中心 → 设置」切换模式、填写 Hub 地址与目录缓存分钟数；自建客户端不提供该后台入口。客户端模式远程读取失败时会回退到缓存；无可用缓存时返回 503。

### 自建实例（client 模式）实际能力

- 前台 `/apps` 可浏览官方 Hub 的已发布应用，支持按类型筛选、搜索、分页与详情。
- 详情页展示版本、兼容范围、SHA-256、更新说明和 HTTPS 包地址，可跳转下载；下载计数发生在 Hub。
- 目录与详情优先实时读取，失败时回退缓存；无缓存返回 503。
- 认证、发布、审核、推荐、分发设置与内置扩展启停目前都在 `/admin` 路由下，client 模式统一返回 403，后台也不显示「应用中心」入口。
- 系统插件 `app-center` 与 `content-review` 始终启用。
- 对于已随当前二进制编译的官方插件（如 `-tags official` 构建中的图片压缩、邮件模板、WHOIS），管理员在详情页点击「一键安装」即启用，立即生效，无需手动部署或重编译；再点「停用」即可关闭。
- 一键安装只翻转已编译插件的启用标记；未内置的插件与主题以 ZIP 包分发，管理员下载后在后台「插件与应用」上传，由内置 JS 引擎校验、安装并热加载，无需重启或重新编译 Tide。
- 安装状态来自本地插件注册表的实际启用状态，目录与详情页一致展示「已安装」。

### Hub 地址发现

自建客户端默认从仓库指针发现最新的官方 Hub 地址：

- 指针文件：仓库根目录 `appcenter.json`（`{"hubUrl":"https://…"}`），客户端内置 `https://gitea.com/xkd/bbs/raw/branch/main/appcenter.json`。
- 成功结果缓存 6 小时，失败后 5 分钟重试；发现失败时沿用上次成功的地址或内置默认 `https://bbs.hk0.cc`。
- 管理员通过配置显式指定的 Hub 地址优先级最高，不会被发现结果覆盖；Hub 模式自身不发起发现。
- 指针仅接受 HTTPS 且不带凭据的 Hub 地址，客户端只读取其目录与下载跳转，不加载远程代码。

## 安全边界

- 应用包只允许 HTTPS 下载地址，并强制 64 位 SHA-256 摘要。
- 「一键安装」仅启用已编译进当前二进制的官方插件。ZIP 插件由管理员主动上传，运行在 goja 沙箱中，只能通过白名单宿主 API 与 Tide 交互，不开放任意文件、网络或系统调用。
- 安装/停用要求 `apps.manage`，并在 Hub 与自建实例均可用；系统插件不可停用。
- 应用说明使用 Markdown 安全渲染，链接仅接受 HTTPS。
- 下载计数在 Hub 跳转前原子加一。

## 状态

- 应用：`draft` → `pending` → `published` / `rejected`，可转 `archived`。
- 版本：`pending` → `published` / `rejected`。
- 开发者：`pending` → `approved` / `rejected`，已认证可被 `revoked`。

公开目录只展示已发布应用的最新已发布版本。审核操作写入操作审计。

## 权限

| 权限 | 说明 |
| --- | --- |
| `apps.manage` | 管理内置扩展启用状态与应用中心分发设置 |
| `apps.review` | 审核开发者认证、应用与版本，维护推荐位 |

管理员角色自动拥有全部权限。系统插件 `app-center` 始终启用，无法在后台停用。

## 公开接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/plugins/app-center/meta` | 模式、Hub 地址、当前用户能力、分类与运行时能力（`runtime.compiled`/`runtime.jsPlugins`/`runtime.pluginApi`/`runtime.pluginFormat`） |
| GET | `/api/plugins/app-center/catalog` | 目录，支持 `kind`、`q`、`page`、`size` |
| GET | `/api/plugins/app-center/apps/{slug}` | 应用详情与已发布版本 |
| GET | `/api/plugins/app-center/apps/{slug}/download` | 跳转到应用包并计数，可带 `version` |
| GET | `/api/plugins/app-center/hub/catalog` | 仅 Hub 模式可用的目录接口 |
| GET | `/api/plugins/app-center/hub/apps/{slug}` | 仅 Hub 模式可用的详情接口 |

## 一键安装接口

需登录且具备 `apps.manage`，Hub 与自建实例均可用：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/plugins/app-center/apps/{slug}/install` | 启用已编译的官方插件；ZIP 插件返回 409 并提示到后台安装 |
| POST | `/api/plugins/app-center/apps/{slug}/uninstall` | 停用已编译的官方插件；系统插件返回 409 |
| GET | 目录/详情 | 每个应用带 `compiled`、`installed`、`installable`、`runtime` 字段；`runtime` 为 `compiled`、`zip` 或 `theme` |

自建实例与 Hub 都通过后台「插件管理」安装本地 ZIP 插件，核心接口为 `GET/POST /api/admin/plugins/runtime` 与 `PUT/DELETE /api/admin/plugins/runtime/{id}`，分别用于列出、上传 ZIP、启停和卸载运行时插件。应用中心的发布、审核、推荐与分发设置仍只在官方 Hub 提供，自建实例统一返回 403。

## 成员接口

需登录：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/plugins/app-center/me` | 开发者资料与我的应用 |
| POST | `/api/plugins/app-center/developers/apply` | 提交或重新提交开发者认证 |
| POST | `/api/plugins/app-center/apps` | 创建应用并提交首个版本，`draft=true` 存草稿 |
| PUT | `/api/plugins/app-center/apps/{id}` | 修改草稿或未通过应用的资料 |
| POST | `/api/plugins/app-center/apps/{id}/versions` | 为已发布或未通过应用提交新版本 |
| POST | `/api/plugins/app-center/apps/{id}/submit` | 提交草稿或未通过应用审核 |
| POST | `/api/plugins/app-center/apps/{id}/archive` | 归档应用 |

## 管理接口

管理路由位于 `/api/plugins/app-center/admin`，仅 Hub 模式可用；Client 实例请求统一返回 403。按权限区分：

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/overview` | 任一应用权限 | 待审数量、已发布数量与累计下载 |
| GET | `/extensions` | `apps.manage` | 内置扩展清单 |
| PUT | `/extensions/{id}` | `apps.manage` | 启用或停用内置扩展；系统插件返回 409 |
| GET | `/settings` | `apps.manage` | 读取应用中心设置 |
| PUT | `/settings` | `apps.manage` | 保存模式、Hub 地址与缓存分钟数 |
| GET | `/developers` | `apps.review` | 开发者认证列表，可按 `status` 过滤 |
| PUT | `/developers/{id}` | `apps.review` | `approve`、`reject` 或 `revoke` |
| GET | `/apps` | `apps.review` | 应用列表，可按 `status` 过滤 |
| PUT | `/apps/{id}` | `apps.review` | 更新推荐位 `featured` |
| PUT | `/apps/{id}/review` | `apps.review` | 审核应用 `approve` / `reject` |
| PUT | `/apps/{id}/versions/{versionId}/review` | `apps.review` | 审核版本 `approve` / `reject` |

## 数据表

- `appcenter_developers`：`user_id` 唯一，保存展示名、真实姓名、联系方式、经历、作品集与审核状态。
- `appcenter_apps`：`slug` 唯一，保存类型、简介、说明、许可证、状态、推荐位与下载数。
- `appcenter_app_versions`：`(app_id, version)` 唯一，保存下载地址、SHA-256、兼容范围、更新说明与审核状态。

插件首次请求时自动迁移以上表。
