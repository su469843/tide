# 生态入门：写一个 Tide 插件或主题

这份文档面向第一次给 Tide 写扩展的人。目标不是讲完所有 API，而是让你在一小时内做出一个能装、能看、能上架的东西。

> 文档索引：[全部文档](README.md) · [插件契约](PLUGINS.md) · [主题契约](THEMES.md)

## 先选类型

| 你想做的 | 用哪种 | 入口 |
| --- | --- | --- |
| 加功能、加接口、挂钩子、定时任务 | **JS 插件** | `docs/PLUGINS.md` |
| 换配色、排版、背景、卡片布局 | **主题包** | `docs/THEMES.md` |

判断标准很简单：需要服务端逻辑（读写 KV、发 HTTP、拦截发布）就是插件；只是“看起来不一样”就是主题。

## 插件：十分钟路线

```bash
./scripts/tide new plugin my_demo "我的插件"
cd my_demo
# 编辑 manifest.json 与 main.js
./scripts/tide pack .
./scripts/tide check .
```

最小插件只需要两个文件：

```text
my_demo/
  manifest.json   # id、版本、权限、可选 navigation/schedule
  main.js         # handle(req) 处理路由；onHook(name, payload) 处理钩子
```

完整可运行示例：`examples/plugins/tide_hello/`。它演示了一个 JSON 接口、一个页面容器和一个定时计数。

### 权限先声明，再调用

插件能力全部挂在全局 `tide` 上，未声明的权限调用会直接抛错。常用能力：

| 能力 | 权限 | 用途 |
| --- | --- | --- |
| `tide.config.get/save` | `config.read` / `config.write` | 插件配置 |
| `tide.kv.get/set/del` | `kv` | 插件私有键值 |
| `tide.http.request` | `http.request` | 请求公网 https |
| `tide.user()`、`tide.members.*` | `user.read` | 当前用户与成员统计 |
| `tide.grantCoins` | `coins.grant` | 发币（有日额度与审计） |
| `tide.log` | 无 | 写插件日志 |

### 页面与入口

插件页面不用自己做前端：返回声明式块，宿主用当前主题渲染，所以任何主题都能显示。

- 页面：`GET /page` → `{title, description, blocks}`
- 块：`heading` `text` `notice` `stats` `progress` `list` `table` `actions` `image`
- 入口槽位：`header` `home` `quick` `more` `none`

### 调试与发布

- 日志在后台「插件日志」，不要打印用户正文；
- 覆盖上传或 `POST /api/admin/plugins/runtime/{id}/reload` 热重载；
- 上架到应用中心前，在清单里写清版本、最低 Tide 版本与更新说明。

## 主题：十分钟路线

```bash
./scripts/tide new theme my_theme "我的主题"
./scripts/tide pack my_theme
```

主题包最少需要：

```text
my_theme/
  theme.json    # 令牌、圆角、设置项、可选 client 脚本
  theme.css     # 可选补充样式
  preview.jpg   # 预览图，必须
```

只改令牌就能完成大多数“换风格”主题；要让首页变成图片瀑布流或接管详情页，再写 `client.js` 并在 `theme.json` 里声明 `"client": "assets/client.js"`。

边界提醒：

- 主题不能改后台 UI，不能改内核代码，不能改系统版本；
- 主题改动只升自己的 `version`，不跟着系统发版；
- 用 `/theme-preview/<id>` 看效果，不要改生产默认主题。

## 发布到应用中心

1. 注册开发者并等待认证；
2. 创建应用，填写名称、slug、简介、许可证；
3. 上传 ZIP 或填写 HTTPS 下载地址与 SHA-256；
4. 提交审核，通过后出现在目录里。

应用中心只做“目录 + 下载”，不做付费与抽成。商业授权由作者与使用者自行约定。

## 遇到问题

- 先看后台插件日志；
- 对照 `docs/PLUGINS.md` 的能力与钩子表；
- 用 `./scripts/tide check <目录>` 校验包；
- 在论坛「教程」或「讨论」版块发帖，附上清单与日志。

## 参考

- [插件契约](PLUGINS.md)
- [主题契约](THEMES.md)
- [应用中心](APPS.md)
- 示例：`examples/plugins/`、`examples/themes/`
