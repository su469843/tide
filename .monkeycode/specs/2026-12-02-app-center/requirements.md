# Requirements Document

## Introduction

Tide 应用中心用于统一管理官方内置扩展、社区主题与社区插件。官方站点承担目录托管、开发者认证、发布审核和下载分发；用户自行部署的 Tide 实例以只读客户端模式浏览和下载官方目录内容。应用中心自身以编译期官方插件 `app-center` 独立实现，管理后台原有“官方应用”入口迁移为“应用中心”。

## Glossary

- **应用中心（App Center）**：Tide 中浏览、管理、发布和审核扩展的完整功能域。
- **官方站点（Hub）**：运行 `app-center` 插件 Hub 模式并提供官方目录、认证、审核和下载服务的 Tide 实例。
- **自建实例（Client）**：运行 `app-center` 插件客户端模式的 Tide 实例，只读取官方目录并提供下载入口。
- **内置扩展（Built-in Extension）**：随 Tide 二进制编译并通过插件注册表启用的官方插件。
- **社区应用（Community App）**：由认证开发者提交、经官方审核后发布的主题或插件条目。
- **开发者认证（Developer Certification）**：官方站点用户提交资料并经管理员审核后获得的社区发布资格。
- **应用版本（App Version）**：社区应用的一次可下载发布，包含版本号、下载地址、SHA-256 与更新说明。
- **审核员（Reviewer）**：拥有 `apps.review` 权限并处理开发者认证、应用与版本审核的管理成员。
- **实例管理员（Instance Admin）**：拥有 `apps.manage` 权限并管理内置扩展和应用中心设置的成员。
- **下载包（Artifact）**：主题令牌包或插件源码包，由应用版本中的 HTTPS 地址和 SHA-256 标识。

## Requirements

### Requirement 1: 应用中心插件化

**User Story:** AS 实例管理员, I want 应用中心由独立官方插件提供, so that 扩展管理能力与核心论坛保持解耦。

#### Acceptance Criteria

1. THE 应用中心 SHALL 注册为编译期官方插件，插件标识为 `app-center`。
2. THE 应用中心插件 SHALL 标记为系统插件，并在未写入启用配置时保持可用。
3. THE 应用中心插件 SHALL 提供前台导航入口 `/apps` 与后台应用中心入口。
4. THE 管理后台 SHALL 使用“应用中心”作为原“官方应用”入口的名称。
5. THE 应用中心插件 SHALL 通过插件路由提供全部应用中心 API。

### Requirement 2: Hub 与 Client 模式

**User Story:** AS 官方运营者, I want 区分官方站点和自建实例能力, so that 社区发布审核由官方统一控制。

#### Acceptance Criteria

1. THE 应用中心配置 SHALL 包含 `mode`、`hubUrl` 与 `cacheMinutes`。
2. WHEN `mode` 为 `hub`，THE 应用中心 SHALL 提供开发者认证、发布、审核、目录与下载服务。
3. WHEN `mode` 为 `client`，THE 应用中心 SHALL 从 `hubUrl` 读取官方目录与应用详情。
4. WHILE `mode` 为 `client`，THE 应用中心 SHALL 对开发者认证、发布和审核接口返回不可用状态。
5. WHEN `hubUrl` 非空，THE 应用中心 SHALL 要求其使用 HTTPS。
6. WHEN 远程目录请求成功，THE 应用中心 SHALL 在 `cacheMinutes` 时间内复用缓存结果。
7. IF 远程目录请求失败且存在未过期缓存，THE 应用中心 SHALL 返回缓存结果。
8. IF 远程目录请求失败且没有可用缓存，THE 应用中心 SHALL 返回服务不可用错误与可读提示。

### Requirement 3: 应用目录浏览

**User Story:** AS 访客, I want 浏览和筛选官方应用, so that 我能找到适合当前站点的主题或插件。

#### Acceptance Criteria

1. THE 应用中心 SHALL 提供主题与插件两类社区应用。
2. THE 应用中心 SHALL 仅公开状态为 `published` 且存在已发布版本的应用。
3. THE 应用目录 SHALL 支持按类型、关键词、页码和每页数量筛选。
4. THE 应用目录 SHALL 返回应用名称、标识、类型、摘要、作者、最新版本、下载量、发布时间与下载入口。
5. WHEN 访客打开应用详情，THE 应用中心 SHALL 返回应用说明、作者、许可证、项目地址、版本历史与更新说明。
6. THE 应用中心 SHALL 为前台应用目录与应用详情提供可索引页面元数据。

### Requirement 4: 下载与完整性

**User Story:** AS 自建实例管理员, I want 下载经验证的应用包, so that 我能安全地获得官方目录内容。

#### Acceptance Criteria

1. WHILE `mode` 为 `hub`，THE 应用中心 SHALL 为已发布版本提供下载重定向。
2. WHEN 应用下载成功触发，THE 应用中心 SHALL 增加该应用下载计数。
3. THE 应用版本 SHALL 记录下载地址与 SHA-256 摘要。
4. THE 应用中心 SHALL 要求下载地址使用 HTTPS。
5. THE 应用中心 SHALL 要求 SHA-256 为 64 位十六进制字符串。
6. THE 应用中心 SHALL 在客户端模式返回指向官方 Hub 的下载入口。
7. THE 应用中心 SHALL 在下载页面展示 SHA-256，供用户校验下载包。
8. THE 应用中心 SHALL 保持下载包为静态文件交付，并在运行时执行前由实例管理员自行完成安装与校验。

### Requirement 5: 开发者认证

