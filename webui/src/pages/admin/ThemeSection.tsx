import { useEffect, useState } from "react"
import { ArrowLeft, Bookmark, Hash, Home, Image, ImageOff, MoveHorizontal, MoveVertical, PenLine, Smartphone, User } from "lucide-react"
import { api } from "@/lib/api"
import type { ThemeSettings } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/Spinner"
import { TideMark } from "@/components/TideMark"
import { useToast } from "@/components/Toast"
import { cn } from "@/lib/utils"

const FAB_OPTIONS = [
  { key: "home", label: "首页", icon: Home },
  { key: "compose", label: "发帖", icon: PenLine },
  { key: "topics", label: "话题", icon: Hash },
  { key: "bookmarks", label: "收藏", icon: Bookmark },
  { key: "me", label: "我的", icon: User },
]

const DEFAULT_THEME: ThemeSettings = {
  fabItems: FAB_OPTIONS.map((x) => x.key),
  fabLayout: "vertical",
  feedImages: "right",
  darkTransition: true,
}

export function ThemeSection({ onBack }: { onBack?: () => void }) {
  const { site, refreshSite } = useApp()
  const toast = useToast()
  const [theme, setTheme] = useState<ThemeSettings>(site?.theme || DEFAULT_THEME)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api<ThemeSettings>("/admin/theme")
      .then((data) => setTheme(data))
      .catch(() => setTheme(site?.theme || DEFAULT_THEME))
      .finally(() => setLoading(false))
  }, [site?.theme])

  function toggleFab(key: string) {
    setTheme((cur) => {
      const on = cur.fabItems.includes(key)
      if (on && cur.fabItems.length === 1) {
        toast.error("悬浮菜单至少保留一个入口")
        return cur
      }
      return {
        ...cur,
        fabItems: on ? cur.fabItems.filter((x) => x !== key) : [...cur.fabItems, key],
      }
    })
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const next = await api<ThemeSettings>("/admin/theme", { method: "PUT", json: theme })
      setTheme(next)
      await refreshSite()
      toast.success("主题设置已保存")
    } catch (e: any) {
      toast.error(e?.message || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <Spinner />

  return (
    <form onSubmit={save} className="max-w-2xl space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" /> 返回主题管理
        </button>
        <span className="rounded-full border border-border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
          Tide 默认主题
        </span>
      </div>

      <section className="rounded-xl border border-border p-4 sm:p-5">
        <div className="flex items-center gap-3.5">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl border border-border text-foreground">
            <TideMark className="size-7" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium">潮汐印记</p>
            <p className="mt-0.5 text-xs text-muted-foreground">单圆环、日轮与波浪组成的品牌标记，替换原先容易误认为菜单的三横线图标。</p>
          </div>
          <span className="ml-auto shrink-0 rounded-full border border-border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
            使用中
          </span>
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-medium">移动悬浮菜单</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            只放高频入口。搜索、通知、标签索引等仍从顶部导航进入，不再占用悬浮菜单。
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {FAB_OPTIONS.map((opt) => {
            const Icon = opt.icon
            const on = theme.fabItems.includes(opt.key)
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => toggleFab(opt.key)}
                className={cn(
                  "flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-[13px] transition-colors",
                  on
                    ? "border-foreground/25 bg-secondary font-medium text-foreground"
                    : "border-border text-muted-foreground hover:bg-secondary/50 hover:text-foreground",
                )}
              >
                <Icon className="size-4 shrink-0" />
                {opt.label}
                <span
                  className={cn(
                    "ml-auto size-2 rounded-full border",
                    on ? "border-foreground bg-foreground" : "border-border",
                  )}
                />
              </button>
            )
          })}
        </div>
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">展开方向</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              { key: "vertical" as const, title: "垂直展开", desc: "图标与文字逐行排列，适合入口较多时阅读。", icon: MoveVertical },
              { key: "horizontal" as const, title: "水平展开", desc: "入口横向排列，占用高度更小，单手更易点按。", icon: MoveHorizontal },
            ].map((opt) => {
              const Icon = opt.icon
              const on = theme.fabLayout === opt.key
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setTheme({ ...theme, fabLayout: opt.key })}
                  className={cn(
                    "flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors",
                    on ? "border-foreground/30 bg-secondary/60" : "border-border hover:bg-secondary/40",
                  )}
                >
                  <Icon className="mt-0.5 size-4 shrink-0" />
                  <span>
                    <span className="block text-[13px] font-medium">{opt.title}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{opt.desc}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
          <Smartphone className="size-3.5 shrink-0" />
          悬浮菜单仅在手机端出现，顺序固定为首页、发帖、话题、收藏、我的。
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-medium">信息流配图</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            主题正文中的第一张图片会作为缩略图，贴在列表条目右侧并铺满行高，不改变原有条目高度。
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {[
            {
              key: "none" as const,
              title: "无图模式",
              desc: "只显示文字，信息密度最高。",
              icon: ImageOff,
            },
            {
              key: "right" as const,
              title: "右侧配图",
              desc: "有图主题在右侧展示缩略图。",
              icon: Image,
            },
          ].map((opt) => {
            const Icon = opt.icon
            const on = theme.feedImages === opt.key
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setTheme({ ...theme, feedImages: opt.key })}
                className={cn(
                  "flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors",
                  on ? "border-foreground/30 bg-secondary/60" : "border-border hover:bg-secondary/40",
                )}
              >
                <Icon className="mt-0.5 size-4 shrink-0" />
                <span>
                  <span className="block text-[13px] font-medium">{opt.title}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{opt.desc}</span>
                </span>
              </button>
            )
          })}
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-medium">暗色切换</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            从点击位置扩散圆形遮罩完成明暗切换，只执行 transform 动画，减少重绘与卡顿。
          </p>
        </div>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3.5">
          <input
            type="checkbox"
            checked={theme.darkTransition}
            onChange={(e) => setTheme({ ...theme, darkTransition: e.target.checked })}
            className="mt-0.5 size-4 rounded border-border accent-[var(--primary)]"
          />
          <span>
            <span className="block text-sm font-medium">启用圆形扩散动画</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">关闭后立即切换主题；系统偏好减少动态效果时也会自动降级。</span>
          </span>
        </label>
      </section>

      <Button type="submit" disabled={saving} className="h-9 rounded-lg px-4 text-[13px]">
        {saving ? "保存中…" : "保存主题设置"}
      </Button>
    </form>
  )
}
