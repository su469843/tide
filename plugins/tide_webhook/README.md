# 事件推送（tide_webhook）

把论坛事件推送到外部 Webhook，支持 Telegram、Discord、企业微信、钉钉、飞书和通用 JSON。

## 事件

| 钩子 | 触发 | 推送内容 |
| --- | --- | --- |
| `topic.after_create` | 发帖成功后 | 标题、作者、版块、链接 |
| `post.after_create` | 回复成功后 | 主题楼层、回复者、链接 |
| `user.registered` | 新成员注册后 | 成员昵称与 ID |
| `checkin.after` | 签到成功后 | 成员、连续天数、积分 |

推送在事件产生时同步执行；超时或失败只写入插件日志，不会阻断发帖、回复、注册与签到。

## 安装与配置

```bash
./scripts/tide pack plugins/tide_webhook
```

后台插件安装 ZIP 后，在应用中心详情页或后台设置中打开「设置」：

| 字段 | 说明 |
| --- | --- |
| `enabled` | 启用推送 |
| `format` | `generic` / `telegram` / `discord` / `wecom` / `dingtalk` / `feishu` |
| `url` | Webhook 地址，只允许 HTTPS；Telegram 填 `sendMessage` 接口地址（含 bot token） |
| `chatId` | Telegram 的 `chat_id` |
| `siteUrl` | 站点地址，用于拼出帖子链接 |
| `events` | `{topic, post, user, checkin}` 四个开关 |

也可直接调用接口（管理员 `apps.manage`）：

```bash
GET  /api/plugins/tide_webhook/admin/settings
PUT  /api/plugins/tide_webhook/admin/settings
POST /api/plugins/tide_webhook/admin/test
```

## 格式说明

- `generic`：`{event, text, data, at}`
- `telegram`：`{chat_id, text, disable_web_page_preview}`
- `discord`：`{content}`
- `wecom` / `dingtalk`：`{msgtype:"text", text:{content}}`
- `feishu`：`{msg_type:"text", content:{text}}`

## 限制

- 只接受 HTTPS 地址，宿主会在拨号前拦截内网地址；
- 单次推送超时 5 秒（插件 `limits.timeoutMs`）；
- 最近一次投递结果写入 KV，可在 `/p/tide_webhook` 查看。

## 权限

`config.read`、`config.write`、`http.request`、`kv`、`user.read`。
