# API 说明

> 文档索引：[全部文档](README.md) · [安装](INSTALL.md) · [部署](DEPLOYMENT.md) · [插件](PLUGINS.md) · [应用中心](APPS.md)

所有接口位于 `/api` 下，返回 JSON。

> 全量路由见 [API_ROUTES.md](API_ROUTES.md)（由测试从真实路由生成，禁止手改）。改动路由后跑 `make api-routes`；CI 会校验清单与路由一致，并校验本文表格引用的路径都存在。

## 约定

成功：

```json
{ "ok": true, "data": { } }
```

失败：

```json
{ "ok": false, "error": "错误信息" }
```

- 认证使用 Cookie `tide_sess`，浏览器端 `fetch` 需带 `credentials: "same-origin"`（前端已封装）。
- 分页参数：`page`（默认 1）、`size`（默认 20，上限 50）。
- 时间字段为 RFC3339。
- `POST`/`PUT` 请求体为 JSON，`Content-Type: application/json`。
- JSON 接口默认 `Cache-Control: no-store`；站点配置与验证码挑战必须实时读取，不允许浏览器复用旧响应。

## 状态与安装

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查，返回 `{"status":"up"}` |
| GET | `/api/readyz` | 就绪检查，验证数据库连通性与上传目录可写；异常返回 503 |
| GET | `/api/install/status` | `{"installed":bool}` |
| POST | `/api/install/test` | 测试数据库连接 |
| POST | `/api/install/run` | 执行安装 |
| GET | `/api/site` | 站点信息、统计、友情链接、安全策略、活动主题、插件导航与 SEO 默认值；`?theme=<id>` 可预览指定外部主题 |
| GET | `/api/links` | 已启用的友情链接（`{items}`，最多 24 条） |

`POST /api/install/run` 示例：

```json
{
  "driver": "sqlite",
  "path": "data/tide.db",
  "site": { "name": "潮汐 Tide", "tagline": "让每一次讨论都泛起涟漪" },
  "admin": { "username": "admin", "email": "admin@example.com", "password": "至少8位" }
}
```

MySQL/PostgreSQL 使用 `host`、`port`、`database`、`username`、`password`。

`GET /api/site` 的关键字段：

| 字段 | 说明 |
| --- | --- |
| `installed` | 是否已完成安装 |
| `theme` | 品牌、悬浮菜单、信息流配图、暗色动画等共享主题配置 |
| `activeTheme` | 当前主题 `{id,name,description,source,version,author,light,dark,config,css?}`，前台据此应用 CSS 令牌与可选样式 |
| `pluginNav` | 顶部导航：已启用插件的 `slot=header` 入口 `{pluginId,label,path,icon,slot}` |
| `pluginQuick` | 悬浮菜单入口：header + `slot=quick` |
| `pluginMore` | 「更多」聚合页入口：`slot=more` |
| `pluginHome` | 首页信息流顶部入口卡：`slot=home` 的入口，不混入 `pluginNav` / `pluginQuick` |
| `profilePanels` | 「我的」页面嵌板：声明 `panels: ["profile"]` 的插件 `{pluginId,label}` |
| `security` | `enabled` 与 `login/register/topic/post` 场景开关；`enabled=false` 时服务端完全跳过验证 |
| `seo` | 默认标题、描述、关键词、分享图、Twitter 账号与全局 noindex |
| `permalink` | 主题链接模式：`default`、`archives`、`thread`、`topic` |

主题预览：`GET /api/site?theme=<id>` 会用 `data/themes/<id>` 里的主题包替换响应中的 `activeTheme`，并额外返回 `themePreview: "<id>"`；该主题必须是外部主题（内置 `tide` 不接受预览），不存在的 ID 忽略并回落到当前活动主题。预览配置取主题包默认值，不改写 `site.active_theme`，也不读取生产配置；带预览的响应为 `Cache-Control: no-store`，且不写入 `site:info` 缓存（缓存键为 `site:info`，额外校验响应里的 `version` 与当前进程版本一致）。

主题资源：`GET /api/themes/{id}/asset/*` 分发外部主题包 `assets/` 下的文件，扩展名白名单 `.png/.jpg/.jpeg/.webp/.svg/.woff2/.woff/.ttf/.js`，单文件上限 8MB，拒绝目录穿越，成功响应 `Cache-Control: public, max-age=31536000, immutable`。

## 公开接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/categories` | 版块列表（按 `position` 排序） |
| GET | `/api/topics` | 主题列表 |
| GET | `/api/topics/{id}` | 主题详情，含回复与当前用户点赞状态 |
| GET | `/api/users/{id}` | 用户资料与其主题 |
| GET | `/api/plugins/{id}/*` | 已启用插件的公开扩展路由；未启用统一返回 404 |
| GET | `/api/checkin` | 签到状态、模式、积分余额、任务进度与最近记录 |

