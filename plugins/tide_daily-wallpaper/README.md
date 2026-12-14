# 每日壁纸（tide_daily-wallpaper）

定时抓取 **Bing 每日壁纸**，提供同源图片代理、历史归档与打开计数。不改内核，任意主题可用。

- 插件 ID：`tide_daily-wallpaper`
- 版本：2.0.0
- 权限：`config.read`、`config.write`、`kv`、`http.request`、`http.proxy`、`user.read`
- 定时：`schedule.everyMinutes = 60`，跨天才真正请求 Bing

> 图片版权归 Bing 及原作者。公开站点使用前请确认授权；不接受外部图源时配置 `fallbackUrl` 指向自有素材。

## 工作方式

1. 每 60 分钟检查日期；日期未变直接返回缓存。
2. 日期变化后请求 `https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=8&mkt=zh-CN`。
3. 优先取 `startdate` 等于今天的图，找不到取第一张。
4. 写入插件 KV：`day:YYYY-MM-DD`、`meta:last`、`hist:index`。
5. `/img` 只从 KV 取图，交给宿主 `{proxy:url}` 代理；**不接受客户端传 URL**。

## 安装

```bash
./scripts/tide pack plugins/tide_daily-wallpaper
# 后台上传 ZIP：应用中心 → 已安装插件 → 上传
```

安装后即可用，无需配置。

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/page` | `/p/tide_daily-wallpaper` 的页面块 |
| GET | `/today` | 今日壁纸元数据 |
| GET | `/img[?d=YYYY-MM-DD]` | 同源图片代理 |
| GET | `/history?days=7` | 归档 |
| GET | `/status` | 最近拉取状态 |
| GET | `/profile` | 「我的」面板 |
| GET/PUT | `/admin/settings` | 管理员配置 |

## 配置

```bash
curl -X PUT -b cookie.txt \
  -H 'Content-Type: application/json' \
  -d '{"mkt":"zh-CN","idx":0,"n":8,"timezone":"Asia/Shanghai","keepDays":14}' \
  https://your-domain/api/plugins/tide_daily-wallpaper/admin/settings
```

| 项 | 默认 | 说明 |
| --- | --- | --- |
| `mkt` | `zh-CN` | Bing 市场 |
| `idx` | `0` | 0 为今天，最大 7 |
| `n` | `8` | 返回张数，1–8 |
| `timezone` | `Asia/Shanghai` | 日期键时区 |
| `fallbackUrl` | 空 | Bing 失败时的自有兜底图 |
| `keepDays` | `14` | 归档天数 |
| `count` | `true` | 是否统计打开次数 |

## 主题接入

任何主题都可以直接引用同源地址：

```css
background-image: url("/api/plugins/tide_daily-wallpaper/img");
```

或主题 client 脚本：

```js
const today = await fetch("/api/plugins/tide_daily-wallpaper/today").then(r => r.json())
```

## 已知边界

- 计数是 KV 读改写，非原子，只作指标，不可用于经济或权限判断。
- 插件路由无宿主管限流，`/img` 可能被刷；需要时在 Nginx 加 limit_req。
- 页面容器没有图片块，`/p` 页只显示文字、统计与归档列表。
- Bing 接口调整或风控时，`/today` 会回退到 `meta:last` 或 `fallbackUrl`。
