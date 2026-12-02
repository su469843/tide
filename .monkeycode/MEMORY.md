# User Instruction Memory

This file records user instructions, preferences, and teachings for reference in future interactions.

## Entries

### User Instruction Entry

- Date: 2026-11-30
- Context: 部署演示站与持续迭代过程中
- Instructions:
  - 每次交付演示站前必须编译前端：在 `webui` 执行 `npx tsc -b && npm run build`，确认 `webui/dist` 已更新后再编译 Go 或部署。
  - 所有编译、构建任务放入受管理的后台终端执行，并设置合理的内存与 CPU 上限，避免本机资源失控。

### Project Knowledge Entry

- Date: 2026-12-02
- Context: Discovered by Agent while deploying Tide 0.9.4 to production
- Category: Operations & Deployment
- Instructions:
  - 生产：`root@103.236.84.161` SSH 端口 `911`，`ssh`/`scp` 均需 `sshpass -f /tmp/.gdy_pass`。
  - 进程由 pm2 管理，进程名 `tide`，监听 `3910`；二进制 `/opt/tide/tide`，数据库 `/opt/tide/data/tide.db`，站点 `https://bbs.hk0.cc`。
  - 发布流程：备份旧二进制与数据库 -> scp 新包到 `/opt/tide/tide.new` -> `mv` 覆盖 -> `pm2 restart tide` -> 验证 `/api/site` 版本与关键接口。
  - 官方站需为应用中心 Hub 模式，配置项 `plugin.app-center.config` 使用 `{"mode":"hub","hubUrl":"https://bbs.hk0.cc","cacheMinutes":10}`；`settings` 表仅 `key`/`value` 两列。
  - Gitea `https://gitea.com/xkd/bbs.git` HTTPS 凭据当前仅可读（fetch/ls-remote 正常），push 报 `Failed to authenticate user`；SSH 22/443 均被关闭。