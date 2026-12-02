# Tide 应用中心技术设计

Feature Name: app-center
Updated: 2026-12-02

## Description

应用中心是一个编译期官方系统插件 `app-center`，同时支持两种部署角色：

- `hub`：官方站点运行，负责社区主题/插件目录、开发者认证、发布审核、下载计数与下载重定向。
- `client`：开源自建实例运行，只读取官方 Hub 目录和应用详情，面向用户提供浏览与下载，不暴露发布、认证和审核能力。

官方内置插件仍通过 `internal/plugin.Registry` 管理。应用中心负责把这些内置扩展的管理入口从核心后台迁移到插件 API，并将后台“官方应用”改名为“应用中心”。社区应用采用静态包分发，运行时不加载远程 JavaScript 或 Go 代码。

## Goals

- 将内置扩展管理与社区应用市场统一到一个系统插件。
- 让官方站点掌握开发者认证、应用审核和目录发布的唯一写入口。
- 让自建实例零配置读取官方目录，只浏览和下载。
- 保持现有编译期插件安全模型，不引入运行时动态代码执行。
- 提供清晰的数据状态机、权限边界、审计记录和失败回退。

## Non-Goals

- 不实现远程插件热加载、远程 JavaScript 执行或自动替换二进制。
- 不在自建实例自动安装社区主题或插件。
- 不实现支付、评分、评论和应用内购买。
- 不实现应用包内容扫描器；官方审核负责人工信任判断。
- 不实现跨实例自动升级。

## Architecture

```mermaid
flowchart LR
    U["访客与成员"] --> F["React 应用中心"]
    A["实例管理员与审核员"] --> AF["React 后台应用中心"]
    F --> P["app-center 插件 API"]
    AF --> P
    P --> H{"运行模式"}
    H -->|hub| DB["Hub 数据库"]
    H -->|client| C["远程目录缓存"]
    C --> HUB["官方 Hub API"]
    HUB --> DBC["Hub 数据库"]
    DB --> R["plugin.Registry 内置扩展"]
    P --> R
    F --> DL["下载重定向"]
    DL --> ART["HTTPS 静态包"]
```

### 运行模式

```mermaid
sequenceDiagram
    participant C as Client Tide
    participant P as app-center 客户端
    participant H as 官方 Hub
    participant A as 静态包地址
    C->>P: GET /api/plugins/app-center/catalog
    P->>H: GET /api/plugins/app-center/hub/catalog
    H-->>P: 已发布目录 JSON
    P-->>C: 目录与 Hub 下载入口
    C->>P: GET /api/plugins/app-center/apps/{slug}/download
    P-->>C: 302 官方 Hub 下载地址
    C->>H: GET 官方下载地址
    H-->>C: 302 静态包 HTTPS 地址
    C->>A: 下载主题或源码包
```

### 发布审核流程

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> pending: 提交审核
    pending --> published: 批准
    pending --> rejected: 拒绝
    rejected --> pending: 修改后重提
    draft --> archived: 所有者归档
    rejected --> archived: 所有者归档
    published --> archived: 所有者归档
    published --> published: 新版本待审
```

开发者认证流程：

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> approved: 管理员批准
    pending --> rejected: 管理员拒绝
    rejected --> pending: 重新提交
    approved --> revoked: 管理员撤销
    revoked --> pending: 重新提交
```

## Components and Interfaces

### 插件框架扩展

文件：`internal/plugin/types.go`、`internal/plugin/registry.go`

- `Definition.System`：系统插件标识。系统插件始终可用，不允许通过后台停用。
- `Context.User`：当前请求用户，供插件复用 Tide 的会话与权限模型。
- `Context.Registry`：插件访问官方扩展注册表，用于内置扩展列表和启停。
- `Registry.Enabled`：系统插件直接返回可用。
- `Registry.SetEnabled`：系统插件返回 `ErrSystemPlugin`。
- `Registry.Navigation`：系统插件导航始终显示。

### app-center 插件

目录：`internal/plugin/appcenter/`

| 文件 | 职责 |
| --- | --- |
| `models.go` | GORM 模型、表名、状态常量与字段校验辅助 |
| `service.go` | 插件定义、路由分发、配置归一化、数据库懒迁移 |
| `handlers_public.go` | 目录、详情、下载、Meta 与远程读取 |
| `handlers_developer.go` | 开发者认证、我的应用、创建、更新、提交与归档 |
| `handlers_admin.go` | 审核、内置扩展、设置与统计 |
| `remote.go` | Hub 目录 HTTP 客户端、缓存与响应解码 |
| `validation.go` | 输入校验、URL/SHA-256/版本号规则 |
| `service_test.go` | 插件端到端测试 |

### 后台界面

