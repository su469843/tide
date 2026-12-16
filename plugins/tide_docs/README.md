# 文档中心（tide_docs）

把 Markdown 文档发布成可导航的文档区：目录、正文、分组与更新时间。内容存插件私有 KV，页面由宿主用当前主题渲染，任何主题都能显示。

## 安装

```bash
./scripts/tide pack plugins/tide_docs
```

后台上传 ZIP，或：

```bash
./scripts/tide check plugins/tide_docs
```

安装后入口在顶部导航「文档」，页面地址 `/p/tide_docs`。

## 发布文档

管理员通过插件接口整体替换文档数组：

```bash
curl -X PUT -b cookie.txt \
  -H 'Content-Type: application/json' \
  -d '{"docs":[{"slug":"quickstart","title":"快速开始","group":"入门","order":1,"summary":"安装与部署","body":"# 快速开始\n\n..."}]}' \
  https://your-domain/api/plugins/tide_docs/admin/settings
```

每篇文档字段：

| 字段 | 说明 |
| --- | --- |
| `slug` | 地址标识，缺省由标题生成 |
| `title` | 标题，必填 |
| `group` | 分组，默认「文档」 |
| `order` | 组内排序，数字越小越靠前 |
| `summary` | 简介，列表与页面顶部显示 |
| `body` | Markdown 正文，最多 50000 字 |

正文由宿主渲染并做 HTML 过滤，插件不直接下发展示 HTML。

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/page` | 文档首页或 `?slug=` 指定文档页 |
| GET | `/doc?slug=` | 单篇文档 JSON |
| GET | `/list` | 文档目录 |
| GET/PUT | `/admin/settings` | 读取 / 整体替换文档（需 `apps.manage`） |

## 与论坛的关系

论坛负责讨论和反馈，文档中心负责稳定阅读；帖子可以链接文档，文档可以链接反馈帖。需要 Markdown 渲染时使用页面块 `markdown`，宿主统一渲染与过滤。

## 同步仓库文档

`docs/` 下的 8 篇核心文档可以用脚本一次性同步进文档中心，幂等、可重复运行：

```bash
./scripts/docs-sync.sh

# 或复用已有管理员会话
TIDE_BASE_URL=https://bbs.hk0.cc TIDE_COOKIE='tide_sess=<token>' ./scripts/docs-sync.sh
```

脚本会改写文内相对 `.md` 链接为 `/p/tide_docs?slug=...`，并在退出时清理临时会话。
