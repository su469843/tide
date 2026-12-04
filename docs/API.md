# API 说明

所有接口位于 `/api` 下，返回 JSON。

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
| GET | `/api/install/status` | `{"installed":bool}` |
| POST | `/api/install/test` | 测试数据库连接 |
| POST | `/api/install/run` | 执行安装 |
| GET | `/api/site` | 站点信息、统计、友情链接、安全策略、活动主题、插件导航与 SEO 默认值 |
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
| `activeTheme` | 当前主题 `{id,name,description,light,dark,config}`，前台据此应用 CSS 令牌 |
| `pluginNav` | 已启用插件声明的公开导航 `{pluginId,label,path,icon}` |
| `security` | `enabled` 与 `login/register/topic/post` 场景开关；`enabled=false` 时服务端完全跳过验证 |
| `seo` | 默认标题、描述、关键词、分享图、Twitter 账号与全局 noindex |
| `permalink` | 主题链接模式：`default`、`archives`、`thread`、`topic` |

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
| `category` | 版块 slug |
| `author` | 用户名 |
| `q` | 标题或正文模糊匹配 |
| `sort` | `latest`（默认）、`hot`、`new` |
| `page` / `size` | 分页 |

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

约束：标题 2-120 字，正文与回复 1-20000 字；锁定主题不可回复。`visibility` 省略时使用站点默认值。

上传：`POST /api/uploads`（multipart `file`，可选 `kind=post|reply`），返回 `url`、`name`、`isImage` 与 `kind`（`image` / `audio` / `video` / `file`）。音频、视频需在后台启用对应扩展名。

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
| GET | `/api/plugins/app-center/meta` | 模式、Hub 地址、当前用户能力与分类 |
| GET | `/api/plugins/app-center/catalog` | 应用目录，支持 `kind`、`q`、`page`、`size` |
| GET | `/api/plugins/app-center/apps/{slug}` | 应用详情与已发布版本 |
| GET | `/api/plugins/app-center/apps/{slug}/download` | 跳转到 HTTPS 包地址并累加下载数，可带 `version` |

登录用户接口：`GET /me`、`POST /developers/apply`、`POST /apps`、`PUT /apps/{id}`、`POST /apps/{id}/versions`、`POST /apps/{id}/submit`、`POST /apps/{id}/archive`。

管理接口位于 `/api/plugins/app-center/admin`，需要 `apps.manage` 或 `apps.review`。原 `/api/admin/apps` 已移除，内置扩展启停迁移至 `/admin/extensions`，分发设置迁移至 `/admin/settings`。

## 主题与插件

- 主题是编译进二进制的 Go 注册表，内置 `tide`、`warm`；公共主题只下发当前主题，不暴露其他主题令牌。
- `PUT /api/admin/themes` body：`{ "activeId": "warm", "configs": { "warm": { "radius": "0.75rem" } } }`。未知主题回退 `tide`，非法圆角值会被拒绝。
- 插件只支持编译期注册的官方 Go 扩展，不接受远程 JavaScript 或运行时安装。
- 插件接口统一为 `/api/plugins/{id}/*`，响应仍包裹 `{ok,data}` 或 `{ok,error}`；停用插件后路由直接返回 404。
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
