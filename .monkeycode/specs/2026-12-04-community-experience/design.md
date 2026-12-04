# 社区体验完善技术设计

Feature Name: community-experience  
Updated: 2026-12-04

## 1. Description

本设计在 Tide 现有 Go 单二进制、GORM、React SPA、编译期插件注册表和 Hub/Client 应用分发模式上扩展。保留现有安装接口与认证中间件，新增聊天域服务、SSE 事件中心、私有图片访问层、应用安装流水线和 WASM 插件运行时。

核心取舍如下：

- 聊天以数据库为事实源。SSE 仅负责实时提醒，REST 负责读取、发送、补拉与已读状态。
- 聊天文本和结构化消息块分别处理，聊天正文不经过通用 Markdown HTML 渲染。
- 私信图片使用独立私有存储与鉴权下载，不直接映射到公开 `/uploads`。
- 一键安装只有在下载、SHA-256 校验、安全解包、原子落盘、清单登记和加载检查全部完成后才报告成功。
- 主题包只包含声明式 JSON 和受限静态资源。插件要获得一键运行能力，必须先实现沙盒化 WASM 扩展点、权限声明和白名单宿主 API；这不是可选优化，而是开放插件安装入口的必要改造。
- 暖阳从内置注册表移除，所有旧 `warm` 设置自动解析并归一化为 `tide`。

## 2. Goals and Scope

### Goals

- 提升安装向导的步骤表达、校验反馈、键盘可用性和移动端适配。
- 让官方安装文档与当前 UI 保持一致，并提供可核验的真实截图。
- 提供登录用户一对一私信和全站群聊，覆盖现有表情、图片与站内帖子卡片。
- 通过 SSE 实时提醒和 REST 游标补拉实现可恢复的聊天体验。
- 将应用中心升级为 WordPress 式网格、筛选、版本详情和真实安装闭环。
- 移除暖阳内置主题，并保证既有实例无需手工修改设置。
- 每批独立完成测试、推送、部署与生产验证。

### Scope Boundaries

- 聊天不提供陌生人公开留言板，不提供管理员私信审计视图。
- 首版私信固定为两人会话，群聊只有全站一个频道。
- 不引入远程 JavaScript、Go 动态库加载或任意服务器端代码执行。
- WASM 不开放任意文件系统、网络或操作系统调用；站点确有新能力需求时，通过新增白名单宿主 API 审核实现。
- 单进程内 SSE 事件中心只承担实时加速，不承担离线存储；重启和多实例场景由 REST 补拉保证完整性。

## 3. Architecture

```mermaid
flowchart LR
    U["登录用户"] --> UI["React 聊天界面"]
    A["实例管理员"] --> AC["React 应用中心"]
    N["首次部署者"] --> IN["React 安装向导"]
    IN --> API["现有安装 REST API"]
    UI --> REST["聊天 REST API"]
    UI --> STREAM["聊天 SSE 事件流"]
    REST --> SVC["聊天域服务"]
    SVC --> DB[("GORM 数据库")]
    SVC --> EVT["进程内事件中心"]
    EVT --> STREAM
    REST --> MEDIA["私有图片鉴权服务"]
    MEDIA --> STORE["私有上传目录"]
    AC --> APP["app-center 插件 API"]
    APP --> HUB["官方 Hub 已审核目录"]
    APP --> INS["原子安装流水线"]
    INS --> THEME["声明式主题注册表"]
    INS --> WASM["WASM 插件运行时"]
    WASM --> HOST["白名单宿主 API"]
    HOST --> CORE["Tide 核心服务"]
    THEME --> DB
    WASM --> DB
```

### 3.1 代码边界

| 模块 | 建议位置 | 职责 |
| --- | --- | --- |
| 安装 UI | `webui/src/pages/Install.tsx` | 两步状态、字段校验、安装确认、完成页 |
| 安装 API | `internal/api/install.go` | 复用现有连接测试与安装，统一脱敏错误 |
| 教程 | `docs/INSTALL.md`、`docs/assets/install/` | 官方步骤、真实截图、代理与升级说明 |
| 聊天领域 | `internal/chat/` | 会话、消息块、游标、已读、幂等、事件发布 |
| 聊天 API | `internal/api/chat*.go` | 鉴权、REST、SSE、上传与错误映射 |
| 聊天模型 | `internal/store/models.go` | GORM 模型、唯一约束与索引 |
| 聊天 UI | `webui/src/pages/Messages.tsx`、`webui/src/pages/GlobalChat.tsx`、`webui/src/components/chat/` | 会话列表、时间线、编辑器、未读和连接状态 |
| 事件中心 | `internal/realtime/` | 按用户分发、心跳、慢消费者保护 |
| 应用安装 | `internal/plugin/appcenter/install*.go` | Hub 版本解析、下载、校验、安装和回滚 |
| 主题运行 | `internal/theme/`、`data/themes/` | 声明式 JSON 解析与静态资源访问 |
| WASM 运行 | `internal/plugin/wasm/` | 模块生命周期、扩展点、预算与宿主能力代理 |
| 更新记录 | `docs/RELEASE_NOTES.md` | 版本、迁移、每批验证和部署结果 |

