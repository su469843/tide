# Requirements Document

## Introduction

本轮优化 Tide 的首次安装体验、官方安装文档、成员实时交流、应用分发与主题管理。安装教程必须使用实际运行界面截图；应用中心的一键安装必须完成下载校验、落盘、登记和可用性确认；插件一键运行依赖本轮新增的沙盒化 WASM 扩展点及白名单宿主 API。实施按独立功能批次推进，每个批次完成验证后直接推送并部署生产。

## Glossary

- **安装向导（Installer）**：未安装实例在 `/install` 提供的可视化初始化流程。
- **官方安装教程（Install Guide）**：随仓库维护并发布到官方站点的部署与首装文档。
- **真实截图（Actual Screenshot）**：从本规格对应版本的真实浏览器页面采集、未经界面内容替换的图片。
- **私信会话（Direct Conversation）**：由两名登录成员组成且成员集合固定的私密会话。
- **全站群聊（Global Chat）**：全站登录成员共同查看和发言的单一公共聊天流。
- **消息块（Message Block）**：消息内类型为文本、现有表情、站内图片或站内帖子卡片的结构化内容单元。
- **消息游标（Message Cursor）**：基于服务端消息 ID 的稳定分页与同步位置。
- **已读高水位（Read High Watermark）**：某成员在某聊天流中已读的最大连续消息 ID。
- **客户端幂等 ID（Client Message ID）**：客户端为一次发送意图生成并在重试中保持不变的 UUID。
- **实时事件（Realtime Event）**：通过 SSE 发送的消息创建或已读变化提示。
- **断线补拉（Catch-up）**：客户端依据本地游标通过 REST 获取缺失消息的过程。
- **官方 Hub（Hub）**：提供已审核应用版本、HTTPS 包地址和 SHA-256 摘要的官方服务。
- **一键安装（One-click Install）**：实例管理员一次确认后，由服务端完成包获取、验证、安装、登记和启用的过程。
- **主题包（Theme Package）**：仅包含声明式 JSON 主题清单和受约束静态资源的应用包。
- **WASM 插件（WASM Plugin）**：在受限 WASM 运行时中执行并仅能通过白名单宿主 API 与 Tide 交互的插件。
- **潮汐主题（Tide Theme）**：标识为 `tide` 的内置默认主题。

## Requirements

### Requirement 1: 安装向导流程与视觉

**User Story:** AS 首次部署者, I want 使用清晰的分步安装界面, so that 我可以在同一流程中完成数据库、站点和管理员配置。

#### Acceptance Criteria

1. THE 安装向导 SHALL 依次呈现“数据库”“站点与管理员”两个步骤，并在第二步提供安装确认操作。
2. WHILE 安装向导处于任一步骤，THE 安装向导 SHALL 展示当前步骤、步骤名称和完成状态。
3. WHEN 部署者选择 SQLite，THE 安装向导 SHALL 将 `data/tide.db` 作为默认数据库路径。
4. WHEN 部署者选择 MySQL 或 PostgreSQL，THE 安装向导 SHALL 展示主机、端口、数据库名、用户名和密码字段。
5. WHEN 部署者修改已通过连接测试的数据库字段，THE 安装向导 SHALL 使原连接测试结果失效。
6. WHEN 部署者进入确认步骤，THE 安装向导 SHALL 展示数据库类型、数据库目标、站点名称、标语和管理员用户名。
7. THE 安装向导 SHALL 在确认摘要中隐藏数据库密码和管理员密码。
8. THE 安装向导 SHALL 在 360px 宽度视口中提供无水平页面滚动的完整操作流程。
9. THE 安装向导 SHALL 为输入控件提供关联标签，并为步骤按钮提供键盘焦点样式。
10. WHEN 安装成功，THE 安装向导 SHALL 展示完成状态并提供进入社区的单一主要操作。

### Requirement 2: 安装校验与反馈

**User Story:** AS 首次部署者, I want 在提交前获得字段级和连接级反馈, so that 我可以定位并修正安装配置。

#### Acceptance Criteria

