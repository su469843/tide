# 潮汐音乐（tide-music）

Tide 的音乐站主题（shadcn/Tailwind 风格）：社区动态流、歌曲/文章版块区分、歌单、底部播放器、曲目详情、歌词与评论。

- 版本：0.2.20
- 入口：`/`、`/c/:slug`、`/t/:id`、`/new`、`/login`、`/u/:id`
- 数据：复用 Tide 现有 `/api/topics`、`/api/categories`、`/api/topics/:id` 与评论接口，不改后端
- 音频来源：支持帖子 HTML 里的 `.tide-media-music[data-src]`、`<audio>` 标签，以及 `.tide-media-music[data-platform][data-id]` 平台歌曲块（需配套音乐插件解析）
- 其他路由（登录、设置、个人主页等）暂时回退 Tide 原生页面

开发约定：只有收到明确命令时才给新增版块加分类图标。

主题设置：`music-categories`（音乐版块，categories 类型，默认 `music`）；勾选的版块按歌曲/歌单显示，其余版块按文章显示。另有配色设置（浅色/深色主色、强调色、背景色）和 `download-media`（解析后把封面与音频缓存到浏览器本地媒体库，关闭后仅在线播放）。

## 配套音乐插件（推荐）

- 推荐安装应用中心里的「音乐搜索」（`tide_music_search`）插件，用于解析 QQ 音乐、网易云、酷我、酷狗、咪咕、汽水音乐等音源；插件同时提供封面和音频同源代理。
- **不安装插件也可以正常使用**：可直接上传本地音频文件，主题播放器会直接播放站内上传的音频。
- 发布歌曲时，正文填写歌曲介绍；歌词单独填入「歌词（LRC 格式）」输入框，支持 `[00:12.00]歌词` 格式并独立保存；未填歌词时优先使用音乐插件返回的歌词。
- `download-media` 开启时，主题会缓存封面和音频到浏览器本地媒体库；关闭后仅在线播放。本地缓存不会自动过期，需要清理时可在浏览器站点存储中删除。

UI 技术参考 bot.bbs.lc：React + React Router + Tailwind CSS v4 + shadcn/Radix UI + Lucide React v0.469.0；本主题的界面图标全部为 Lucide 内联 SVG，不使用 emoji 字符图标。