`internal/chat` 不依赖 HTTP 或 React；`internal/api` 负责 HTTP 语义。WASM 宿主能力通过窄接口注入，插件不能获得 `*gorm.DB`、`http.Client` 或文件系统句柄。

### 3.2 聊天消息流

```mermaid
sequenceDiagram
    participant C as "发送端 React"
    participant A as "聊天 REST API"
    participant D as "数据库"
    participant E as "事件中心"
    participant R as "接收端 React"
    C->>A: "发送消息和客户端幂等 ID"
    A->>A: "认证限流和消息块校验"
    A->>D: "事务写入消息"
    D-->>A: "提交成功"
    A-->>C: "返回服务端消息"
    A->>E: "发布消息创建提示"
    E-->>R: "SSE 消息 ID 提示"
    R->>A: "REST 按 after 游标补拉"
    A-->>R: "缺失消息和新游标"
```

### 3.3 一键安装状态机

```mermaid
stateDiagram-v2
    [*] --> resolving: "管理员确认"
    resolving --> downloading: "版本与兼容性通过"
    downloading --> verifying: "HTTPS 下载完成"
    verifying --> unpacking: "SHA-256 匹配"
    unpacking --> switching: "路径与清单校验通过"
    switching --> installed: "原子切换和加载检查通过"
    resolving --> failed: "版本或权限失败"
    downloading --> failed: "下载失败"
    verifying --> failed: "摘要失败"
    unpacking --> failed: "包内容失败"
    switching --> rolling_back: "切换或加载失败"
    rolling_back --> failed: "旧版本恢复"
    rolling_back --> installed: "更新前版本恢复可用"
```

安装任务只执行一次真实提交流程。`installed` 必须同时满足正式目录存在、安装记录存在、主题或 WASM 加载检查通过；仅产生下载文件的任务保持 `failed` 或 `downloaded` 内部状态，不能进入用户可见的 `installed`。

## 4. Components and Interfaces

### 4.1 安装向导与接口

保留 `/install/status`、`/install/test`、`/install/run` 的兼容响应字段，允许新增 `step`、`field`、`code` 以支持精确定位。

前端状态机：

```text
database -> siteAdminReview -> running -> complete
     ^             |              |
     +-------------+--------------+--- validation/test failure
```

- 数据库步骤：SQLite 默认路径；MySQL/PostgreSQL 展示主机、端口、库名、用户名和密码。
- 站点与管理员步骤：站点名称、标语、管理员用户名、邮箱、密码和确认密码，并在同一页底部确认安装。
- 确认区域：显示安装操作与非敏感说明，密码只保留在内存提交体中。
- 任一数据库字段变化时清除 `tested` 和旧测试错误。
- 安装请求期间禁用全部提交按钮；失败保留字段和当前步骤，成功刷新 `site` 后进入完成页。
- 使用语义 `ol` 展示步骤，表单错误以 `aria-describedby` 关联，焦点移至首个错误字段。

环境预检只在服务端未安装状态开放，检测数据目录写权限和可用数据库驱动，不泄露绝对路径或 DSN。安装接口在配置写入失败时返回 `config_write_failed`，安装器展示“检查数据目录写权限后重试”。

### 4.2 官方教程和真实截图

新增 `docs/INSTALL.md`，截图存入 `docs/assets/install/`，例如：

| 文件 | 内容 | 建议视口 |
| --- | --- | --- |
| `01-database-desktop.png` | 数据库选择与默认配置 | 1440×1000 |
| `02-site-admin-desktop.png` | 站点和管理员表单 | 1440×1000 |
| `03-site-mobile.png` | 移动端站点与管理员确认 | 390×844 |
| `04-complete-desktop.png` | 完成页 | 1440×1000 |
| `05-proxy-verification.png` | 实际健康检查或登录结果 | 1440×1000 |

截图必须来自待发布版本的本地或隔离演示实例；文档记录提交版本、路由、浏览器和视口。截图只使用示例数据，密码、Cookie 和真实邮箱不得出现。文档构建或发布检查遍历 Markdown 图片链接，确认文件存在且非空。