**User Story:** AS 社区成员, I want 在官方站点申请开发者认证, so that 我能发布主题和插件。

#### Acceptance Criteria

1. WHILE `mode` 为 `hub`，THE 应用中心 SHALL 允许已登录成员提交开发者认证。
2. THE 开发者认证 SHALL 包含展示名称、真实姓名、联系方式、开发经历与作品链接。
3. WHEN 成员提交认证，THE 应用中心 SHALL 将认证状态设置为 `pending`。
4. WHEN 管理员批准认证，THE 应用中心 SHALL 将认证状态设置为 `approved`。
5. WHEN 管理员拒绝认证，THE 应用中心 SHALL 将认证状态设置为 `rejected` 并记录审核说明。
6. WHEN 管理员撤销认证，THE 应用中心 SHALL 将认证状态设置为 `revoked`。
7. WHILE 开发者认证状态为 `pending`，THE 应用中心 SHALL 展示审核中状态并阻止重复提交。
8. WHEN 状态为 `rejected` 或 `revoked` 的成员重新提交，THE 应用中心 SHALL 更新资料并将状态恢复为 `pending`。

### Requirement 6: 社区应用发布

**User Story:** AS 认证开发者, I want 提交主题或插件版本, so that 官方审核后可以分发我的作品。

#### Acceptance Criteria

1. THE 应用中心 SHALL 仅允许认证状态为 `approved` 的开发者创建或维护社区应用。
2. THE 社区应用 SHALL 包含名称、标识、类型、摘要、说明、许可证、项目地址与首个版本。
3. WHEN 开发者提交应用，THE 应用中心 SHALL 将应用状态设置为 `pending`。
4. WHEN 开发者保存草稿，THE 应用中心 SHALL 将应用状态保持为 `draft`。
5. WHEN 开发者为已发布应用提交新版本，THE 应用中心 SHALL 将新版本状态设置为 `pending`。
6. THE 应用中心 SHALL 阻止同一开发者重复使用应用标识。
7. THE 应用中心 SHALL 阻止开发者修改其他开发者的应用。
8. WHEN 应用状态为 `draft` 或 `rejected`，THE 应用中心 SHALL 允许所有者更新应用资料并重新提交。
9. WHEN 开发者归档应用，THE 应用中心 SHALL 将应用状态设置为 `archived` 并从公开目录移除。

### Requirement 7: 官方审核

**User Story:** AS 官方审核员, I want 审核开发者与应用版本, so that 官方目录只包含可信内容。

#### Acceptance Criteria

1. THE 应用中心 SHALL 仅在 `hub` 模式提供审核接口。
2. THE 审核接口 SHALL 要求管理员身份与 `apps.review` 权限。
3. WHEN 审核员批准待审应用，THE 应用中心 SHALL 发布该应用及其待审版本。
4. WHEN 审核员拒绝待审应用，THE 应用中心 SHALL 标记应用为 `rejected` 并记录审核说明。
5. WHEN 审核员批准待审版本，THE 应用中心 SHALL 发布该版本。
6. WHEN 审核员拒绝待审版本，THE 应用中心 SHALL 标记该版本为 `rejected` 并记录审核说明。
7. THE 审核操作 SHALL 写入操作审计日志。
8. THE 后台应用中心 SHALL 展示待审开发者、待审应用、待审版本与历史审核说明。

### Requirement 8: 内置扩展管理

**User Story:** AS 实例管理员, I want 管理内置扩展, so that 我能在应用中心统一控制官方插件。

#### Acceptance Criteria

1. THE 后台应用中心 SHALL 列出全部官方内置扩展及其版本、说明、导航与启用状态。
2. THE 后台应用中心 SHALL 对系统插件展示不可停用标识。
3. WHEN 管理员启用或停用非系统内置扩展，THE 应用中心 SHALL 立即持久化状态并刷新站点导航。
4. WHEN 插件状态变化，THE 应用中心 SHALL 写入操作审计日志。

### Requirement 9: 权限与安全

**User Story:** AS 官方运营者, I want 严格限制应用中心操作, so that 发布与审核权限可控。

#### Acceptance Criteria

1. THE 应用中心 SHALL 使用 `apps.manage` 控制内置扩展与客户端设置。
2. THE 应用中心 SHALL 使用 `apps.review` 控制开发者认证与应用审核。
3. THE 后台应用中心 SHALL 对拥有 `apps.manage` 或 `apps.review` 权限的成员可见。
4. THE 应用中心 SHALL 校验所有提交字段的长度、格式与枚举值。
5. THE 应用中心 SHALL 对社区应用说明执行 Markdown 安全渲染。
6. THE 应用中心 SHALL 将审核与状态变更记录到审计日志。
7. THE 应用中心 SHALL 禁止客户端模式调用发布和审核接口。

### Requirement 10: 兼容与可观测性

**User Story:** AS 维护者, I want 应用中心具备明确状态与兼容信息, so that 部署和排障可追踪。

#### Acceptance Criteria

1. THE 应用目录 SHALL 返回应用中心当前模式与 Hub 地址。
2. THE 应用版本 SHALL 包含最低 Tide 版本与最高兼容 Tide 版本。
3. THE 应用中心 SHALL 在远程目录请求中返回可读错误信息。
4. THE 应用中心 SHALL 在应用详情中展示兼容版本范围。
5. THE 应用中心 SHALL 保持 SQLite、MySQL 与 PostgreSQL 数据库兼容。
6. THE 应用中心 SHALL 在数据库首次使用时自动创建自身数据表。
