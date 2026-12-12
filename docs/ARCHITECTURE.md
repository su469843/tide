# 架构说明

## 总览

潮汐 Tide 是一个编译期整合的单体应用：Go 进程同时提供 JSON API 与前端静态资源，运行期不依赖 Node.js，也不依赖任何外部中间件（SQLite 模式下）。

```
浏览器
  │  HTTPS
  ▼
反向代理 (nginx)
  │  127.0.0.1:3910
  ▼
┌──────────────────────────────┐
│ Go 进程                       │
│  chi Router                  │
│   ├── /api/*   JSON 接口      │
│   ├── /uploads/* 本地文件     │
│   └── 其他      SPA 静态资源   │
│  GORM ─── SQLite/MySQL/PG    │
└──────────────────────────────┘
```

## 后端模块

| 包 | 职责 |
| --- | --- |
| `internal/config` | 读取/写入 `data/config.json`，生成会话密钥、默认端口 |
| `internal/store` | 数据库连接、`AutoMigrate` 建表加列、版本化迁移（`schema_migrations`）、种子数据与模型定义 |
| `internal/render` | goldmark 解析 Markdown，bluemonday 白名单过滤后输出 HTML |
| `internal/api` | 路由、中间件、认证、论坛接口、管理接口、安装向导 |
| `webui` | `//go:embed all:dist`，把前端构建产物编进二进制 |

`api.Server` 持有 `*gorm.DB` 与 `*config.Config`，通过 `sync.RWMutex` 保护数据库句柄，使安装向导可以在运行期创建并热替换连接。

## 请求处理链

1. `chi` 中间件：`RealIP`、`Recoverer`。
2. `/api` 子路由下挂载 `loadUser`：读取 `tide_sess` Cookie，查 `Session` 表，把用户放进 context。
3. 需要登录的接口再套 `requireUser`；管理接口再套 `requireAdmin`。
4. 业务处理函数返回统一 JSON 信封：

```json
{ "ok": true, "data": { } }
{ "ok": false, "error": "错误信息" }
```

5. 未命中 API 的请求交给 `serveSPA`：先按路径找 `dist` 中的文件，找不到就回退 `index.html`，由前端路由接管。`/assets/*` 带一年强缓存。

## 数据模型

| 表 | 关键字段 | 说明 |
| --- | --- | --- |
| `users` | `username`、`email` 唯一；`password_hash`；`role`；`topic_count`、`post_count` | 用户与计数缓存 |
| `sessions` | `token` 主键、`user_id`、`expires_at` | 服务端会话，Cookie 只存 token |
| `categories` | `slug` 唯一、`position`、`topic_count` | 版块 |
| `topics` | `category_id`、`user_id`、`raw_body`、`body_html`、`pinned`、`locked`、`deleted`、计数字段 | 主题；正文同时存原文与渲染结果 |
| `posts` | `topic_id`、`user_id`、`floor`、`raw_body`、`body_html` | 回复，楼层从 1 开始 |
| `reactions` | 联合唯一 `(user_id, target_type, target_id, kind)` | 点赞去重 |
| `settings` | `key` 主键、`value` | 站点名称、标语、注册开关等 |

`deleted` 采用软删除标记，列表查询过滤掉已删除内容；`body_html` 在写入时生成，读取时不再渲染，避免重复开销。

## 认证

- 注册/登录使用 bcrypt（默认代价）哈希密码。
- 登录成功生成 64 位随机 token，写入 `sessions`，并通过 `Set-Cookie: tide_sess`（HttpOnly、SameSite=Lax、可配 Secure）返回。
- `loadUser` 校验 token 是否过期；登出删除会话记录。
- 角色仅 `admin` 与 `member`，管理接口以中间件统一拦截。

## 安装状态机

`config.Installed` 是站点状态的唯一来源：

```
无 config.json
  └─ 默认 Config（Installed=false）
       ├─ GET /api/site → { installed:false } → 前端跳 /install
       └─ POST /api/install/run
             ├─ 测试连接 → AutoMigrate → 迁移 → 建立管理员 → 写入设置
             ├─ cfg.Installed = true → cfg.Save()
             └─ 运行期替换 DB 句柄
已安装
  └─ 启动时直接 Open + Migrate + Seed
```

`Migrate` 分两步：`AutoMigrate` 负责首次建表与加列；`runMigrations` 按版本号列表执行尚未登记的一次性数据改动，并把版本写入 `schema_migrations`。每条迁移在独立事务里「先执行、再登记」，失败不会留下半应用状态；重复启动以该表为准，不会重复执行；同一数据库只应由一个实例执行迁移。

环境变量 `TIDE_AUTO_INSTALL=1` 可在启动阶段跳过向导，适用于容器化部署。

## 前端结构

```
src/
├── main.tsx            # 挂载、路由
├── App.tsx             # 路由表与守卫
├── context/            # 站点、用户、主题状态
├── lib/                # api 封装、类型、格式化工具
├── components/         # 布局、卡片、Markdown、分页等
└── pages/              # 页面级组件
```

- 状态管理使用 React Context，避免为小型社区引入额外状态库。
- `lib/api.ts` 统一封装 `fetch`：默认携带 Cookie、解析 JSON 信封、有 JSON body 时默认 `POST`。
- 路由守卫：未安装跳 `/install`，需要登录的页面在组件内判断并给出登录入口。

## 扩展设计原则

- 功能进入核心：搜索、通知、审核等具备通用语义的能力放在 Go 侧，前端只做呈现。
- 主题只管视觉：颜色、间距、字体由设计令牌控制，不承载业务逻辑。
- 插件通过稳定的钩子与注册表接入（见 `docs/PLUGINS.md`），避免直接改核心路由。

## 已知取舍

- 计数字段（`topic_count` 等）冗余存储，读取快，写入时同步维护；后续可加一致性校任务。
- 视图计数为简单自增，未做去重与防刷。
- 上传目录使用本地磁盘，未接入对象存储。
- 全文检索依赖数据库 `LIKE`，数据量增大后需要引入 FTS 或外部索引。
