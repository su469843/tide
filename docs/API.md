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

## 状态与安装

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查，返回 `{"status":"up"}` |
| GET | `/api/install/status` | `{"installed":bool}` |
| POST | `/api/install/test` | 测试数据库连接 |
| POST | `/api/install/run` | 执行安装 |
| GET | `/api/site` | 站点信息、统计、友情链接与默认可见性 |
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

## 公开接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/categories` | 版块列表（按 `position` 排序） |
| GET | `/api/topics` | 主题列表 |
| GET | `/api/topics/{id}` | 主题详情，含回复与当前用户点赞状态 |
| GET | `/api/users/{username}` | 用户资料与其主题 |

`GET /api/topics` 查询参数：

| 参数 | 说明 |
| --- | --- |
| `category` | 版块 slug |
| `author` | 用户名 |
| `q` | 标题或正文模糊匹配 |
| `sort` | `latest`（默认）、`hot`、`new` |
| `page` / `size` | 分页 |

主题字段新增 `visibility`（`public` / `login` / `reply`）。当服务端判定当前用户无权查看正文时，主题会返回 `gated: true` 与 `gatedReason`，`bodyHtml` 替换为提示卡片，`rawBody` 为空。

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
| POST | `/api/auth/register` | 注册，body：`username`、`nickname`（选填）、`email`、`password` |
| POST | `/api/auth/login` | 登录，body：`identity`（用户名或邮箱）、`password` |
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
| POST | `/api/topics` | 发帖，body：`categoryId`、`title`、`body`、`tags`、`visibility` |
| POST | `/api/topics/{id}/posts` | 回复，body：`body` |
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

用户字段：`nickname` 为对外显示的昵称，留空时回退用户名。

版块字段：`name`、`slug`（小写字母/数字/连字符）、`description`、`color`、`icon`、`position`。`icon` 支持图片地址或不超过 8 个字符的符号。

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