- `webui/src/pages/admin/AppsSection.tsx`：应用中心后台主界面。
- 入口：`webui/src/pages/Admin.tsx` 中 `apps` section，名称改为“应用中心”。
- 子页签：
  - 内置扩展：查看与启停编译期官方插件。
  - 应用库：查看当前模式可用的社区主题与插件。
  - 开发者认证：Hub 模式审核开发者资料。
  - 发布审核：Hub 模式审核应用与版本。
  - 设置：模式、Hub 地址、缓存时间。

### 前台界面

- `webui/src/pages/AppCenter.tsx`：应用目录、应用详情、开发者中心。
- 路由：
  - `/apps`：目录。
  - `/apps/developer`：开发者认证与我的发布。
  - `/apps/:slug`：详情与版本下载。
- 导航：插件 Definition 声明 `Navigation{Label: "应用中心", Path: "/apps"}`。

## Data Models

### Developer

```text
appcenter_developers
id            uint primary key
user_id       uint unique index
display_name  varchar(60)
real_name     varchar(60)
contact       varchar(160)
experience    text
portfolio     varchar(255)
status        varchar(16) index   pending|approved|rejected|revoked
review_note   varchar(500)
reviewed_by   uint
reviewed_at   datetime null
created_at    datetime
updated_at    datetime
```

### App

```text
appcenter_apps
id               uint primary key
owner_id         uint index
slug             varchar(64) unique
kind             varchar(16) index   plugin|theme
name             varchar(80)
summary          varchar(200)
description      text
homepage         varchar(255)
repo_url         varchar(255)
license          varchar(40)
status           varchar(16) index   draft|pending|published|rejected|archived
featured         bool
downloads        bigint
review_note      varchar(500)
reviewed_by      uint
reviewed_at      datetime null
published_at     datetime null
created_at       datetime
updated_at       datetime
```

### AppVersion

```text
appcenter_app_versions
id                uint primary key
app_id            uint index unique(app_id, version)
version           varchar(32)
min_tide_version  varchar(32)
max_tide_version  varchar(32)
download_url      varchar(500)
sha256            varchar(64)
changelog         text
status            varchar(16) index   pending|published|rejected
review_note       varchar(500)
reviewed_by       uint
reviewed_at       datetime null
published_at      datetime null
created_at        datetime
updated_at        datetime
```

### 状态约束

- 公开目录只包含 `App.status = published` 且至少有一个 `AppVersion.status = published`。
- 开发者只有 `approved` 状态可创建、更新、提交应用。
- 应用所有者只可读写自己的应用。
- 审核员只可通过 API 改变审核相关字段。
- 下载只允许重定向到 HTTPS 地址。

## API Design

所有接口位于 `/api/plugins/app-center` 下，响应沿用 `{ok:true,data}` 与 `{ok:false,error}` 包装。

### 公共接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/meta` | 当前模式、Hub 地址与当前用户能力 |
| GET | `/catalog?kind=&q=&page=&size=` | 目录列表；Client 模式代理官方 Hub |
| GET | `/apps/{slug}` | 应用详情；Client 模式代理官方 Hub |
| GET | `/apps/{slug}/download?version=` | 下载计数并重定向到包地址 |
| GET | `/hub/catalog` | Hub 官方目录，仅 Hub 模式 |
| GET | `/hub/apps/{slug}` | Hub 应用详情，仅 Hub 模式 |

### 登录成员接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/me` | 当前开发者认证与我的应用 |
| POST | `/developers/apply` | 提交或重新提交开发者认证 |
| GET | `/me/apps` | 我的应用列表 |
| POST | `/apps` | 创建应用与首个版本 |
| PUT | `/apps/{id}` | 更新草稿或被拒绝应用 |
| POST | `/apps/{id}/versions` | 为已有应用提交新版本 |
| POST | `/apps/{id}/submit` | 提交草稿或被拒绝应用审核 |
| POST | `/apps/{id}/archive` | 归档自己的应用 |