### 4.3 聊天 REST API

统一挂载 `/api/chat`，使用现有 `requireUser`。游标使用十进制服务端消息 ID，首版可接受透明 ID，响应保持字符串以避免 JavaScript 精度问题。

| 方法 | 路径 | 权限与说明 |
| --- | --- | --- |
| GET | `/api/chat/conversations` | 当前用户私信列表，含未读和对方摘要 |
| POST | `/api/chat/conversations` | 以 `recipientId` 获取或创建唯一双人私信 |
| GET | `/api/chat/conversations/{id}/messages?before=&limit=` | 会话成员历史分页 |
| POST | `/api/chat/conversations/{id}/messages` | 会话成员发送消息 |
| POST | `/api/chat/conversations/{id}/read` | 推进本人私信高水位 |
| GET | `/api/chat/conversations/{id}/attachments/{attachmentId}` | 会话成员读取私有图片 |
| POST | `/api/chat/conversations/{id}/attachments` | 会话成员上传私有图片 |
| GET | `/api/chat/global/messages?before=&limit=` | 登录成员读取全站群聊 |
| POST | `/api/chat/global/messages` | 登录成员发送全站消息 |
| POST | `/api/chat/global/read` | 推进本人全站高水位 |
| GET | `/api/chat/sync?after=&limit=` | 当前用户跨私信与全站补拉 |
| GET | `/api/chat/events` | 当前用户 SSE 事件流 |

发送请求：

```json
{
  "clientMessageId": "0a57f74d-47f4-4868-b90d-7eb3dcba481d",
  "blocks": [
    {"type": "text", "text": "这个帖子值得一看"},
    {"type": "topic", "topicId": 42},
    {"type": "emoji", "code": ":@(default/smile)"},
    {"type": "image", "attachmentId": "chat_01JXYZ"}
  ]
}
```

响应统一使用现有 `{ok:true,data}` 包装。消息响应包含 `id`、`conversationId` 或 `channel`、`sender`、`blocks`、`createdAt`、`clientMessageId`；服务端重建展示数据，不信任客户端传入的图片 URL、帖子标题或作者。

#### 分页与补拉约定

- 历史页：`before` 表示读取 ID 小于游标的数据，数据库按 ID 倒序取 `limit+1`，响应再按时间线正序返回。
- 补拉：`after` 表示读取 ID 大于游标的数据，按 ID 正序取 `limit+1`，默认 50，最大 100。
- 历史响应：`items`、`nextBefore`、`hasMore`。
- 补拉响应：`items`、`nextAfter`、`hasMore`、按频道分组的 `unread`。
- 客户端按消息 ID 建索引，REST 和 SSE 引发的读取都走同一归并函数。
- `after` 大于当前最大 ID 时返回空列表和当前服务端游标，客户端不得把游标倒退。
- 多标签页通过 `BroadcastChannel` 或 storage 事件共享最后确认游标；页面重新可见时强制补拉。

#### SSE 约定

```text
id: 1842
event: message.created
data: {"conversationId":73,"channel":"private","messageId":1842}

: heartbeat
```

- 响应头：`Content-Type: text/event-stream`、`Cache-Control: no-cache`、`Connection: keep-alive`、`X-Accel-Buffering: no`。
- 每 25 秒发送注释心跳；写失败或请求取消即注销订阅。
- `Last-Event-ID` 仅作为提示，服务端仍以 REST 为恢复依据；事件流不传输消息正文。
- 事件中心为每个用户维护有界订阅集合，每个订阅使用有界 channel；队列满时关闭该订阅，客户端重连并补拉。
- 同一用户最多 5 条 SSE 连接，超过时关闭最旧连接。
- 部署文档要求代理对该路由关闭缓冲，并将读取超时设为大于心跳间隔。

### 4.4 消息块与渲染

| 类型 | 服务端字段 | 校验与展示 |
| --- | --- | --- |
| `text` | `text` | UTF-8 文本，单条最多 4000 字符；React 文本节点 |
| `emoji` | `code` | 复用现有 `emojiTokenRe` 与启用表情表；失效显示代码文本 |
| `image` | `attachmentId` | 附件属于当前用户可访问会话；输出受控图片 URL |
| `topic` | `topicId` | 当前读取者可访问；联查标题、作者、版块和站内链接 |

消息块总数最多 20，文本总量最多 4000 字符，图片最多 4 个，帖子卡片最多 1 个。拒绝未知字段、HTML、任意 URL、`javascript:` 或 data 图片地址。聊天不使用 `dangerouslySetInnerHTML`。

