# 每日壁纸（tide_daily-wallpaper）

从**站点自己的壁纸库**里每天挑一张图，给前台一个稳定的同源图片地址，附带历史归档与打开计数。
不改内核、不引入第三方图源、不跨站转载，壁纸版权与分发完全由站点自己 uploads 决定。

- 插件 ID：`tide_daily-wallpaper`
- 版本：1.0.0
- 运行时：Tide JS 运行时插件（goja），安装到 `data/plugins/tide_daily-wallpaper/`
- 权限：`config.read`、`config.write`、`kv`、`http.request`、`http.proxy`、`user.read`
- 定时：`schedule.everyMinutes = 60`（跨天才真正出网）

## 它做什么

1. 每 60 分钟被宿主唤醒一次，比对「今天的日期键」；
2. 日期变了才请求 `GET {apiBase}/api/topics?categories=…&sort=latest&size=50`；
3. 从返回的主题里取 `cover`（没有就退回 `rawBody` 里的第一张图），按日期哈希**确定性**选一条；
4. 把结果写进插件 KV（`day:YYYY-MM-DD`、`meta:last`、`hist:index`）；
5. `/img` 只从 KV 里取 URL，交给宿主的 `{proxy:url}` 媒体代理转发——**永不接受客户端传来的 URL**。

确定性哈希的意义：同一天不管谁访问、重启几次、几个实例，选中的都是同一张。

## 安装

```bash
# 1. 打包（仓库自带脚本，校验清单与入口）
./scripts/tide pack plugins/tide_daily-wallpaper     # 或 ./scripts/pack-plugin.sh plugins/tide_daily-wallpaper
# 2. 后台上传：应用中心 → 已安装插件 → 上传 ZIP（需要 apps.manage 权限）
#    安装前会展示权限清单；装完立即启用，无需重启
# 3. 开发改完代码热重载
curl -X POST -b cookie.txt https://your-domain/api/admin/plugins/runtime/tide_daily-wallpaper/reload
```

装完 `apiBase` 是空的：插件照常在线，`/today` 返回 `configured:false`，`/page` 显示配置提示，不报错。

## 配置

配置存在 `plugin.tide_daily-wallpaper.config`，只能通过管理员接口改（`apps.manage`）：

```bash
# 读
curl -b cookie.txt https://your-domain/api/plugins/tide_daily-wallpaper/admin/settings

# 写（只提交要改的键即可，其余沿用当前值）
curl -X PUT -b cookie.txt -H 'Content-Type: application/json' \
  -d '{"apiBase":"https://your-domain","categories":"wallpaper-phone,wallpaper-desktop","timezone":"Asia/Shanghai"}' \
  https://your-domain/api/plugins/tide_daily-wallpaper/admin/settings

# 立即拉一次（调试用，正式靠 schedule）
curl -X POST -b cookie.txt https://your-domain/api/plugins/tide_daily-wallpaper/admin/refresh
```

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `apiBase` | `""` | 站点自己的地址，**必须是 https**（插件出网只走 https）。空表示未配置 |
| `categories` | `wallpaper-phone,wallpaper-desktop` | 取图的版块别名，逗号分隔，最多 8 个 |
| `timezone` | `Asia/Shanghai` | 日期键用的时区；也接受 `+08:00` 这类偏移。见「已知边界」 |
| `fallbackUrl` | `""` | 兜底图 https 地址；上游全挂时 `/img` 用它 |
| `size` | `50` | 单次拉取条数，1–50（宿主 `pageParams` 上限 50） |
| `sort` | `latest` | `latest` / `new` / `hot` |
| `topicPath` | `/t/` | 原帖路径前缀，用于生成 `link` 与页面里的原帖跳转 |
| `keepDays` | `14` | 历史归档保留天数（KV 里按天裁剪） |
| `count` | `true` | 是否记录打开次数 |

`apiBase` 指向的站点必须能返回 `{ok:true,data:{items:[{id,title,cover,…}]}}`——就是 Tide 自己的 `GET /api/topics`。

## 接口