### 管理接口

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/admin/overview` | manage 或 review | 待审数量与模式摘要 |
| GET | `/admin/extensions` | manage | 内置扩展列表 |
| PUT | `/admin/extensions/{id}` | manage | 启停内置扩展 |
| GET | `/admin/settings` | manage | 应用中心配置 |
| PUT | `/admin/settings` | manage | 保存配置 |
| GET | `/admin/developers?status=` | review | 开发者列表 |
| PUT | `/admin/developers/{id}` | review | 批准、拒绝、撤销 |
| GET | `/admin/apps?status=` | review | 应用与版本列表 |
| PUT | `/admin/apps/{id}/review` | review | 审核应用 |
| PUT | `/admin/apps/{id}/versions/{versionId}/review` | review | 审核版本 |

## Frontend Behavior

### 目录页

- 顶部显示应用中心介绍、Hub/Client 模式、搜索框与类型筛选。
- 卡片展示名称、类型、摘要、作者、版本和下载量。
- 空目录展示“官方目录暂未发布社区应用”，Client 模式额外提示 Hub 地址。
- 登录且 Hub 模式显示“开发者中心”入口。

### 详情页

- 展示说明、作者、许可证、项目地址、兼容 Tide 版本、SHA-256 与版本历史。
- 下载按钮直接访问下载接口。
- 使用 Markdown 安全渲染应用说明。

### 开发者中心

- 未登录时引导登录。
- 未申请时展示认证表单。
- `pending` 展示审核中；`rejected`、`revoked` 展示审核说明与重提入口。
- `approved` 展示发布表单与我的应用列表。
- 发布表单包含应用元数据和首个版本。
- 我的应用展示状态、版本、审核说明与归档操作。

### 后台应用中心

- 使用 Tabs 组织内置扩展、应用库、开发者认证、发布审核与设置。
- 无 `apps.review` 权限时隐藏审核页签。
- 无 `apps.manage` 权限时隐藏扩展和设置页签。
- 系统插件展示“系统”标识并禁用启停按钮。
- 审核操作弹出说明输入框，确认后提交并刷新列表。

## Correctness Properties

1. 系统插件 `app-center` 在任何启用配置下均可访问。
2. Client 模式的写操作返回 403 或 404，且不修改数据库。
3. 公开目录不包含草稿、待审、拒绝、归档应用。
4. 下载版本必须属于公开应用且自身已发布。
5. 非所有者无法修改社区应用。
6. 未认证开发者无法创建应用。
7. 审核状态变更总是记录审核人、时间和说明。
8. 远程目录缓存过期后才重新请求 Hub。
9. 内置扩展启停调用注册表，不直接修改插件代码。
10. 所有成功与失败响应使用统一 JSON 包装。

## Error Handling

| 场景 | 状态码 | 错误信息 |
| --- | --- | --- |
| 未登录访问成员接口 | 401 | 请先登录 |
| 无管理权限 | 403 | 缺少所需权限 |
| Client 模式调用发布接口 | 403 | 当前实例为只读应用目录 |
| 开发者未认证 | 403 | 请先完成开发者认证 |
| 应用不存在 | 404 | 应用不存在 |
| 应用不可下载 | 404 | 下载版本不可用 |
| 字段格式错误 | 400 | 具体字段提示 |
| 标识重复 | 409 | 应用标识已被使用 |
| 远程 Hub 不可用 | 503 | 官方应用目录暂不可用 |
| 数据库不可用 | 503 | 应用中心暂不可用 |

## Security

- 应用中心不下载或执行远程代码，下载包只作为静态文件交付。
- 下载地址、项目地址和主页只接受 HTTPS。
- 应用版本强制 SHA-256，详情页展示供校验。
- 审核是发布前置条件，未审核条目永不进入公开目录。
- Client 模式禁用发布、认证与审核接口。
- 插件写接口复用 Tide 会话和用户组权限。
- 审计日志记录审核、开发者状态与内置扩展启停。
- 文案使用 React 文本节点与现有 Markdown 安全渲染。
- Hub 地址只允许 HTTPS，远程请求设置超时和响应大小上限。
- 后续可增加 Ed25519 目录签名；当前以官方 HTTPS 域名、人工审核和 SHA-256 作为信任链。

## Test Strategy

- 插件注册表单测：系统插件始终启用、不可停用、导航可见。
- 配置单测：模式、Hub URL、缓存时间归一化。
- Hub 流程测试：开发者申请、批准、创建应用、审核发布、目录可见、下载重定向。
- Client 流程测试：远程目录读取、写接口拒绝、远程失败回退缓存。
- 权限测试：管理员、审核员、普通成员与非所有者边界。
- 前端构建：`npx tsc -b && npm run build`。
- Go 验证：`gofmt`、`go test -count=1 ./...`、`go vet ./...`、`go build`。
- 生产烟测：`/api/site` 中插件导航包含应用中心，目录、详情与下载接口可访问。

## Rollout

1. 部署新二进制后，插件自动建表。
2. 官方站点通过后台应用中心设置 `mode=hub`，并按需发布社区应用。
3. 自建实例默认 `mode=client`，读取官方 Hub。
4. 内置扩展状态沿用既有 `plugin.{id}.enabled` 设置。
5. 应用中心作为系统插件不支持停用，避免管理入口失联。
6. 原核心 `/api/admin/apps` 接口迁移到应用中心插件路由，旧入口从前端移除。

## References

- [Requirements](./requirements.md)
- [PLUGINS.md](../../../docs/PLUGINS.md)
- [THEMES.md](../../../docs/THEMES.md)
- [API.md](../../../docs/API.md)