1. WHEN 部署者执行下一步操作且当前步骤存在无效字段，THE 安装向导 SHALL 在对应字段旁展示校验原因。
2. WHEN 部署者提交数据库连接测试，THE 安装向导 SHALL 显示进行状态并禁用重复测试操作。
3. WHEN 数据库连接测试成功，THE 安装向导 SHALL 显示成功状态并允许进入下一步骤。
4. IF 数据库连接测试失败，THEN THE 安装向导 SHALL 保留已填写字段并显示连接失败原因。
5. WHEN 部署者提交安装，THE 安装向导 SHALL 显示安装进行状态并禁用重复提交操作。
6. IF 安装请求失败，THEN THE 安装向导 SHALL 保留表单内容并显示可操作的失败原因。
7. WHEN 管理员密码包含少于 8 个字符，THE 安装向导 SHALL 在提交安装前显示密码长度要求。
8. WHEN 已安装实例访问 `/install`，THE 安装向导 SHALL 展示已安装状态和进入社区入口。
9. WHEN 安装接口返回数据库错误，THE 安装接口 SHALL 在响应中省略数据库密码和完整连接串。

### Requirement 3: 官方可视化安装教程

**User Story:** AS 站点部署者, I want 按带真实截图的官方教程完成部署, so that 我可以对照实际界面验证每个安装阶段。

#### Acceptance Criteria

1. THE 官方安装教程 SHALL 覆盖环境准备、单二进制启动、SQLite 安装、MySQL 安装、PostgreSQL 安装和完成验证。
2. THE 官方安装教程 SHALL 包含反向代理、HTTPS、数据目录权限、备份和升级回滚说明。
3. THE 官方安装教程 SHALL 包含数据库选择、数据库配置、站点与管理员、安装确认和安装成功的真实截图。
4. THE 官方安装教程 SHALL 包含至少一张移动端真实截图。
5. WHEN 教程引用截图，THE 教程 SHALL 使用仓库内相对图片路径并提供描述图片内容的替代文本。
6. WHEN 教程记录截图，THE 截图采集记录 SHALL 标明对应版本、页面路径和视口尺寸。
7. THE 真实截图 SHALL 隐藏密码、会话 Cookie、真实邮箱、内网地址和其他部署凭据。
8. WHEN 安装向导的视觉或步骤发生变化，THE 发布流程 SHALL 将教程截图复核列入发布检查。
9. THE 发布检查 SHALL 验证教程内全部本地图片链接可解析。
10. WHEN 教程展示命令，THE 教程 SHALL 将命令注释放在独立行。

### Requirement 4: 私信会话与隐私

**User Story:** AS 登录成员, I want 与其他成员进行一对一私信, so that 我可以进行权限明确的私密交流。

#### Acceptance Criteria

1. WHEN 登录成员向另一位可见成员发起私信，THE 私信服务 SHALL 返回两名成员之间唯一的会话。
2. THE 私信服务 SHALL 仅向当前会话成员返回私信消息。
3. WHEN 管理员访问非本人参与的私信会话，THE 私信服务 SHALL 按非成员请求拒绝访问。
4. THE 管理后台 SHALL 将私信正文和私信附件排除在内容管理读取范围之外。
5. WHEN 会话成员读取会话列表，THE 私信服务 SHALL 返回对方公开资料、最后一条消息摘要、更新时间和本人未读数量。
6. WHEN 会话成员打开会话，THE 私信服务 SHALL 返回该成员已读高水位和对方已读高水位。
7. WHEN 成员退出登录或会话失效，THE 私信服务 SHALL 要求后续私信请求重新认证。
8. THE 私信接口 SHALL 对会话列表、历史消息、发送、图片读取和已读更新分别执行会话成员鉴权。

### Requirement 5: 全站群聊

**User Story:** AS 登录成员, I want 在全站群聊中查看和发送消息, so that 我可以参与全站实时讨论。

#### Acceptance Criteria

1. THE 全站群聊 SHALL 要求登录成员身份后返回消息历史。
2. THE 全站群聊 SHALL 要求登录成员身份后接受发言。
3. WHEN 未登录访客打开全站群聊，THE 前端 SHALL 展示登录入口和登录后可见说明。
4. THE 全站群聊 SHALL 展示发送者昵称、头像、发送时间和结构化消息内容。
5. THE 全站群聊 SHALL 为每位登录成员维护独立的已读高水位和未读数量。
6. THE 全站群聊 SHALL 复用登录成员的账号状态校验。
7. WHEN 全站群聊没有历史消息，THE 前端 SHALL 展示空状态与首条消息发送入口。

### Requirement 6: 聊天内容类型与安全展示

**User Story:** AS 聊天成员, I want 发送表情、图片和帖子卡片, so that 我可以复用站内内容进行交流。

#### Acceptance Criteria

