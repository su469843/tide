# 扩展与插件设计

潮汐 Tide 的定位是单二进制社区。扩展遵循一个原则：通用能力进核心，场景能力走插件，视觉差异交给主题。

## 今天的扩展点

在插件系统落地前，可以通过以下方式扩展而不修改路由表：

| 方式 | 做法 |
| --- | --- |
| 站点设置 | `settings` 表存键值，前端通过 `/api/site` 或管理接口读取 |
| 版块语义 | 用 `slug`、`description`、`color` 表达不同板块用途 |
| 内容渲染 | `internal/render` 统一处理 Markdown，新增语法在其中注册 goldmark 扩展 |
| 新接口 | 在 `internal/api` 增加 handler，并在 `server.go` 的 `/api` 路由组注册 |
| 静态文件 | 放入 `data/uploads`，通过 `/uploads/*` 访问 |
| 通知/统计 | 监听数据库写入点，或在 handler 内追加副作用 |

新增接口时复用既有中间件：

```go
api.Group(func(r chi.Router) {
    r.Use(s.requireUser)
    r.Get("/bookmarks", s.listBookmarks)
})
```

## 目标插件模型

插件以 Go 包形式编译进二进制，启动时注册到钩子总线。这样保持单文件部署，同时提供稳定的扩展面。

### 钩子

| 事件 | 时机 | 可修改 |
| --- | --- | --- |
| `topic.before_create` | 校验通过、写库之前 | 标题、正文、阻止发布 |
| `topic.after_create` | 主题写库之后 | 触发通知、索引 |
| `post.before_create` | 回复写库之前 | 内容、阻止回复 |
| `post.after_create` | 回复写库之后 | 通知、计数 |
| `user.after_register` | 注册成功 | 欢迎消息、初始化资料 |
| `render.markdown` | Markdown 转 HTML 之后 | 追加受控 HTML |
| `site.stats` | 站点统计聚合 | 追加统计项 |

### 接口草案

```go
package plugin

type Context struct {
    DB     *gorm.DB
    Config *config.Config
    Log    *slog.Logger
}

type Hook interface {
    Name() string
    Events() []string
    Handle(ctx *Context, event string, payload any) error
}

type Registry struct {
    hooks map[string][]Hook
}

func (r *Registry) Register(h Hook)             { /* ... */ }
func (r *Registry) Emit(ctx *Context, event string, payload any) error { /* ... */ }
```

调用点示例：

```go
if err := s.plugins.Emit(s.pluginCtx, "topic.after_create", &topic); err != nil {
    log.Printf("plugin error: %v", err)
}
```

### 约定

- 钩子只做增量副作用，失败不得中断主流程；需要强一致的校验放在 `before_*` 并显式返回错误。
- 插件不得直接改写核心表结构；需要存储时使用独立表并以 `plugin_` 前缀命名，或写入 `settings`。
- 插件注册的路由统一挂载到 `/api/plugins/{name}/`，避免与核心路径冲突。
- 插件配置来自 `settings` 表中 `plugin.{name}.*` 键，后台页面可选。

## 前端扩展

- 页面级扩展：新增路由组件，从 `lib/api` 调用插件接口。
- 卡片/按钮扩展：通过插槽式组件组合，避免在核心组件里堆积条件分支。
- 主题不承载功能，插件也不直接改主题令牌；需要视觉差异时提供独立命名空间类名。

## 落地顺序

1. 在 `internal/api` 引入 `Registry` 与 `Context`，核心写库点埋钩子。
2. 抽出内置功能（通知、审核）作为第一个插件，验证钩子够用。
3. 提供插件清单与启用开关，存 `settings`。
4. 再考虑前端插件页面的注册机制。

在此之前，新增功能应作为核心模块实现，保持数据一致性优先。
