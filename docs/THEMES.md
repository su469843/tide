# 主题与设计令牌

界面采用极简的黑白阅读流：纯白／纯黑底、发丝线分隔、单列 720px 版心、顶部 60px 固定导航、移动端底部 dock。视觉语言参考了开源主题 [naigoucn/bang](https://github.com/naigoucn/bang)，并在 shadcn/ui 组件体系上实现。

所有颜色、圆角、字体通过 CSS 变量集中管理，组件只使用语义化工具类。

主题分两类：

- **内置主题**：编译进二进制，位于 `internal/theme/builtins.go`，目前有 `tide`。
- **主题包**：运行时可装载，放在 `data/themes/<id>/`，由后台「主题外观」在线预览、启用与上传安装，**无需重新编译**。

## 主题预览（不影响生产）

默认首页始终使用全站启用的主题。开发或体验其它主题时，用预览地址，不需要切换生产主题：

```text
/theme-preview/wallflow            # 预览首页
/theme-preview/wallflow/t/159      # 预览指定详情页
```

也可以直接使用 `/?theme=wallflow`、`/t/159?theme=wallflow`。

预览只改变当前请求的 `activeTheme` 响应：不写 `site.active_theme`，不影响其他访客，主题配置使用主题包默认值。预览地址返回 `Cache-Control: no-store`，不会污染站点缓存。

## 令牌位置

主题令牌由 `/api/site` 下发并经 `AppContext` 写入根元素；`webui/src/index.css` 提供无主题时的默认令牌与安全回退：

```css
:root {
  --radius: 0.75rem;          /* 12px */
  --background: #ffffff;
  --foreground: #000000;
  --card: #ffffff;
  --primary: #000000;
  --primary-foreground: #ffffff;
  --secondary: #f5f5f5;
  --muted: #f5f5f5;
  --muted-foreground: #666666;
  --border: #e5e5e5;
  --ring: #000000;
  --coral: #e5484d;           /* 点赞强调色 */
}

.dark {
  --background: #000000;
  --foreground: #ffffff;
  --card: #000000;
  --secondary: #111111;
  --muted: #111111;
  --muted-foreground: #a3a3a3;
  --border: #333333;
  --primary: #ffffff;
  --primary-foreground: #000000;
  --coral: #ff5c6c;
}
```

主题可以在 `theme.json` 里声明 `settings`，后台会按 schema 渲染表单并把值写成 `--theme-<key>` CSS 变量：

```json
{
  "settings": [
    { "key": "columns", "label": "桌面列数", "type": "number", "default": 2, "min": 1, "max": 3 },
    { "key": "gap", "label": "卡片间距", "type": "number", "default": 12, "min": 8, "max": 28 },
    { "key": "show-cover", "label": "显示封面", "type": "switch", "default": true },
    { "key": "tone", "label": "色调", "type": "color", "default": "#aabbcc" },
    { "key": "categories", "label": "限定版块", "type": "categories", "default": "" },
    { "key": "layout", "label": "布局", "type": "select", "default": "flow",
      "options": [{ "value": "flow", "label": "瀑布流" }, { "value": "list", "label": "单列" }] }
  ]
}
```

- 取值由宿主校验并 clamp；未知 key 与非法值不会进入前端；
- 前端把已校验的配置写成 `--theme-<key>`，主题 CSS 直接 `var(--theme-gap, 12)`；
- 后台主题卡片自动生成字段，不需要为新主题改前端；
- 最多 16 项，数字范围、文本长度与颜色格式都有上限。

### 主题前端脚本

主题可在 `theme.json` 声明 `client`，指向 `assets/` 下的 `.js`（≤256KB）：

```json
{ "client": "assets/client.js" }
```

启用主题时系统加载该脚本（`/api/themes/<id>/asset/<name>.js`），脚本导出：

```js
window.TideTheme = {
  mount(ctx) {},   // 每次进入前台路由调用；ctx = { themeId, config, pathname }
  unmount() {},    // 离开路由或切换主题时调用
}
```

限制：

- 只在启用的主题下加载，`/admin` 不加载；
- 脚本只能操作前台 DOM，系统不提供管理态数据；
- 主题脚本按管理员安装的代码处理，等同于主题 CSS 的信任级别；
- 适合做无限滚动、灯箱、骨架屏等交互，不要把业务逻辑塞回内核。

`@theme inline` 把变量映射为 Tailwind 工具类，例如 `bg-background`、`text-muted-foreground`、`border-border`、`bg-primary`。组件中只使用语义类、不写死色值，主题切换才能整体生效。

主题包可以附带 `assets/` 目录（壁纸、纹理、字体），通过公开接口 `GET /api/themes/{id}/asset/{path}` 访问，例如 `url("/api/themes/wallflow/asset/wall-light.svg")`。只允许 png/jpg/webp/svg/woff/woff2/ttf，单文件不超过 8MB，路由会拒绝目录穿越。

首页列表与卡片提供稳定的 CSS 钩子：`.feed-list` 与 `.feed-card`，主题可以用 `columns` 做瀑布流，不需要改 DOM。根元素带 `data-theme="<id>"`，便于把样式限定在当前主题：

```css
html[data-theme="wallflow"] .feed-list {
  columns: 2;
  column-gap: 12px;
}
html[data-theme="wallflow"] .feed-card {
  break-inside: avoid;
}
```

主题包可选附带一份 `theme.css`，仅在启用该主题时注入到页面 `<head>`，用于令牌覆盖不到的细节（字体、背景纹理、选区颜色等）。

## 排版与节奏

| 项目 | 取值 |
| --- | --- |
| 正文 | 15px / 行高 1.75 |
| 标题 | 26px / 600 / 字距 -0.015em |
| 信息流标题 | 17px / 600 / 行高 1.5 |
| 元信息 | 12–13px / `--muted-foreground` |
| 版心 | `max-w-[720px]` 居中 |
| 区块间距 | 24–32px，列表项 20px |
| 圆角 | 输入框与面板 8–12px |

## 布局骨架

| 文件 | 作用 |
| --- | --- |
| `components/Layout.tsx` | 60px 固定顶栏、搜索弹层、主题切换、用户菜单、移动端底部 dock、页脚 |
| `components/TopicCard.tsx` | 信息流条目：版块、作者、时间、标题、摘要、互动计数 |
| `components/Markdown.tsx` | 渲染后端返回的 `bodyHtml`，样式由 `.markdown-body` 控制 |
| `components/Empty.tsx` | 空状态：虚线边框、居中文案与操作按钮 |
| `index.css` 的 `@layer components` | `.markdown-body`、`.glass`、`.feed-item`、`.animate-rise` |

断点：`md`（768px）以上显示完整顶栏与页脚，以下显示玻璃质感的底部 dock；版心在移动端保持单列，仅收窄边距。

## 暗色模式

- `html` 上的 `dark` 类触发 `@custom-variant dark`。
- `AppContext` 把用户选择写入 `localStorage["tide-theme"]`，无记录时跟随系统 `prefers-color-scheme`。
- 主题为 `light` 与 `dark` 各提供一套完整令牌，切换时整站同步。
- 新增组件优先使用语义类，其次才用 `dark:` 变体。

## 主题包格式（推荐）

一个主题包就是一个目录（或一个 zip），最小结构：

```
aurora/
├── theme.json     # 必需
└── theme.css      # 可选，字段 css 指向它
```

`theme.json` 示例（完整可运行版本见仓库 `examples/themes/aurora/`）：

```json
{
  "schemaVersion": 1,
  "id": "aurora",
  "name": "极光",
  "version": "1.0.0",
  "author": "your-name",
  "homepage": "https://example.com/aurora",
  "license": "MIT",
  "description": "低饱和蓝紫的极光配色，夜间阅读护眼。",
  "radius": "0.9rem",
  "tokens": {
    "light": { "background": "#f7fbff", "primary": "#3a6ea5" },
    "dark": { "background": "#0c1220", "primary": "#7fb0e0" }
  },
  "preview": "preview.png",
  "css": "theme.css"
}
```

### 字段说明

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `id` | 是 | 2–32 位小写字母、数字、`-` 或 `_`，大小写会被归一化为小写；不能与内置主题 `tide` 重名 |
| `name` | 是 | 展示名称，最长 64 字 |
| `description` | 否 | 一句话介绍，最长 500 字 |
| `version` / `author` / `homepage` / `license` | 否 | 展示与溯源信息 |
| `tokens.light` / `tokens.dark` | 否 | 只需覆盖想改的令牌，缺省项自动回退到 `tide` |
| `radius` 或 `defaults.radius` | 否 | 默认圆角，仅接受 `0` 或带 `px/rem/em` 的数值，默认 `0.75rem` |
| `css` | 否 | 指向包内样式文件的相对路径，文件不超过 256KB |
| `preview` | 否 | 指向包内预览图的相对路径，仅 `png`/`jpeg`/`webp`，不超过 512KB；缺省时后台卡片回退到色块缩略图 |

### 可覆盖的语义令牌

`background`、`foreground`、`card`、`card-foreground`、`popover`、`popover-foreground`、`primary`、`primary-foreground`、`secondary`、`secondary-foreground`、`muted`、`muted-foreground`、`accent`、`accent-foreground`、`destructive`、`destructive-foreground`、`border`、`input`、`ring`、`coral`、`surface`。

列表之外的令牌名会被忽略；单个值超过 96 字符或包含 `; { } < > \`、`url(`、`expression(`、`javascript:` 时会被丢弃并回退到默认值。`theme.css` 内禁止 `<script`、`javascript:`、`expression(` 与 `@import`。

## 安装与启用主题包

三种方式任选：

1. **后台上传（最省事）**：进入后台「主题外观」，点「上传主题包」选择 zip。zip 可直接把 `theme.json` 放在根目录，也可包一层同名文件夹，系统会自动剥离。安装后立即出现在列表，点「启用」即可。
2. **手工放入**：把主题目录复制到 `data/themes/<id>/`，进入后台点「重新扫描」。
3. **开发时**：把 `examples/themes/aurora` 复制到 `data/themes/aurora`，改完 `theme.json`／`theme.css` 后在后台点「重新扫描」即可热更新，无需重启。

> 不提供「填链接安装」：服务端代为访问外部地址会引入 SSRF 面，且远端内容可能在你确认预览后、真正下载前被替换。主题包请先下载到本机，核对来源与 SHA-256 再上传；上传入口本身会做清单、路径与文件魔数校验，不执行任何脚本。

预览图通过公开接口 `GET /api/themes/{id}/preview` 提供，带 `Cache-Control: public, max-age=86400`；接口只读 `theme.json` 里声明的那一个文件，路径经过两次目录越界校验。

卸载第三方主题用卡片右上角的「卸载」（`DELETE /api/admin/themes/{id}`）：内置主题与当前启用中的主题会被拒绝，避免站点被无声打回默认外观。

打包交付：

```bash
./scripts/tide new theme my-theme "我的主题"   # 生成 theme.json + theme.css + README 骨架
./scripts/pack-theme.sh examples/themes/aurora /tmp/out
# 产物：/tmp/out/tide_theme_aurora.zip + SHA-256
```

`./scripts/tide pack <目录>` 与 `./scripts/pack-theme.sh` 等价（前者自动识别插件/主题），都会校验 id、名称、圆角、明暗两套令牌的取值、`css` 与 `preview` 指向的文件是否存在、预览图魔数与体积，然后在主题目录内打包（不带父目录）。

启用后，`/api/site` 的 `activeTheme` 会下发该主题的令牌、配置与可选样式；前端自动切换并注入 `theme.css`。单个主题包校验失败只会被跳过并在后台提示，不影响其它主题与站点运行。

## 新增内置主题

内置主题适合随版本一起分发的官方配色，需要重新编译：

1. 在 `internal/theme/builtins.go` 的 `builtinDefinitions` 追加 `theme.Definition`，并把 `Source` 设为 `SourceBuiltin`。
2. 在 `internal/theme/registry_test.go` 补充令牌完整性与回退测试。
3. 构建后主题自动出现在 `/api/admin/themes`，启用逻辑与主题包一致。

主题只覆盖视觉令牌与可选样式，不包含业务逻辑。功能差异应进入核心或插件；运行时主题不执行任何脚本代码。