1. THE 聊天服务 SHALL 接受文本、现有表情、站内图片和站内帖子卡片四类消息块。
2. THE 聊天服务 SHALL 使用现有 `:@(包标识/名称)` 表情代码表示表情消息块。
3. WHEN 表情代码对应已启用表情，THE 前端 SHALL 使用现有表情资源渲染图片及替代文本。
4. WHEN 表情代码未匹配已启用表情，THE 前端 SHALL 将表情代码显示为纯文本。
5. THE 聊天服务 SHALL 校验帖子卡片引用的帖子存在且当前读取者具有帖子访问权限。
6. THE 帖子卡片 SHALL 展示帖子标题、作者、版块和站内链接。
7. THE 聊天服务 SHALL 拒绝包含外部帖子 URL 的帖子卡片引用。
8. WHEN 聊天图片用于私信，THE 聊天服务 SHALL 返回需会话成员鉴权的站内图片地址。
9. THE 图片读取接口 SHALL 在返回图片内容前校验请求者的会话成员资格。
10. THE 公开静态上传目录 SHALL 将私信图片路径排除在直接访问范围之外。
11. THE 前端 SHALL 使用 React 文本节点显示聊天文本。
12. THE 前端 SHALL 将聊天消息中的 HTML 字符串显示为纯文本。
13. THE 聊天接口 SHALL 对文本长度、消息块数量、图片类型和图片大小应用服务端限制。
14. THE 聊天图片上传 SHALL 校验文件扩展名、实际 MIME 类型和图片审核结果。

### Requirement 7: SSE 实时提醒与 REST 断线补拉

**User Story:** AS 登录成员, I want 实时收到聊天提醒并在断线后补齐消息, so that 我可以持续获得一致的聊天流。

#### Acceptance Criteria

1. THE 聊天服务 SHALL 为登录成员提供 SSE 事件流。
2. WHEN 新消息持久化成功，THE 聊天服务 SHALL 向目标在线成员发送包含消息 ID、会话类型和会话 ID 的实时事件。
3. WHEN SSE 连接建立，THE 聊天服务 SHALL 返回当前服务端游标。
4. THE SSE 事件流 SHALL 每 25 秒发送一次心跳注释。
5. WHEN 客户端检测到 SSE 断连，THE 客户端 SHALL 使用最后确认的消息游标请求 REST 补拉。
6. WHEN REST 补拉成功，THE 客户端 SHALL 按消息 ID 去重后更新本地消息流和游标。
7. WHEN 补拉数量达到单批上限且仍有后续消息，THE REST 响应 SHALL 返回 `hasMore` 和下一游标。
8. WHEN 客户端同时收到 REST 消息与 SSE 提示，THE 客户端 SHALL 以消息 ID 保证单条展示。
9. WHEN SSE 不可用，THE 客户端 SHALL 保持 REST 历史读取和发送功能并显示离线状态。
10. WHEN SSE 重连成功，THE 客户端 SHALL 在恢复实时状态前完成一次 REST 补拉。
11. THE SSE 响应 SHALL 使用 `text/event-stream` 并禁用代理缓冲和响应缓存。
12. WHEN 用户未读数量发生变化，THE 前端 SHALL 更新聊天入口未读标记。

### Requirement 8: 游标、已读、幂等与发送限流

**User Story:** AS 聊天成员, I want 获得稳定且不重复的消息记录, so that 翻页、重试和已读同步保持一致。

#### Acceptance Criteria

1. THE 历史消息接口 SHALL 使用 `before` 消息游标向前分页。
2. THE 断线补拉接口 SHALL 使用 `after` 消息游标向后读取。
3. THE 历史消息接口 SHALL 将单批数量限制为 1 至 100 条。
4. WHEN 客户端更新已读位置，THE 已读服务 SHALL 仅允许高水位单调增加。
5. WHEN 客户端重复提交相同或更低的已读高水位，THE 已读服务 SHALL 返回当前高水位且不产生额外已读事件。
6. THE 发送接口 SHALL 要求每个请求携带 UUID 格式的客户端幂等 ID。
7. WHEN 同一发送者重复提交相同客户端幂等 ID 和相同请求内容，THE 聊天服务 SHALL 返回首次创建的消息。
8. WHEN 同一发送者使用相同客户端幂等 ID 提交不同请求内容，THE 聊天服务 SHALL 返回冲突错误。
9. THE 数据库 SHALL 对发送者 ID 与客户端幂等 ID 的组合建立唯一约束。
10. WHEN 登录成员在 10 秒窗口内发送超过 10 条聊天消息，THE 聊天服务 SHALL 拒绝后续消息并返回重试等待秒数。
11. WHEN 发送请求被限流，THE 前端 SHALL 保留草稿并显示重试等待秒数。
12. THE 聊天发送事务 SHALL 在消息持久化后返回服务端消息 ID 和创建时间。