帖子卡片读取时联查帖子当前状态，避免消息中的历史快照泄露删除后或转为受限的内容。表情历史消息按当前启用状态渲染，停用后回退为原代码。

### 4.5 私有图片

私信图片保存至 `data/private/chat/{conversationId}/{randomId}`，数据库保存相对存储键、MIME、大小、会话与上传者。现有 `data/uploads` 静态映射保持不变，私有根目录不得被静态文件路由覆盖。

读取顺序：

1. 验证登录会话。
2. 按附件 ID 查询记录并验证附件属于路径中的会话。
3. 验证当前用户是该会话成员；管理员身份不提供豁免。
4. 通过预先计算的私有根目录安全打开存储键，禁止客户端传路径。
5. 设置检测过的图片 MIME、`X-Content-Type-Options: nosniff`、`Cache-Control: private, no-store`，使用 `http.ServeContent` 返回。

上传复用扩展名、内容嗅探、大小和图片审核规则；先创建附件记录和私有文件，再允许消息引用。未被消息引用的临时附件由后续清理任务处理，清理只针对已过期且未绑定消息的记录。

### 4.6 应用中心 API

延续 `/api/plugins/app-center`：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/catalog?kind=&q=&status=&sort=&page=&size=` | 目录、筛选和本地安装状态 |
| GET | `/apps/{slug}` | 元数据、截图、版本、权限、SHA-256、兼容范围 |
| GET | `/admin/runtime-capabilities` | 声明主题与 WASM 插件可安装能力 |
| POST | `/admin/apps/{slug}/install` | 安装指定 `version` 的真实包并登记 |
| POST | `/admin/apps/{slug}/enable` | 启用已安装主题或 WASM 插件 |
| POST | `/admin/apps/{slug}/disable` | 停用 WASM 插件或切换非活动主题 |
| GET | `/admin/apps/{slug}/installations` | 安装与回滚审计记录 |

安装请求：

```json
{"version":"1.2.0"}
```

成功响应：

```json
{
  "operationId": "inst_01JXYZ",
  "slug": "example-theme",
  "kind": "theme",
  "version": "1.2.0",
  "installed": true,
  "enabled": true,
  "installedAt": "2026-12-04T10:00:00Z"
}
```

目录 UI 使用卡片网格、顶部关键词、类型与安装状态筛选，详情支持版本切换和更新日志。筛选状态进入 URL 查询参数。运行时能力接口明确返回 `themeInstall=true` 和 `wasmRuntime` 的就绪状态；只有沙盒与宿主 API 测试完成后才将 WASM 插件安装按钮置为可用。

### 4.7 应用包格式

统一使用 ZIP，根目录有且仅有一个清单。

主题：

```text
theme.json
assets/...
```

```json
{
  "schemaVersion": 1,
  "id": "example-theme",
  "name": "示例主题",
  "version": "1.0.0",
  "tokens": {"light": {"background": "#ffffff"}, "dark": {"background": "#000000"}},
  "layout": {"density": "comfortable", "feedImages": "right"},
  "assets": ["assets/cover.webp"]
}
```

`tokens` 仅允许主题注册表已知的语义键；值按颜色或 CSS 长度白名单验证。`layout` 仅允许核心已声明枚举。静态资源仅允许 WebP、PNG、JPEG、SVG 安全子集与本地字体；不允许 JS、HTML 和远程资源 URL。

WASM 插件：

```text
plugin.json
plugin.wasm
assets/...
```

```json
{
  "schemaVersion": 1,
  "id": "example-plugin",
  "name": "示例插件",
  "version": "1.0.0",
  "entry": "plugin.wasm",
  "abiVersion": 1,
  "extensionPoints": ["topic.after_create"],
  "permissions": ["topics.read_public", "notifications.create"],
  "limits": {"memoryBytes": 16777216, "callTimeoutMs": 100}
}
```

WASM 清单不得声明 JS 入口。宿主只提供版本化、显式授权的窄 API：

| API | 作用 | 约束 |
| --- | --- | --- |
| `topics.read_public` | 读取公开帖子摘要 | 仅公开、未删除、限制字段 |
| `notifications.create` | 创建站内通知 | 校验接收者、类别、长度和限流 |
| `settings.read` | 读取本插件声明配置 | 仅本插件命名空间 |
| `settings.write` | 写入本插件声明配置 | 键和值 schema 校验 |
| `log.write` | 写结构化日志 | 固定级别、限制长度、移除敏感值 |

首版宿主 API 不提供任意 SQL、HTTP、文件、进程或环境变量访问。新增 API 必须经过独立安全评审、权限声明和兼容性测试。

### 4.8 暖阳移除

从 `internal/theme/builtins.go` 删除 `WarmID`、暖阳定义及 `builtinByID` 注册项，仅保留 `tide`。`theme.Resolve` 继续作为统一入口，未知 ID 和 `warm` 都返回 `DefaultID`。

启动迁移读取活动主题设置，若为 `warm` 或未知值则写为 `tide`；公开配置与后台读取也统一经过 `Resolve`，确保迁移尚未执行时也不会产生空主题。旧暖阳配置可留在独立配置映射中但读取时忽略；下一次主题配置保存只写潮汐配置。增加回归测试覆盖旧活动值和旧配置。

## 5. Data Models

以下为逻辑模型，GORM 字段类型需兼容 SQLite、MySQL 和 PostgreSQL。

### 5.1 ChatConversation

```text
chat_conversations
id                 uint primary key
type               varchar(16)             private
member_low_id      uint
member_high_id     uint
last_message_id    uint
created_at         datetime
updated_at         datetime
unique(type, member_low_id, member_high_id)
```

`member_low_id < member_high_id`，两人顺序归一化避免重复会话。全站群聊使用独立全局频道键，不为每个用户复制会话。

### 5.2 ChatMessage

```text
chat_messages
id                 uint primary key
conversation_id    uint null index
channel            varchar(16) index       private|global
sender_id          uint index
client_message_id  varchar(36)
blocks_json        text
created_at         datetime index
unique(sender_id, client_message_id)
index(channel, conversation_id, id)
```

`private` 时 `conversation_id` 必填，`global` 时为空。应用层事务和集成测试共同维护频道约束。

### 5.3 ChatReadState

```text
chat_read_states
id                 uint primary key
user_id            uint
conversation_id    uint default 0
channel            varchar(16)             private|global
last_read_id       uint default 0
updated_at         datetime
unique(user_id, channel, conversation_id)
```

全站群聊使用 `conversation_id=0`，避免数据库对 NULL 唯一约束的差异。高水位更新采用条件写：`last_read_id < requested` 且目标消息属于对应频道。

### 5.4 ChatAttachment

```text
chat_attachments
id                 varchar(40) primary key
conversation_id    uint index
channel            varchar(16)
uploader_id        uint index
storage_key        varchar(500)
mime               varchar(64)
size               bigint
message_id         uint null index
created_at         datetime
```

`storage_key` 只由服务端生成。图片读取和消息引用均根据附件记录鉴权。

### 5.5 InstalledApp

```text
appcenter_installed_apps
id                 uint primary key
slug               varchar(64) unique
kind               varchar(16)             theme|plugin
version            varchar(32)
manifest_json      text
install_path       varchar(500)
enabled            bool
permissions_json   text
installed_by       uint
installed_at       datetime
updated_at         datetime
```

### 5.6 InstallOperation

```text
appcenter_install_operations
id                 varchar(40) primary key
slug               varchar(64) index
version            varchar(32)
operation          varchar(16)             install|update
stage              varchar(32)
status             varchar(16)             running|installed|failed|rolled_back
sha256             varchar(64)
previous_version   varchar(32)
actor_id           uint
error_code         varchar(64)
error_detail       varchar(500)
created_at         datetime
updated_at         datetime
```

恢复日志仅保存受控应用根目录内的相对目录标识；启动恢复时重新计算绝对路径并再次验证边界。

## 6. Security Design

### 6.1 聊天认证、授权与 XSS

- 所有聊天 REST、SSE 和附件接口复用 `requireUser`，账号封禁沿用现有中间件。
- 私信读取、写入、同步和附件使用同一成员鉴权函数。管理员角色和 `*` 权限不绕过会话成员检查。
- 非成员访问私信及附件统一返回 404，减少会话枚举。
- 同步 SQL 先限定当前用户可见频道，再比较游标；SSE 事件中心按用户订阅投递。
- 聊天文本以 React 文本节点渲染；不用 `dangerouslySetInnerHTML`，不拼接 HTML。
- 帖子卡片在发送与每次读取时校验权限，图片 URL 仅由服务端附件记录生成。
- 私信图片私有目录与公开上传根目录隔离，使用随机 ID、逐请求鉴权和 `nosniff`。

### 6.2 滥用与资源控制

- 默认发送限流为每用户每 10 秒 10 条，超过返回 `Retry-After`。
- 限制请求体、文本长度、消息块、图片数量、分页大小和 SSE 连接数。
- 幂等唯一约束防止网络重试和并发双击生成重复消息。
- SSE 队列有界，慢消费者断开后由 REST 补拉。
- WASM 按调用限制 CPU 指令或燃料、执行时间、内存、输出和并发；资源耗尽只终止当前插件调用。

### 6.3 下载与解包信任链

1. 只选择官方 Hub 返回的已发布、已审核版本，并验证应用 ID、版本和 Tide 兼容范围。
2. 包地址必须为 HTTPS，重定向逐跳重新验证，限制重定向次数、响应大小和总耗时。
3. 下载到目标文件系统内的暂存目录，同时流式计算 SHA-256，与 Hub 摘要比对。
4. ZIP 条目只接受普通文件和目录；统一按 `/` 解析，拒绝反斜杠、绝对路径、`..`、盘符、符号链接、硬链接和规范化重复路径。
5. 初始限制为压缩包 50MB、解压总量 100MB、1000 个文件、单文件 32MB；WASM 模块和图片可使用更低独立上限。
6. JSON 清单采用白名单字段、严格类型、未知执行字段拒绝和 schema 版本检查。
7. 在 `data/apps/` 同一文件系统内完成暂存和原子重命名。更新时先把旧版本重命名为备份，再切换新版本。
8. 数据库登记、主题注册或 WASM 健康检查失败时恢复旧目录、旧安装记录和旧启用状态。
9. 启动时处理 `running` 安装操作，完成提交或回滚后才重新开放该应用的安装入口。
10. 安装与回滚审计记录操作者、应用、版本、摘要、阶段和结果，不记录凭据。

### 6.4 WASM 必要安全边界

WASM 是插件一键运行的必要改造，不能用“包已下载”代替模块加载和功能可用。运行器默认不启用 WASI 文件、网络、进程和环境变量能力。宿主 API 使用版本化 ABI 和序列化输入输出，每次调用再次检查插件启用状态、声明权限、参数、返回大小和资源预算。

初始资源默认值：16MB 线性内存、100ms 调用超时、64KB 输出、每插件 2 个并发调用。核心调用插件时设置 deadline 并隔离插件错误；启用前实际调用声明的只读 `plugin.health` 扩展点，验证模块可实例化和返回合法结果。

## 7. Correctness Properties

1. 同一用户对只有一个私信会话。
2. 非会话成员不能通过列表、历史、同步、SSE 或附件接口取得私信内容。
3. 消息只有数据库提交成功后才返回发送成功并发布事件。
4. 相同发送者和客户端幂等 ID 最多产生一条消息。
5. 游标历史分页和补拉归并后没有重复消息，也没有遗漏已提交且可见的消息。
6. 已读高水位只增不减，未读数可由其重复计算。
7. 任意聊天文本只产生文本节点。
8. 私信图片在公开上传路径不可访问。
9. 一键安装成功意味着落盘、登记、启用和加载检查全部成功。
10. 任一安装阶段失败后，旧应用版本保持或恢复可用。
11. WASM 插件只能调用已声明且白名单允许的宿主 API。
12. `warm`、空值和未知主题统一解析为 `tide`。

## 8. Error Handling

| 场景 | HTTP/事件 | 错误代码 | 前端行为 |
| --- | --- | --- | --- |
| 未登录聊天或 SSE | 401 | `unauthorized` | 跳转登录并保留回跳地址 |
| 非私信成员 | 404 | `conversation_unavailable` | 显示会话不可用 |
| 私信附件越权 | 404 | `attachment_unavailable` | 显示图片不可用 |
| 游标非法 | 400 | `invalid_cursor` | 清除无效游标并重读第一页 |
| 消息块非法或超限 | 400 | `invalid_message` | 保留草稿并定位错误 |
| 帖子不可引用 | 403/404 | `topic_unavailable` | 移除失效卡片 |
| 幂等 ID 对应不同内容 | 409 | `idempotency_conflict` | 生成新客户端 ID 后由用户确认发送 |
| 发送限流 | 429 | `rate_limited` | 按 `retryAfter` 倒计时 |
| SSE 断开或队列溢出 | 关闭连接 | `resync_required` | 按最近游标补拉 |
| Hub 不可用 | 503 | `hub_unavailable` | 展示缓存或重试入口 |
| 摘要不匹配 | 422 | `checksum_mismatch` | 保持旧版本并展示失败 |
| 包路径不安全 | 422 | `unsafe_archive` | 保持旧版本并记录审计 |
| 版本不兼容 | 409 | `incompatible_version` | 显示支持范围 |
| WASM 未就绪 | 409 | `wasm_runtime_unavailable` | 显示必要改造说明 |
| WASM 权限不足 | 403 | `permission_denied` | 展示缺失权限 |
| WASM 超限或健康检查失败 | 422 | `runtime_limit`/`healthcheck_failed` | 回滚并显示阶段 |
| 安装中断 | 启动恢复 | `installation_recovered` | 展示恢复结果 |

错误响应可包含 `operationId`、`stage` 和安全的用户提示；日志记录操作 ID 和内部原因。DSN、密码、Cookie、完整磁盘路径和堆栈不得返回客户端。

## 9. Test Strategy

### 9.1 安装器与教程

- Go 表驱动测试：三种驱动默认端口、无效字段、连接失败、重复安装、错误脱敏。
- 前端交互测试：字段级校验、数据库字段变化使测试失效、防重复提交、失败保留表单、完成跳转。
- 浏览器测试：360px、768px、1440px 视口完成安装，检查键盘、焦点、ARIA 和横向溢出。
- 从最终待发布构建采集真实截图，记录版本、路由和视口，并执行脱敏复核。
- 文档测试：所有本地图片链接存在、非空，README 和部署文档入口可达。

### 9.2 聊天

- 服务测试：双人归一化、全站频道、消息块边界、帖子访问权限。
- 权限矩阵：成员、非成员、管理员、访客访问会话、历史、同步、SSE 和附件。
- XSS 测试：HTML、事件属性、脚本 URL、伪造块均只产生文本或被拒绝。
- 游标测试：历史倒序、边界、空页、100 条上限、断线补拉、SSE/REST 去重。
- 已读测试：并发高水位、跨会话游标拒绝、未读计算。
- 幂等测试：并发重试、同键同内容、同键不同内容。
- 限流测试：10 秒窗口第 11 条、等待秒数和窗口恢复。
- SSE 测试：Cookie 鉴权、25 秒心跳、取消订阅、慢消费者和反向代理烟测。
- 私有附件测试：公开路径不可达、非成员读取、MIME、缓存头和跨会话引用。
- SQLite、MySQL、PostgreSQL 运行迁移、唯一约束、游标与事务测试。

### 9.3 应用中心、安装和主题

- UI 测试：网格、关键词、类型、安装状态、URL 筛选、详情返回和缓存提示。
- 安装单元测试：HTTPS 重定向、摘要错误、ZIP 穿越、反斜杠、绝对路径、符号链接、重复路径和解压超限。
- 安装集成测试：使用本地 TLS 测试 Hub 和已审核测试包完成下载、落盘、登记、启用及状态刷新。
- 故障注入：每阶段失败、旧版本恢复、数据库失败、进程中断恢复。
- 主题测试：JSON 白名单、脚本拒绝、静态资源、启用和回滚。
- WASM 测试：真实模块加载、健康扩展点、权限拒绝、内存/时间/输出限制和并发上限。
- 暖阳测试：目录仅含 `tide`、`warm` 活动值回退、旧配置忽略和其他设置保留。

### 9.4 每批发布门禁

1. 在 `webui` 执行 `npx tsc -b && npm run build`，确认 `webui/dist` 更新。
2. 执行 `gofmt`、目标包测试、`go test -count=1 ./...`、`go vet ./...` 和 `go build`。
3. 备份生产二进制与数据库，按既有原子替换方式部署并重启 `tide`。
4. 验证 `/api/health`、`/api/site` 和本批关键流程，记录提交、时间、版本和结果。
5. 烟测失败时恢复本批前二进制和数据库快照，并记录失败阶段。

## 10. 分批实施与部署

### 批次 1：安装器

改造分步 UI、字段状态、错误映射和响应式/无障碍。保持安装接口兼容。测试后提交、推送并部署；生产验证现有实例 `/install` 状态，在隔离实例完成三种数据库安装测试，不重置生产数据。

### 批次 2：官方教程

基于批次 1 最终 UI 采集桌面和移动端真实截图，补齐命令、systemd、PM2、TLS、反向代理和 SSE 配置。完成链接检查后提交、推送并部署，检查官方文档图片实际加载。

### 批次 3：聊天

依次实现模型迁移、私信/全站 REST、消息块、私有附件、SSE 和 React 聊天。完成权限、安全、断线、幂等、限流和多数据库测试后提交、推送并部署；生产用两个测试账号验证私信权限、图片、帖子卡片、实时提醒和断线补拉。

### 批次 4：应用中心与主题

先实现网格/筛选/详情和声明式主题安装，再实现原子安装与恢复。完成 WASM 沙盒、白名单宿主 API 和真实健康检查后开放插件一键运行；该改造未通过验收时，插件安装入口保持关闭，主题安装独立交付。移除暖阳并验证旧设置回退。完成后提交、推送并部署，生产安装官方测试主题和最小 WASM 插件验证闭环。

### 批次 5：更新日志

汇总功能、迁移、安全边界、教程位置、每批测试、提交推送和部署结果。检查文档后提交、推送并部署，执行最终生产回归。

## 11. Rollback and Compatibility

- 安装器和教程保持现有路由，可按普通二进制版本回滚。
- 聊天新增表采用增量迁移；旧二进制回滚后新增表可保留，既有论坛数据保持不变。
- 应用回滚以单应用旧版本为边界；核心二进制回滚前停用依赖新 WASM ABI 的插件。
- `warm` 回退是统一解析加幂等设置归一化，不删除其他站点配置。
- 每批记录生产备份位置、版本和烟测结果，具体运行值写入实施时的更新日志。

## 12. 官方插件扩展与 hu.is 集成

### 12.1 分发边界

图片压缩、邮件发信模板和域名 WHOIS 三个插件只进入官方论坛 Hub，源码、图标、截图、版本清单和 WASM 模块不加入 Tide 开源仓库。核心只维护通用安装器、WASM 运行时、版本化宿主能力和前端扩展槽。

插件包采用以下结构：

```text
plugin.json
plugin.wasm
assets/icon.svg
assets/screenshot-01.webp
```

`plugin.json` 声明 `id`、`version`、`apiVersion`、`minTideVersion`、`maxTideVersion`、`permissions`、`extensionPoints` 和资源预算。安装器同时核对 Hub 应用标识、版本、摘要和包内清单；三者一致才进入启用流程。

### 12.2 宿主扩展点

| 扩展点 | 输入 | 输出 | 使用方 |
| --- | --- | --- | --- |
| `image.before_publish.v1` | 有界图片字节、MIME、压缩设置 | 新字节、MIME、尺寸 | 图片压缩插件 |
| `mail.render.v1` | 邮件类型、白名单变量 | 主题、HTML 正文 | 邮件发信模板插件 |
| `content.link_actions.v1` | 经过清洗的链接目标与文本 | 受限动作描述 | WHOIS 插件 |
| `plugin.health.v1` | 空对象 | 健康状态 | 所有 WASM 插件 |

图片宿主在调用 WASM 前后分别检查像素、字节和执行预算；邮件宿主将变量 HTML 转义后传入，输出经专用邮件白名单清洗；链接动作宿主只接受 `whois` 动作并生成 hu.is 固定源地址，WASM 返回值不能直接提供任意外部 URL。

### 12.3 WHOIS 展示

Markdown 组件完成 sanitised HTML 挂载后，通过 DOM API 查找正文中的 HTTP/HTTPS 链接，并读取服务端 `/api/extensions/link-actions` 返回的已启用动作。WHOIS 动作使用 `net/url` 和 `golang.org/x/net/idna` 等价的前端 URL/ASCII 域名校验生成 `https://hu.is/whois/` 加单段转义域名。动作按钮为独立 `<a>`，不嵌套在原链接内，设置 `target="_blank"`、`rel="noopener noreferrer"` 和包含域名的 `aria-label`。

