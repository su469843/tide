# 主题与设计令牌

界面采用极简的黑白阅读流：纯白／纯黑底、发丝线分隔、单列 720px 版心、顶部 60px 固定导航、移动端底部 dock。视觉语言参考了开源主题 [naigoucn/bang](https://github.com/naigoucn/bang)，并在 shadcn/ui 组件体系上实现。

所有颜色、圆角、字体通过 CSS 变量集中管理，组件只使用语义化工具类。

## 令牌位置

`webui/src/index.css`：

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

`@theme inline` 把变量映射为 Tailwind 工具类，例如 `bg-background`、`text-muted-foreground`、`border-border`、`bg-primary`。

组件中只使用语义类，不写死色值，主题切换才能整体生效。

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

## 交互细节

- 信息流悬停：整行浅灰底，标题出现 1px 下划线。
- 过渡统一使用 `cubic-bezier(0.22, 0.8, 0.22, 1)`，时长 0.2–0.28s。
- `prefers-reduced-motion` 下关闭入场动画与悬停过渡。
- 搜索支持 `Ctrl/⌘ + K` 唤起。

## 暗色模式

- `html` 上的 `dark` 类触发 `@custom-variant dark`。
- `AppContext` 把用户选择写入 `localStorage["tide-theme"]`，无记录时跟随系统 `prefers-color-scheme`。
- 新增组件优先使用语义类，其次才用 `dark:` 变体。

## 新增一套主题

1. 在 `index.css` 内新增覆盖块：

```css
[data-theme="warm"] {
  --background: #fffdf8;
  --foreground: #241a12;
  --primary: #8a4b2a;
  --primary-foreground: #ffffff;
  --border: #eadfd2;
  --radius: 1rem;
}

[data-theme="warm"].dark {
  --background: #17110d;
  --foreground: #f6eee6;
  --primary: #e5b48a;
  --primary-foreground: #1a120c;
  --border: #3a2c23;
}
```

2. 在 `AppContext` 中把 `data-theme` 写到 `document.documentElement`。
3. 需要在后台切换时，把主题名存进 `settings` 表，前端启动时读取。

主题只覆盖视觉令牌，不包含业务逻辑。功能差异应进入核心或插件。