### Requirement 9: WordPress 式应用浏览与详情

**User Story:** AS 实例管理员, I want 通过网格、筛选和详情页浏览应用, so that 我可以选择并安装适配站点的官方应用。

#### Acceptance Criteria

1. THE 应用中心 SHALL 以响应式卡片网格展示主题和插件。
2. THE 应用卡片 SHALL 展示图标或封面、名称、摘要、作者、类型、版本和安装状态。
3. THE 应用中心 SHALL 支持按全部、主题、插件、已安装和可更新状态筛选。
4. THE 应用中心 SHALL 支持按名称、摘要和作者关键词搜索。
5. WHEN 管理员打开应用详情，THE 应用中心 SHALL 展示说明、截图、版本历史、兼容范围、权限声明、SHA-256 和安装操作。
6. WHEN 应用版本与当前 Tide 版本兼容，THE 应用详情 SHALL 显示可安装状态。
7. WHEN 应用版本与当前 Tide 版本不兼容，THE 应用详情 SHALL 显示兼容范围并禁用安装操作。
8. THE 应用中心 SHALL 在网格页和详情页提供一致的安装状态。
9. WHEN 远程目录读取失败且存在未过期缓存，THE 应用中心 SHALL 返回缓存目录并显示缓存状态。
10. WHEN 应用目录为空，THE 应用中心 SHALL 保留筛选控件并展示空结果说明。

### Requirement 10: 安全的一键安装与主题运行

**User Story:** AS 实例管理员, I want 一次操作安装官方主题, so that 安装结果立即可选且失败时保留原状态。

#### Acceptance Criteria

1. THE 一键安装接口 SHALL 要求登录管理员具有 `apps.manage` 权限。
2. THE 一键安装 SHALL 仅接受官方 Hub 中状态为已发布且与当前 Tide 版本兼容的应用版本。
3. THE 下载服务 SHALL 要求应用包地址和全部重定向地址使用 HTTPS。
4. THE 安装服务 SHALL 在写入正式目录前计算下载文件的 SHA-256 并匹配 Hub 摘要。
5. THE 安装服务 SHALL 在解压前拒绝绝对路径、父目录引用、路径分隔符混淆和符号链接条目。
6. THE 安装服务 SHALL 对下载大小、解压后总大小、文件数量和单文件大小设置上限。
7. THE 安装服务 SHALL 在同一文件系统内先写入暂存目录再原子切换到正式目录。
8. IF 安装任一步骤失败，THEN THE 安装服务 SHALL 恢复安装前可用版本并返回明确阶段错误。
9. WHEN 主题安装成功，THE 安装服务 SHALL 登记应用标识、版本、安装路径、摘要和安装时间。
10. WHEN 主题安装成功，THE 主题中心 SHALL 在主题列表中显示新主题及版本。
11. THE 主题包 SHALL 使用声明式 JSON 描述标识、名称、版本、设计令牌、布局选项和静态资源。
12. THE 主题运行时 SHALL 仅应用主题清单允许的设计令牌和布局选项。
13. WHEN 已安装主题被启用，THE 前端 SHALL 无需执行远程 JavaScript 即可应用主题。
14. THE 安装服务 SHALL 将安装成功、安装失败、启用和回滚写入操作审计。
15. WHEN 安装结果返回成功，THE 响应 SHALL 包含已安装版本、已登记状态和可用状态。

### Requirement 11: WASM 插件一键运行的必要改造

**User Story:** AS 实例管理员, I want 一键安装并运行官方 WASM 插件, so that 插件可以在受控能力范围内提供功能。

#### Acceptance Criteria

