# User Instruction Memory

This file records user instructions, preferences, and teachings for reference in future interactions.

## Entries

### User Instruction Entry

- Date: 2026-12-05
- Context: 当前协作对话
- Instructions:
  - 回复使用中文。

- Date: 2026-11-30
- Context: 部署演示站与持续迭代过程中
- Instructions:
  - 每次交付演示站前必须编译前端：在 `webui` 执行 `npx tsc -b && npm run build`，确认 `webui/dist` 已更新后再编译 Go 或部署。
  - 所有编译、构建任务放入受管理的后台终端执行，并设置合理的内存与 CPU 上限，避免本机资源失控。

- Date: 2026-12-04
- Context: 安装器、教程、聊天、应用中心与主题调整迭代
- Instructions:
  - 每完成一个需求或独立功能批次后，直接提交、推送并部署到生产，无需另行等待 Git 操作确认。

- Date: 2026-12-06
- Context: 讨论通知/群聊/私信聚合与插件架构方向
- Instructions:
  - 插件统一走内置 goja JS 引擎：作者提交单个 ZIP（manifest.json + main.js），后台热安装，保留 apiVersion 兼容契约；旧编译式插件运行时已移除。

- Date: 2026-12-08
- Context: 应用中心与插件安装边界
- Instructions:
  - 「应用中心」名称与边界固定：负责发布、审核、推荐与分发的能力只属于官方 Hub；自建实例保持只读，调用相关接口返回 403。
  - 后台入口固定为「应用中心」一个：已安装插件作为其内部页签，开源版与官方版入口结构完全一致，不再新增独立插件入口；官方版仅在应用中心内多出发布审核与分发设置。
  - 本地 ZIP 插件安装、启停与卸载统一放在「应用中心 → 已安装插件」，Hub 与自建实例通用；科研版不具备分发权，由官方下发并对接官方应用中心。

### Project Knowledge Entry

- Date: 2026-12-02
- Context: Discovered by Agent while deploying Tide 0.9.4 to production
- Category: Operations & Deployment
- Instructions:
  - 生产：`root@103.236.84.161` SSH 端口 `911`，`ssh`/`scp` 均需 `sshpass -f /tmp/.gdy_pass`。
  - 进程由 pm2 管理，进程名 `tide`，监听 `3910`；二进制 `/opt/tide/tide`，数据库 `/opt/tide/data/tide.db`，站点 `https://bbs.hk0.cc`。
  - 发布流程：备份旧二进制与数据库 -> scp 新包到 `/opt/tide/tide.new` -> `mv` 覆盖 -> `pm2 restart tide` -> 验证 `/api/site` 版本与关键接口。
  - 官方站需为应用中心 Hub 模式，配置项 `plugin.app-center.config` 使用 `{"mode":"hub","hubUrl":"https://bbs.hk0.cc","cacheMinutes":10}`；`settings` 表仅 `key`/`value` 两列。
  - 插件引擎只保留 JS 运行时（goja），后续插件一律按 JS 引擎开发，不再新增编译期 Go 插件或其它运行时；「已安装插件」只列 JS 插件。
  - 图片压缩、邮件模板、WHOIS、音乐搜索已改为 `plugins/tide_*` 运行时 JS 插件（0.13.4 起），构建不再需要 `-tags official`；`go:embed` 会首启释放到 `data/plugins/`（已存在不覆盖），也可手动复制或上传 ZIP。
  - 本机到 Gitea 的 SSH 22/443 被封，HTTPS 匿名只读；推送须在生产服务器执行：本机 `git bundle create` 后 scp 到服务器，在其 `/tmp/bbs_push_*` 克隆中 fetch bundle，再用 `GIT_SSH_COMMAND` 指定 `/root/.ssh/liuhe_deploy`、远端名 `gitea` 推送 main。

### Pending / Deferred

- Date: 2026-12-09
- Context: 付费插件加密需求讨论
- Instructions:
  - 付费插件加密功能**暂缓不做**，用户指示先处理其他事项。若日后重启：goja 执行 JS 必然内存明文，静态加密只能挡备份泄露/随手转发，真正防二次转发需「实例绑定许可证」方案（中心托管密钥、按实例签发并验签、客户端安装/加载时解密）。届时需确认范围再动，涉及 DB 迁移与密码学，禁止半成品上线。
