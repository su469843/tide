# 定时心跳推送（示例插件）

最小的 `schedule` 钩子示例：每 30 分钟向一个 Webhook 推送站点版本与时间。

## 目录结构

```
heartbeat-ping/
├── manifest.json   插件清单：id、权限、定时间隔、调用上限
├── main.js         入口脚本，导出一个 onHook 函数
└── README.md
```

## 关键点

- `manifest.json` 里的 `schedule.everyMinutes` 声明间隔（1–10080 分钟）。宿主每分钟检查一次，到点才进沙箱执行 `onHook("schedule", payload)`。
- `payload` 是 JSON 字符串：`{ at: "2026-12-12T10:00:00+08:00", intervalMinutes: 30 }`。
- 权限只声明真正用到的 `config.read` 与 `http.request`；`tide.http.request` 只允许公网 HTTPS，最多 3 跳重定向，响应上限 16MB。
- 插件重启后从「现在 + 间隔」重新计时，不会在重启瞬间把所有定时任务一起触发。
- 执行超时由 `limits.timeoutMs` 控制（默认 2000ms，上限 15000ms）。超时会被宿主中断并记一条 `504`。

## 打包与安装

```bash
./scripts/pack-plugin.sh examples/plugins/heartbeat-ping
# 输出 dist/heartbeat-ping.zip 与它的 sha256
```

后台「应用中心 → 插件 → 安装 ZIP」，选择上一步的 zip；安装前会展示权限清单，确认后才落盘。

## 本地改完怎么调试

在服务器上直接改 `data/plugins/tide_heartbeat-ping/main.js` 后，调用重载接口即可生效，不必重新打包：

```bash
POST /api/admin/plugins/runtime/tide_heartbeat-ping/reload
```

后台插件列表里的「日志」能看到每次调用的耗时与错误，完整日志落在 `data/plugins/logs/tide_heartbeat-ping.log`（单文件 1MB 后滚动）。
