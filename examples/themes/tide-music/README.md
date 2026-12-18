# 潮汐音乐（tide-music）

Tide 的音乐站主题shadcn/Tailwind 风格的音乐社区站：社区动态流、歌曲/文章版块区分、歌单、底部播放器、曲目详情与评论。

- 版本：0.2.13
- 入口：`/`、`/c/:slug`、`/t/:id`
- 数据：复用 Tide 现有 `/api/topics`、`/api/categories`、`/api/topics/:id` 与评论接口，不改后端
- 音频来源：帖子 HTML 里的 `.tide-media-music[data-src]` 或 `<audio>` 标签
- 其他路由（登录、设置、个人主页等）暂时回退 Tide 原生页面

开发约定：只有收到明确命令时才给新增版块加分类图标。

主题设置：`music-categories`（音乐版块，categories 类型，默认 `music`）；勾选的版块按歌曲/歌单显示，其余版块按文章显示。

UI 技术参考 bot.bbs.lc：React + React Router + Tailwind CSS v4 + shadcn/Radix UI + Lucide React v0.469.0；本主题的界面图标全部为 Lucide 内联 SVG，不使用 emoji 字符图标。