`GET /api/topics` 查询参数：

| 参数 | 说明 |
| --- | --- |
| `category` | 单个版块 slug；同时传 `category` 与 `categories` 时以 `category` 为准 |
| `categories` | 多版块，逗号分隔的 slug 列表（`categories=a,b`），空项忽略 |
| `author` | 用户名 |
| `authorId` | 用户 ID；同时传 `author` 与 `authorId` 时以 `authorId` 为准 |
| `tag` | 标签 slug，按标签精确匹配 |
| `q` | 搜索标题与正文；空白会被压缩，超过 100 字截断 |
| `sort` | `latest`（默认，按最后回复）、`hot`（回复×3 + 浏览 + 点赞×2）、`new`（按发帖时间） |
| `page` / `size` | 分页 |

搜索细节：

- 规范化后少于 2 个字符（按 rune 计）时直接返回空结果 `{items:[],total:0}`，不扫描索引；上限 100 字符。
- SQLite 下走 FTS5（trigram）索引，命中的主题 ID 缓存 60 秒（缓存不可用时跳过）；其他数据库或 FTS 表不可用时回退 `title` / `raw_body` 的 LIKE 查询。
- 单次搜索耗时超过 300ms 会写入慢查询日志。

主题字段新增 `visibility`（`public` / `login` / `reply`）。当服务端判定当前用户无权查看正文时，主题会返回 `gated: true` 与 `gatedReason`，`bodyHtml` 替换为提示卡片，`rawBody` 为空。

主题置顶字段为 `pinScope`：`none`、`category`、`global`。旧 `pinned` 字段仍保留兼容；列表按 `global > category > ordinary` 排序，全站置顶只跨版块提升一次。

正文支持媒体短代码：`[audio](url)`、`[video](url)`、`[embed](url)`（B 站、YouTube、Vimeo、网易云），以及权限块 `[login]…[/login]`、`[reply]…[/reply]`。

`GET /api/topics/{id}` 返回：

```json
{
  "ok": true,
  "data": {
    "topic": { "...": "..." },
    "posts": [ { "id": 1, "floor": 1, "bodyHtml": "..." } ],
    "liked": false,
    "likedPosts": [2, 3]
  }
}
```

## 认证

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/auth/register` | 注册，body：`username`、`nickname`（选填）、`email`、`password`，启用行为验证时带 `captchaToken` |
| POST | `/api/auth/login` | 登录，body：`identity`（用户名或邮箱）、`password`，启用行为验证时带 `captchaToken` |
| POST | `/api/auth/logout` | 退出登录 |
| GET | `/api/auth/me` | 当前用户，未登录返回 `data: null` |
| PUT | `/api/auth/profile` | 更新资料，body：`nickname`、`bio`、`avatar` |
| POST | `/api/auth/password` | 修改密码，body：`oldPassword`、`newPassword` |

登录示例：

```bash
curl -c cookies.txt -H 'Content-Type: application/json' \
  -d '{"identity":"admin","password":"你的密码"}' \
  https://bbs.hk0.cc/api/auth/login
```

## 内容（需登录）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/topics` | 发帖，body：`categoryId`、`title`、`body`、`tags`、`visibility`，启用行为验证时带 `captchaToken` |
| POST | `/api/topics/{id}/posts` | 回复，body：`body`，可选 `parentId` 回复指定楼层，启用行为验证时带 `captchaToken` |
| POST | `/api/topics/{id}/like` | 主题点赞切换，返回 `liked`、`likeCount` |
| POST | `/api/posts/{id}/like` | 回复点赞切换 |
| POST | `/api/topics/{id}/unlock` | 解锁付费可见主题，扣除作者设定的 `payCoins` 给作者；已解锁或作者本人直接返回 `unlocked:true` |

约束：标题 2-120 字，正文与回复 1-20000 字；锁定主题不可回复。`visibility` 省略时使用站点默认值。

付费可见：发帖时可用 `payCoins`（0 表示免费）开启付费墙，站点开关为 `economy.paywall_enabled`（后台「虚拟货币」页）。未解锁的非作者、非管理员访问 `GET /api/topics/{id}` 时返回 `gated:true` 与 `gatedReason`，正文不下发；解锁收入通过 `TransferCoins` 归作者，并写入 `topic_unlocks` 防重复扣费。