1. THE 插件一键运行能力 SHALL 包含 WASM 模块加载、生命周期管理、资源限制和宿主能力代理。
2. THE WASM 插件清单 SHALL 声明插件标识、版本、入口模块、扩展点和所需宿主权限。
3. THE WASM 运行时 SHALL 仅向插件暴露清单中已声明且属于白名单的宿主 API。
4. THE WASM 运行时 SHALL 将任意文件读写、任意网络访问和任意系统调用排除在宿主能力之外。
5. THE WASM 运行时 SHALL 对单次调用设置执行超时、内存上限、输出大小上限和调用频率上限。
6. WHEN 插件调用未声明的宿主权限，THE WASM 运行时 SHALL 拒绝调用并记录安全审计。
7. WHEN 插件执行超时或耗尽资源，THE WASM 运行时 SHALL 终止本次调用并保持核心论坛请求可用。
8. WHEN WASM 插件安装成功但未通过加载验证，THE 安装服务 SHALL 回滚到安装前版本。
9. WHEN WASM 插件安装并通过加载验证，THE 应用中心 SHALL 显示已安装和已启用状态。
10. THE WASM 插件 SHALL 通过版本化扩展点和序列化数据结构与核心交互。
11. THE 核心论坛 SHALL 继续支持现有编译期 Go 插件注册表。
12. THE 应用中心 SHALL 将远程 JavaScript 排除在主题和插件执行机制之外。
13. WHEN WASM 运行时或白名单宿主 API 尚未完成验收，THE 应用中心 SHALL 将插件一键运行入口保持为不可用状态并展示改造前置说明。

### Requirement 12: 移除暖阳与设置回退

**User Story:** AS 站点管理员, I want 主题目录仅保留受支持主题, so that 历史暖阳设置可以无损回到潮汐主题。

#### Acceptance Criteria

1. THE 内置主题目录 SHALL 移除标识为 `warm` 的暖阳主题。
2. THE 主题管理界面 SHALL 移除暖阳主题入口及其配置表单。
3. WHEN 数据库中的活动主题标识为 `warm`，THE 主题解析服务 SHALL 返回 `tide`。
4. WHEN 数据库中的活动主题标识为 `warm`，THE 设置迁移 SHALL 将活动主题标识更新为 `tide`。
5. WHEN 暖阳旧配置仍存在，THE 主题服务 SHALL 使用潮汐默认配置。
6. WHEN 活动主题回退为潮汐，THE 公共站点配置 SHALL 返回 `tide` 及潮汐设计令牌。
7. THE 暖阳回退迁移 SHALL 保留站点品牌、导航、媒体和其他非暖阳专属设置。
8. THE 暖阳回退测试 SHALL 覆盖活动主题为 `warm`、未知主题标识和空主题标识。

### Requirement 13: 官方论坛插件分发与功能边界

**User Story:** AS Tide 站点管理员, I want 从官方应用中心安装持续新增的插件, so that 我可以按需扩展站点并保持开源核心精简。

#### Acceptance Criteria

1. THE 图片压缩插件、邮件发信模板插件和域名 WHOIS 插件 SHALL 通过官方论坛 Hub 的审核应用包分发。
2. THE 开源核心仓库 SHALL 将上述插件的功能实现、文案、配置和资源保留在官方 Hub 应用包中。
3. THE 开源核心仓库 SHALL 提供版本化扩展点、包校验和受控宿主能力以运行官方插件。
4. WHEN 官方论坛后续新增插件，THE 官方发布流程 SHALL 使用相同的 Hub 上架、审核、摘要校验和客户端安装流程。
5. WHEN 客户端未安装或停用某个官方插件，THE 核心论坛 SHALL 保留该插件之外的完整功能。
6. THE 插件清单 SHALL 声明版本、兼容范围、扩展点、宿主权限和资源限制。
7. THE 官方 Hub SHALL 为每个已发布插件版本提供 HTTPS 下载地址和 SHA-256 摘要。

### Requirement 14: 图片压缩与邮件发信模板插件

**User Story:** AS 站点管理员, I want 配置上传图片压缩和统一邮件模板, so that 我可以降低带宽消耗并统一站点通知样式。

#### Acceptance Criteria

1. WHEN 管理员配置图片压缩插件，THE 插件 SHALL 提供最大宽度、最大高度、JPEG 质量和输出格式设置。
2. WHEN 登录成员上传受支持的 JPEG 或 PNG 图片，THE 图片压缩插件 SHALL 按管理员配置生成压缩后的站内图片。
3. WHEN 输入图片缺少有效图片数据，THE 图片压缩插件 SHALL 返回内容校验错误并保持原上传流程的失败语义。
4. THE 图片压缩插件 SHALL 对解码像素数、输出字节数和处理时间设置服务端上限。
5. THE 邮件发信模板插件 SHALL 提供欢迎邮件、验证邮件、通知邮件和 SMTP 测试邮件的独立主题与正文模板。
6. WHEN 系统发送已配置模板的邮件，THE 邮件发信模板插件 SHALL 替换白名单变量并对变量值执行 HTML 转义。
7. WHEN 模板引用了白名单之外的变量，THE 邮件发信模板插件 SHALL 拒绝保存并指出变量名称。
8. THE 邮件发信模板插件 SHALL 提供使用当前站点示例数据的预览和测试发送操作。
9. THE 邮件模板配置接口 SHALL 要求 `settings.manage` 权限并隐藏 SMTP 密码。