插件未安装或停用时接口返回空动作集合，正文链接保持原行为。WHOIS 查询由读者浏览器直接访问 hu.is，Tide 服务端不代理查询、不记录查询域名。

### 12.4 官方发布流程

每个官方插件在 Hub 依次完成开发者认证、应用创建、版本提交、自动包检查、人工安全审核和发布。审核记录包含摘要、声明权限、扩展点、资源预算和测试结果。后续新增插件复用同一流程；客户端通过目录缓存发现更新，无需升级核心二进制。

## 13. 性能与安全审计设计

审计采用代码路径清单、针对性回归和生产只读烟测三层。认证到授权按“路由 → 中间件 → 对象查询条件 → 响应字段”逐接口核对；上传按“扩展名 → MIME 嗅探 → 解码 → 存储路径 → 访问权限”核对；远程下载按“HTTPS → 每跳重定向 → 大小/超时 → 摘要 → 解包 → 原子切换”核对。

性能优化优先消除 N+1、无界列表、重复远程目录读取和同步大图片处理。为首页、帖子详情、聊天、应用目录和上传建立基准测试或查询计数测试；数据库新增索引须与查询字段及排序一致。任何基准数字均记录测试数据量、环境、命令和提交，避免使用不可复现的性能结论。

## 14. References

- [本轮需求](./requirements.md)
- [本轮任务清单](./tasklist.md)
- [现有应用中心需求](../2026-12-02-app-center/requirements.md)
- [现有应用中心设计](../2026-12-02-app-center/design.md)
- [部署文档](../../../docs/DEPLOYMENT.md)
- [主题文档](../../../docs/THEMES.md)
- [插件文档](../../../docs/PLUGINS.md)