上传：`POST /api/uploads`（multipart `file`，可选 `kind=post|reply`），返回 `url`、`name`、`isImage` 与 `kind`（`image` / `audio` / `video` / `file`）。音频、视频需在后台启用对应扩展名。

## 通知（需登录）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/notifications` | 当前用户通知列表，支持 `unread=true` 只看未读；返回 `items`、`total`、`unread`、`page`、`size` |
| GET | `/api/notifications/unread` | 未读条数，返回 `{unread}` |
| POST | `/api/notifications/read` | 标记已读，body：`ids`（数组）或 `all: true`；返回 `{updated}` |
| DELETE | `/api/notifications` | 清空当前用户的全部通知，返回 `{deleted}` |

通知均按 `user_id` 限定为当前用户私域数据，`DELETE /api/notifications` 不会删除其他用户的记录；该删除是物理删除（`notifications` 表无软删字段），返回的 `deleted` 为受影响行数。

## 账号安全（需登录）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/auth/2fa` | 两步验证状态（是否启用、恢复码剩余数） |
| POST | `/api/auth/2fa/setup` | 生成密钥，返回 `secret`、`otpauthUrl`，此时尚未启用 |
| POST | `/api/auth/2fa/enable` | 提交 `code` 校验通过后启用，一次性返回 10 个恢复码 |
| POST | `/api/auth/2fa/disable` | 关闭两步验证 |
| POST | `/api/auth/2fa/verify` | 登录第二步：`challenge` + `code` 或 `recoveryCode`（限流 10 次/分钟） |
| GET | `/api/auth/sessions` | 登录设备列表，`current` 标记当前会话 |
| DELETE | `/api/auth/sessions/{id}` | 退出指定设备，不能删除当前会话 |
| POST | `/api/auth/sessions/revoke-others` | 退出除当前外的全部设备 |

对外会话 ID 是 `sha256(token)` 前 8 字节的十六进制，不暴露原始 token。改密会提升 `auth_version`，其他设备上的旧会话立即失效。

## 管理接口（需管理员）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/admin/stats` | 用户/主题/回复/版块数与 7 日活跃 |
| GET | `/api/admin/settings` | 站点设置 |
| PUT | `/api/admin/settings` | 更新站点信息、注册策略、`visibility`、上传与 SEO |
| POST | `/api/admin/categories` | 新建版块 |
| PUT | `/api/admin/categories/{id}` | 更新版块 |
| DELETE | `/api/admin/categories/{id}` | 删除版块 |
| GET | `/api/admin/users` | 用户列表（分页、`q` 搜索） |
| PUT | `/api/admin/users/{id}` | 更新 `role`、`status` |
| DELETE | `/api/admin/topics/{id}` | 软删除主题 |
| DELETE | `/api/admin/posts/{id}` | 软删除回复 |
| GET | `/api/admin/links` | 友情链接列表 |
| POST | `/api/admin/links` | 新建友链，body：`name`、`url`、`description`、`position`、`enabled` |
| PUT | `/api/admin/links/{id}` | 更新友链 |
| DELETE | `/api/admin/links/{id}` | 删除友链 |
| GET | `/api/admin/cache` | 读取缓存配置 |
| PUT | `/api/admin/cache` | 保存 `driver`、`addr`、`password`、`db`、`ttl` |
| POST | `/api/admin/cache/test` | 测试 Redis 连通与读写 |
| POST | `/api/admin/cache/flush` | 清空 `tide:` 前缀缓存 |
| GET | `/api/admin/security` | 读取行为验证开关、场景、验证方式与滑块旋转配置 |
| PUT | `/api/admin/security` | 保存行为验证策略，立即清理站点配置缓存 |
| GET | `/api/admin/themes` | 官方主题目录、当前主题与各主题配置 |
| PUT | `/api/admin/themes` | 启用主题或保存 `activeId`、`configs` |
| POST | `/api/admin/themes/reload` | 重新扫描 `data/themes`，返回目录与校验失败列表 `errors` |
| POST | `/api/admin/themes/install` | 上传主题包（multipart `file`，zip），安装到 `data/themes/<id>` 并热加载 |
| DELETE | `/api/admin/themes/{id}` | 卸载第三方主题；内置主题与当前启用主题会被拒绝 |
| GET | `/api/themes/{id}/preview` | 公开接口，返回主题包内的预览图（png/jpeg/webp），无预览图返回 404 |
| GET | `/api/admin/update` | 检查 Gitea 正式版本更新 |
| POST | `/api/checkin` | 手动签到，body 可带 `captchaToken`；自动模式返回已结算状态 |
| GET | `/api/admin/interactions` | 互动统计、签到配置、任务与最近签到 |
| PUT | `/api/admin/interactions/settings` | 保存签到奖励与开关 |
| POST | `/api/admin/interactions/tasks` | 新建互动任务 |
| PUT | `/api/admin/interactions/tasks/{id}` | 更新互动任务 |
| DELETE | `/api/admin/interactions/tasks/{id}` | 删除互动任务 |
| GET | `/api/admin/redirects` | URL 跳转规则列表 |
| POST | `/api/admin/redirects` | 新建跳转，body：`from`、`to`、`code`、`enabled` |
| PUT | `/api/admin/redirects/{id}` | 更新跳转规则 |
| DELETE | `/api/admin/redirects/{id}` | 删除跳转规则 |
| GET | `/api/admin/backups` | 备份列表（名称、时间、大小、是否含上传） |
| POST | `/api/admin/backups` | 立即备份，返回 manifest；保留份数取定时备份设置 |
| GET | `/api/admin/backups/schedule` | 定时备份配置，附 `lastAt`、`nextAt` |
| PUT | `/api/admin/backups/schedule` | 保存 `enabled`、`intervalHours`（1–720）、`keep`（1–50） |
| GET | `/api/admin/backups/{name}/download` | 下载整包 zip（数据库 + `uploads.tar.gz` + manifest） |
| POST | `/api/admin/backups/{name}/restore` | 校验后写入 `data/restore/pending.db`，重启生效 |
| DELETE | `/api/admin/backups/{name}` | 删除指定备份 |
| GET | `/api/admin/mail-logs` | 邮件发送记录（`status=sent\|failed` 筛选，含 `stats`） |