### Requirement 15: 域名 WHOIS 插件与 hu.is 联动

**User Story:** AS 社区读者, I want 点击帖子内域名旁的快捷按钮查询 WHOIS, so that 我可以在 hu.is 查看该域名的公开注册信息。

#### Acceptance Criteria

1. WHEN 帖子或回复正文包含可识别域名，THE 域名 WHOIS 插件 SHALL 在对应链接旁显示 WHOIS 快捷图标按钮。
2. WHEN 读者点击 WHOIS 快捷按钮，THE 前端 SHALL 在新标签页打开 `https://hu.is/whois/{domain}`。
3. THE WHOIS 快捷链接 SHALL 使用经过 IDNA 规范化的小写 ASCII 域名并执行 URL 路径转义。
4. THE WHOIS 快捷链接 SHALL 仅包含域名，排除帖子 URL 的路径、查询参数、片段和用户信息。
5. THE WHOIS 快捷按钮 SHALL 提供域名相关的可访问名称、键盘焦点和 `noopener noreferrer` 新窗口保护。
6. WHEN 插件无法从链接提取有效公共域名，THE 插件 SHALL 省略该链接的 WHOIS 按钮。
7. THE 域名 WHOIS 插件 SHALL 将查询导航交由 hu.is 完成并避免在 Tide 数据库存储 WHOIS 查询历史。
8. THE 帖子域名增强 SHALL 同时适配桌面和移动视口且不遮挡原有链接文字。

### Requirement 16: 性能优化与代码安全审计

**User Story:** AS 站点维护者, I want 可量化的性能检查和安全回归, so that 新功能上线后仍保持低资源消耗和明确的安全边界。

#### Acceptance Criteria

1. THE 发布检查 SHALL 执行 Go 全量测试、`go vet`、前端 TypeScript 检查和生产构建。
2. THE 安全审计 SHALL 覆盖认证、会话、对象级授权、管理权限、上传、重定向、外部请求、模板注入、XSS、SQL 查询和敏感信息泄露。
3. WHEN 审计发现可控风险，THE 实施者 SHALL 添加能够复现风险的回归测试并在部署前验证修复。
4. THE 性能检查 SHALL 覆盖首页、帖子详情、聊天历史、应用目录和上传处理的数据库查询次数与响应体大小。
5. WHEN 接口返回列表，THE 服务 SHALL 使用有界分页并避免按行重复查询关联数据。
6. THE 应用目录和图片处理 SHALL 设置请求超时、响应大小和并发资源上限。
7. THE 发布记录 SHALL 列出审计范围、测试结果、已修复风险和保留风险。
8. WHEN 生产部署完成，THE 发布检查 SHALL 验证健康、登录、阅读、发帖、聊天、上传和应用中心关键路径。

### Requirement 17: 分批交付与更新日志

**User Story:** AS 项目维护者, I want 每个功能批次独立验证、推送和部署, so that 生产变更可追踪且可回滚。

#### Acceptance Criteria

1. THE 实施顺序 SHALL 按安装器、安装教程、聊天、应用中心与主题、官方插件、性能与安全、更新日志组织。
2. WHEN 一个独立功能批次完成，THE 实施者 SHALL 运行该批次测试和全量回归检查。
3. WHEN 一个独立功能批次通过检查，THE 实施者 SHALL 提交并推送该批次变更。
4. WHEN 一个独立功能批次推送成功，THE 实施者 SHALL 部署生产并执行对应烟测。
5. WHEN 生产烟测失败，THE 实施者 SHALL 恢复上一可用生产版本并记录失败阶段。
6. THE 更新日志批次 SHALL 记录安装器、教程、聊天、应用中心、官方插件、WASM 前置改造、暖阳回退及性能安全结果。
7. THE 更新日志批次 SHALL 记录数据库迁移、私有图片访问变化、SSE 代理配置、插件来源和 WASM 权限模型。
8. THE 发布记录 SHALL 包含每批提交标识、部署时间、版本号和生产烟测结果。
9. THE 部署过程 SHALL 在生产替换前备份旧二进制和数据库。
10. THE 部署过程 SHALL 在编译 Go 二进制前完成前端 TypeScript 检查和生产构建。