相对挂载在 `/api/plugins/tide_daily-wallpaper/`，公开可读（不需要登录）：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/page` | 页面容器数据（`/p/tide_daily-wallpaper` 渲染），白名单块 |
| GET | `/today` | `{configured,available,date,title,topicId,link,stale,image,…}` |
| GET | `/img[?d=YYYY-MM-DD][&i=0..2]` | 壁纸本体（宿主代理，透传上游 `Content-Type/Length/Range/Cache-Control`） |
| GET | `/history?days=7` | 历史归档（`days` 上限 = `keepDays`） |
| GET | `/status` | 自检：配置、时区偏移、最近一次拉取结果、锁、计数 |
| GET | `/profile` | 「我的」面板（`panels:["profile"]` 自动生效） |
| GET/PUT | `/admin/settings` | 读/写配置，需要 `apps.manage` |
| POST | `/admin/refresh` | 立即拉取一次，需要 `apps.manage` |

`/img` 支持 `i=1,2` 取当天的备选封面（KV 里存了 2 个备选），用来绕开某张图 404。

## 主题接入

**一行 CSS（任意主题，零改动）**——同源、走宿主代理，不受防盗链和跨域影响：

```css
.hero { background-image: url(/api/plugins/tide_daily-wallpaper/img); background-size: cover; }
```

**主题 client 脚本**（`window.TideTheme.mount`，比如 wallflow 那种做法）：

```js
const r = await fetch("/api/plugins/tide_daily-wallpaper/today", { credentials: "same-origin" });
const { data } = await r.json();
if (data.available) hero.style.backgroundImage = `url(${data.image})`;
```

**纯 API**：任何主题、外部聚合器、小程序都直接读 `/today` 与 `/img`，不需要装图片块。

**插件自带页面** `/p/tide_daily-wallpaper`：日期、来源主题、今日/累计打开、原帖入口、历史归档。
页面容器只有 `heading/text/notice/stats/progress/list/table/actions` 八种块，**没有图片块**，所以页面本身只用文字与链接呈现壁纸，真正的图靠上面的 CSS / fetch。

## 失败的五级降级

1. `schedule` 拉取失败 → 保留已有记录，只写 `state:last` 与插件日志，钩子不抛错；
2. `/today` 依次取「今日记录 → `meta:last` → `fallbackUrl`」，永远 200，带 `stale` 标记；
3. `/img` 找不到任何 URL → 返回 JSON `502`（浏览器的 background 只是空着，页面不炸）；
4. `/page` 缺数据 → 打 `notice tone:"warn"`，仍给出「返回首页」；
5. 插件被停用 → 宿主统一 404 JSON，核心论坛照常。

拉取失败后有 **5 分钟冷却**，避免上游挂掉时每个访客都触发一次出网。

## 免费分发与版权

- 本插件 MIT，随便改随便发；除 Tide 自身外无第三方依赖；
- 图源是**站点自己的 uploads**，插件只做选图与转发，不内置任何图床、不抓取外部站点、不转载他人作品；
- 若站点壁纸本身来自第三方，版权与授权由站点自行承担——插件不改变这一点，也不会把图缓存到别处；
- 上游 URL 存在插件 KV 里，代理只在请求时透传，不落盘副本。

## 已知边界

- **出网只走 https**：宿主 `tide.http.request` 只放行公网 https，`apiBase` 填 http 或不带域名的地址会一直取不到数据；内网/回环地址被拨号层直接拦掉（同机自测请用公网域名）。
- **时区是固定偏移**：goja 没有 `Intl`，`timezone` 按内置偏移表或 `±HH:MM` 计算，带夏令时的地区按标准时偏移，跨夏令时那几天日期键可能晚/早一小时；`/status` 里会回显实际偏移与时区是否被识别。
- **计数非原子**：`/img` 命中是 KV 读-改-写，高并发会丢计数，也能被刷；只作展示指标，别拿来做权限或经济判断。
- **页面容器没有图片块**：插件页只能用文字/列表/链接，视觉呈现靠主题 CSS。
- **插件包里的 `assets/` 没有对外路由**：所以本插件不打包图片资源。
- **后台没有通用插件设置表单**：本插件的配置只能走 `/admin/settings` 接口（或直接改 `plugin.tide_daily-wallpaper.config`）。
- 拉取上限：宿主 `size` 封顶 50，响应体 16MB，单次调用超时 12s（manifest 里声明）。

## 排障

| 现象 | 先看哪里 |
| --- | --- |
| `/today` 一直 `configured:false` | 配置没写进去，或 `apiBase` 不是 https |
| `/today` 有 `configured:true` 但 `available:false` | `/status` 的 `lastFetch` 里 `error` 字段 |
| `/img` 返回 502 JSON | 当天没记录且没配 `fallbackUrl`；先 `POST /admin/refresh` |
| 图裂但接口 200 | 上游 `cover` 失效，试 `?i=1` / `?i=2` 换备选 |
| 日志 | 后台「应用中心 → 已安装插件 → 日志」，或 `data/logs/plugins/tide_daily-wallpaper.log` |

## 目录

```
tide_daily-wallpaper/
├── manifest.json   清单：权限、limits、schedule、navigation、panels
├── main.js         唯一入口：handle(req) + onHook("schedule")
└── README.md       本文件
```