备份与恢复：站内备份仅支持 SQLite，用 `VACUUM INTO` 取一致性快照，不阻塞读写；恢复不热替换，重启时先留档旧库（含 WAL/SHM）再应用。定时备份由后台任务每 5 分钟检查一次，以上一份备份的 `createdAt` 判断是否到期，因此重启或改配置都不会重复备份。异地副本（对象存储、邮箱等）不做进内核，交给插件用备份目录做二次搬运。

用户字段：`nickname` 为对外显示的昵称，留空时回退用户名。

版块字段：`name`、`slug`（小写字母/数字/连字符）、`description`、`color`、`icon`、`position`。`icon` 支持图片地址或不超过 8 个字符的符号。

## 内容审核

核心始终执行本地敏感词审核，配置键为 `moderation.keywords`，后台入口 `/api/admin/moderation`（需 `content` 权限）。第三方审核由官方系统插件 `content-review` 提供，默认关闭：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/plugins/content-review/admin/settings` | 读取插件设置 |
| PUT | `/api/plugins/content-review/admin/settings` | 保存 `enabled`、`endpoint`、`failOpen`、`textEnabled`、`imageEnabled`、`scene` |
| POST | `/api/plugins/content-review/admin/test` | 测试文本，body：`{"text":"..."}` |
| POST | `/api/plugins/content-review/admin/test-image` | 测试图片，multipart `file`，最大 10MB |

插件接口均需 `content` 权限。`endpoint` 必须是 HTTPS 且不能包含凭据；文本与图片审核失败是否放行由 `failOpen` 决定。

## 应用中心

应用中心是官方系统插件 `app-center`，接口前缀 `/api/plugins/app-center`。完整字段、状态机与权限说明见 `docs/APPS.md`。

公开接口：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/plugins/app-center/meta` | 构建类型（`edition`）、模式、Hub 地址、当前用户能力与分类 |
| GET | `/api/plugins/app-center/catalog` | 应用目录，支持 `kind`、`q`、`featured`、`channel`、`page`、`size` |
| GET | `/api/plugins/app-center/apps/{slug}` | 应用详情与已发布版本 |
| GET | `/api/plugins/app-center/apps/{slug}/download` | 下载应用包并累加下载数，可带 `version` 与 `channel`；应用一律免费 |

版本通道与下载：

- 版本带 `channel`：`stable`（默认）或 `beta`；同一应用同一通道内版本号唯一，两个通道可共用版本号。
- 目录与详情响应保留通道字段：目录项 `channel`、`latestVersion`、`latestBetaVersion`；详情 `latestVersion`、`latestBetaVersion`、`latestDownloadUrl`、`latestBetaDownloadUrl`，以及每个版本的 `channel`。`channel=beta` 或 `beta=1` 选择测试通道，非法通道值返回 400。
- 下载查询参数：`channel`（`stable`/`beta`，缺省 stable）与 `version`（本通道内精确匹配）；`beta=1` 是 `channel=beta` 的别名。未显式带通道的旧请求，在 stable 找不到同号版本时回退到 beta 的同号版本；显式带通道时严格匹配。只读（client）构建会把 `version`、`channel`、`beta` 原样转发给 Hub。
- 通道字段本身在 API 中保留，前端界面已不暴露稳定/测试切换入口。
- 已移除价格与付费相关能力：响应中不含 `priceCoins`、`purchased`、抽成字段，也不存在购买路由；下载不再校验购买，一律免费。旧库遗留的价格列与 `appcenter_purchases` 表保留但不再读写，历史付费记录按免费处理。

