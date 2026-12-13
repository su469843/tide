# Tide 开发计划（Roadmap）

更新：2026-12-12。按优先级排列，勾选项已完成。

## P0 性能与体验（本迭代）

- [x] 前端代码分包：Vite `manualChunks` 拆分 react/react-router/markdown 等大依赖，消除 523 kB 单包警告。
- [x] 图片懒加载：正文图片、信息流封面与头像统一 `loading="lazy"` 和 `decoding="async"`。
- [x] 图片缩略图：`/uploads/x?w=` 按需生成并缓存，正文 srcset、封面/媒体库/头像按尺寸取图；WebP 编码器暂缺，输出 JPEG。
- [x] 设置页改版：四标签分区导航（桌面侧栏 / 手机宫格），`?tab=` 直达，资料概览与未保存提示。
- [x] 发帖草稿：标题、正文、标签等自动保存到本地，刷新可恢复，发布后清除。
- [x] 三套运行时主题：极光、纸张、墨夜，覆盖明暗两套令牌，验证主题分发与切换链路。
- [x] 后台菜单按使用频率分组（概览 / 内容 / 成员与运营 / 外观与扩展 / 系统），选中态加竖条与图标反色。
- [x] 主题市场基础：主题包支持 `preview` 预览图（512KB，魔数校验）与公开预览接口，后台卡片改成真实截图；支持卸载第三方主题。
- [x] 移动端 PWA：manifest + Service Worker 离线壳（可安装、快速二次打开）。

## P1 安全与稳定性

- [x] 登录/注册/发帖接口限流：基于客户端 IP 的固定窗口限流（登录/注册 10/min，发帖 20/min，回帖 30/min）。
- [x] 登录二次验证（2FA，TOTP）可选开关，含恢复码、登录设备管理与改密吊销。
- [x] 数据库自动备份（cron + 保留策略 + 完整性校验 + 恢复回滚点）与就绪探针（DB/上传目录）。
- [x] 后台备份与恢复入口（SQLite 快照、整包下载、重启生效恢复）与邮件发送记录。
- [x] 定时备份：管理员可设开关、间隔（1–720 小时）与保留份数（1–50），后台任务按上份备份时间判定到期，不用 cron。
- [x] 缓存探测纳入 `/api/readyz`（Redis PING 带超时，故障时降级为 503）。

## P1 内容与搜索

- [x] FTS5 全文搜索（trigram 分词），替代 LIKE 查询，支持中文检索。
- [x] @提及提醒：正文解析并发送站内通知，编辑器内置提及选择器与用户搜索；对外统一显示昵称，不暴露登录用户名。
- [x] 通知系统增强：邮件提醒开关（回复/@/私信，每日上限 10 封）。

## P2 应用中心演进

- [x] 客户端经 Gitea 指针发现最新官方 Hub 地址（`appcenter.json`，6h 缓存 / 5min 重试）。
- [x] 应用中心控制权按构建期隔离：发布、审核、开发者与 Hub 分发代码带 `tidehub` 标签编译，开源 client 构建不含这些符号，改库切 mode 也无效；部署脚本按 `TIDE_EDITION` 构建并校验 `/meta` 的 `edition`。
- [x] 应用版本更新检查：应用目录标记内置插件状态，展示本地版本与可更新提示。
- [x] 插件安装信任链：安装前权限确认、SHA-256 校验、升级备份与一键回滚、插件日志面板。
- [x] 插件定时钩子：`schedule.everyMinutes`（1–10080）由宿主按分钟节拍唤醒，到点才进沙箱，重启不叠加。
- [x] 插件开发闭环：`POST /admin/plugins/runtime/{id}/reload` 热重载、`scripts/pack-plugin.sh` 打包校验、`examples/plugins/heartbeat-ping` 示例、日志落盘 `data/logs/plugins/`。
- [x] 安装入口收敛为本地包导入：主题与插件都只接受管理员上传的 ZIP（主题含预览图与卸载保护），不提供 URL 安装，避免 SSRF 与远端内容替换。
- [x] 开发者脚手架：`scripts/tide new plugin|theme` 一键生成可运行骨架，`scripts/tide pack|check` 复用官方打包校验；接入 PLUGINS/THEMES 文档。
- [x] 插件页面容器：`/p/:id` + 声明式区块协议，插件无需改前端即可提供页面。
- [x] 个人主页面板：`panels: ["profile"]` + `/profile` 区块，等级等个人信息并入「我的」。
- [x] 插件入口槽位：`navigation.slot` 与 `/more` 聚合页，避免插件挤占顶部导航。
- [ ] 从应用中心下载插件包后导入安装（需要先解决 Hub 登录态与包摘要展示）。
- [ ] 主题市场列表页：远程目录（缩略图、下载量、更新时间）与 SHA-256，管理员下载后导入安装；不做服务端直接拉取，依赖 Hub 提供 index.json。
- [x] 开发者中心体验：审核进度站内信（认证/应用/版本审核结果）、我的应用展示下载量与已发布版本、上架时间。
- [ ] 备份外发插件：把最新快照推到对象存储 / 邮箱等站外位置。**不做进内核**——前置是先给插件加受限的 `backup.list` / `backup.read` 宿主能力（仅 `apps.manage`、写审计、只读不可删），再由插件编排 `tide.http.request` 上传。

## P2 运维与文档

- [x] 结构化请求日志（耗时、状态码、响应字节、IP）与慢请求告警，支持 `TIDE_LOG_LEVEL` 调整级别。
- [x] 部署脚本固化（备份→上传→重启→版本核对，失败自动回滚）。
- [x] 版本化迁移：`schema_migrations` + 有序迁移列表，启动只跑未应用版本，失败可重试；`AutoMigrate` 仅负责建表加列。
- [x] 持续集成：`.gitea/workflows/ci.yml` 在前端构建后跑 gofmt、tests 与 `tsc -b`，与 `make check` 同源。
- [x] 路由清单自动生成与文档对账：`make api-routes` 产出 `docs/API_ROUTES.md`，测试校验其与真实路由一致、`docs/API.md` 引用的路径都存在；比手写 OpenAPI 更轻，仍是接口真值。
- [x] 插件契约简化：取消 `apiVersion` 分代与弃用机制，改为单一稳定接口（只增不改），与 Typecho 模型一致。
- [x] 事件钩子与受控发币：`user.registered` / `post.after_create` / `checkin.after` + `tide.grantCoins`（额度、审计），配套「新人礼包」示例。
- [x] 行为验证体验与抗滥用：挑战/校验限流、倒计时、过期刷新、失败换图与移动端适配。
- [ ] 完整 OpenAPI 3.1 描述（请求/响应 schema，可导入 Apifox/Postman）；届时以 `docs/API_ROUTES.md` 的路径集合为底。
