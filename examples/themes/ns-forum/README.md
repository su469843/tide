# NS 社区风（ns-forum）

1:1 复刻 NodeSeek 论坛前台外观的主题：固定顶栏、网格底纹、1080 版心、左右侧栏、帖子流行与主题详情页。

## 实现方式

- `theme.json` 定义 NodeSeek 明暗令牌；
- `assets/client-1.0.0.js` 在启用/预览该主题时接管前台路由（首页、分类页、搜索、主题详情），按 NodeSeek 的 DOM 与 CSS 结构渲染；
- `client` 脚本包含 NodeSeek 的样式与 SVG 图标，仅在主题生效时加载；
- 不修改内核、API、数据库与后台；登录、发帖等其它页面由 Tide 原有功能提供。

## 覆盖页面

- 首页 / 分类列表 / 搜索：顶栏、左侧版块栏、右侧欢迎与快捷入口、排序切换、分页、热帖轮播；
- 主题详情：标题、楼层、正文、评论、点赞/收藏、登录提示或回复框；
- 明暗切换、移动端顶栏与分类导航。

## 使用

```bash
./scripts/tide pack examples/themes/ns-forum
```

预览：`/theme-preview/ns-forum`（生产默认仍是 Tide）。