登录用户接口：`GET /me`、`POST /developers/apply`、`POST /apps`、`PUT /apps/{id}`、`POST /apps/{id}/versions`、`POST /apps/{id}/submit`、`POST /apps/{id}/archive`。


管理接口位于 `/api/plugins/app-center/admin`，需要 `apps.manage` 或 `apps.review`，只随 `tidehub` 构建标签编译；开源 client 构建里这些代码不存在，请求返回 404。原 `/api/admin/apps` 已移除，系统组件清单保留在 `/admin/extensions`，分发设置迁移至 `/admin/settings`；运行时插件使用 `/api/admin/plugins/runtime`。

## 主题与插件

- 主题内置在二进制里（`tide`），第三方主题从 `data/themes/<id>/theme.json` 运行时装载；公共接口只下发当前主题，不暴露其他主题令牌。
- `PUT /api/admin/themes` body：`{ "activeId": "tide", "configs": { "tide": { "radius": "0.75rem" } } }`。未知主题回退 `tide`，非法圆角值会被拒绝。
- 后台「已安装插件」只展示系统组件与应用中心入口，以及运行时热安装的 JS 插件（`manifest.json` + `main.js`）；编译期功能模块内聚为核心能力，不作为插件出现。接口统一为 `/api/plugins/{id}/*`，响应包裹 `{ok,data}` 或 `{ok,error}`；停用插件后路由直接返回 404。详见 `docs/PLUGINS.md`。
- 运行时插件管理（需 `apps.manage`）：`GET /api/admin/plugins/runtime` 列表，`POST /api/admin/plugins/runtime` 单字段 `file` 上传 ZIP 包并热安装，`DELETE /api/admin/plugins/runtime/{id}` 停用。
- 插件只接受管理员上传的本地包，不提供按 URL 安装：服务端不代为访问外部地址，包从哪来、摘要是否可信由管理员在本机核对。
- `GET /api/site` 返回的 `plugins` 字段列出已启用的运行时插件 ID，供前端按需展示扩展入口。
- 插件页面：插件实现 `GET /api/plugins/{id}/page` 返回 `{title, description, blocks}`，前端 `/p/{id}` 按白名单区块渲染；`pluginNav` 里的 `path` 约定为 `/p/{id}`。区块类型与字段见 `docs/PLUGINS.md` 的「插件页面容器」。
- 页面区块新增 `image`：`{src, alt?, href?, caption?}`。宿主在出站前过滤 `/page` 响应：`src` 仅允许 `/uploads/`、`/api/plugins/` 前缀或 https 公网地址；不合法时删除该区块的 `src`（`href` 仅允许站内绝对路径或 https，不合法时删除 `href`）。内网主机（`localhost`、`*.local`、`10.0.0.0/8`、`127.0.0.0/8`、`192.168.0.0/16`、`169.254.0.0/16`、`172.16.0.0/12`）与脚本地址被剔除，只有 `/page` 路由生效。
- 导航槽位 `navigation.slot` 支持 `header`（默认）、`quick`、`more`、`home`、`none`；`home` 只进入 `/api/site` 的 `pluginHome`，不进入顶部导航与悬浮菜单。
- 个人主页面板：插件实现 `GET /api/plugins/{id}/profile` 返回 `{blocks}`，声明 `panels: ["profile"]` 后由前端嵌在「我的」页面；`GET /api/site` 的 `profilePanels` 给出 `[{pluginId,label}]`。
- 示例「社区脉搏」提供 `GET /api/plugins/community-pulse/summary`，并在启停后动态加入 `pluginNav`。

## 静态资源

- `/uploads/*` 映射到运行目录下 `data/uploads`。
- 其余路径由 SPA 处理：命中文件则返回文件，否则回退 `index.html`。
- `/assets/*` 响应 `Cache-Control: public, max-age=31536000, immutable`。

## 错误码

| HTTP | 场景 |
| --- | --- |
| 400 | 参数校验失败 |
| 401 | 未登录 |
| 403 | 无权限或主题锁定 |
| 404 | 资源不存在 |
| 500 | 服务端错误 |
| 503 | 站点尚未安装 |
