# Hello 示例（tide_hello）

最小可运行插件，演示三件事：

- 一个 JSON 接口：`GET /api/plugins/tide_hello/ping`
- 一个页面容器：`GET /api/plugins/tide_hello/page`（`/p/tide_hello`）
- 一个定时钩子：`schedule` 每小时累计一次计数

## 安装

```bash
./scripts/tide pack examples/plugins/tide_hello
```

后台上传 ZIP，或本地开发：

```bash
./scripts/tide check examples/plugins/tide_hello
```

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/plugins/tide_hello/ping` | 返回宿主版本、登录状态与配置里的问候语 |
| GET | `/api/plugins/tide_hello/count` | 读取 KV 计数 |
| GET | `/api/plugins/tide_hello/page` | 页面容器块 |

配置项 `greeting` 写在插件配置 JSON 中，未配置时使用默认值。

## 权限

`config.read`、`kv`、`user.read`。没有这些权限调用对应 `tide.*` 会直接抛错。

## 下一步

把它复制成你自己的插件，改 `id`、`manifest.json` 与 `main.js` 即可。
