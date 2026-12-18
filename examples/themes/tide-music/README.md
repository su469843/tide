# 潮汐音乐（tide-music）

Tide 的音乐站主题首版：暗色沉浸布局，歌单与曲目列表，底部播放器，曲目详情与评论。

- 版本：0.1.0
- 入口：`/`、`/c/:slug`、`/t/:id`
- 数据：复用 Tide 现有 `/api/topics`、`/api/categories`、`/api/topics/:id` 与评论接口，不改后端
- 音频来源：帖子 HTML 里的 `.tide-media-music[data-src]` 或 `<audio>` 标签
- 其他路由（登录、设置、个人主页等）暂时回退 Tide 原生页面

开发约定：只有收到明确命令时才给新增版块加分类图标。
