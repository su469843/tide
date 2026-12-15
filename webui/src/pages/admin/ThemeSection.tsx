import { useEffect, useRef, useState } from "react"
import { ArrowLeft, Bookmark, ExternalLink, Hash, Home, Image, ImageOff, Link2, MoveHorizontal, MoveVertical, PenLine, Smartphone, Upload, User } from "lucide-react"
import { api } from "@/lib/api"
import type { ThemeSettings } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Spinner } from "@/components/Spinner"
import { TideMark } from "@/components/TideMark"
import { useToast } from "@/components/Toast"
import { cn } from "@/lib/utils"

const FAB_OPTIONS = [
  { key: "home", label: "首页", icon: Home },
  { key: "compose", label: "发帖", icon: PenLine },
  { key: "tags", label: "标签", icon: Hash },
  { key: "bookmarks", label: "收藏", icon: Bookmark },
  { key: "me", label: "我的", icon: User },
]

const DEFAULT_THEME: ThemeSettings = {
  fabItems: FAB_OPTIONS.map((x) => x.key),
  fabLayout: "vertical",
  feedImages: "none",
  feedDensity: "standard",
  darkTransition: true,
  externalLink: true,
  logo: "",
  icon: "",
  headerCode: "",
  footerCode: "",
}

export function ThemeSection({ onBack }: { onBack?: () => void }) {
  const { site, refreshSite } = useApp()
  const toast = useToast()
  const [theme, setTheme] = useState<ThemeSettings>(site?.theme || DEFAULT_THEME)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<"logo" | "icon" | null>(null)
  const logoRef = useRef<HTMLInputElement>(null)
  const iconRef = useRef<HTMLInputElement>(null)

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

  async function uploadAsset(file: File, key: "logo" | "icon") {
    if (!file.type.startsWith("image/")) {
      toast.error("请选择图片文件")
      return
    }
    if (file.size > 6 * 1024 * 1024) {
      toast.error("图片不能超过 6MB")
      return
    }
    setUploading(key)
    try {
      const fd = new FormData()
      fd.append("file", file)
      const res = await fetch("/api/uploads?kind=avatar", { method: "POST", body: fd, credentials: "same-origin" })
      const payload = await res.json().catch(() => null)
      if (!res.ok || payload?.ok === false) throw new Error(payload?.error || "上传失败")
      setTheme((cur) => ({ ...cur, [key]: payload.data.url }))
      toast.success(key === "logo" ? "Logo 已上传，保存后生效" : "站点图标已上传，保存后生效")
    } catch (e: any) {
      toast.error(e?.message || "上传失败")
    } finally {
      setUploading(null)
      if (key === "logo" && logoRef.current) logoRef.current.value = ""
      if (key === "icon" && iconRef.current) iconRef.current.value = ""
    }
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

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-medium">品牌标识</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            上传站点头部 Logo 与浏览器标签页图标，留空时沿用 Tide 默认标记。
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-border p-3.5">
            <p className="text-[13px] font-medium">Logo</p>
            <div className="mt-3 flex h-16 items-center justify-center rounded-lg border border-dashed border-border bg-secondary/30">
              {theme.logo ? (
                <img src={theme.logo} alt="Logo" className="max-h-10 max-w-[180px] object-contain" />
              ) : (
                <span className="flex items-center gap-2 text-muted-foreground">
                  <TideMark className="size-7" />
                  <span className="text-xs">Tide 默认</span>
                </span>
              )}
            </div>
            <div className="mt-3 flex gap-2">
              <Button type="button" variant="outline" size="sm" className="h-8 rounded-lg px-2.5 text-[12px]" onClick={() => logoRef.current?.click()} disabled={uploading === "logo"}>
                <Upload className="size-3.5" /> {uploading === "logo" ? "上传中…" : "上传"}
              </Button>
              {theme.logo && (
                <Button type="button" variant="ghost" size="sm" className="h-8 rounded-lg px-2.5 text-[12px]" onClick={() => setTheme({ ...theme, logo: "" })}>
                  恢复默认
                </Button>
              )}
              <input ref={logoRef} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && uploadAsset(e.target.files[0], "logo")} />
            </div>
          </div>
          <div className="rounded-xl border border-border p-3.5">
            <p className="text-[13px] font-medium">站点图标</p>
            <div className="mt-3 flex h-16 items-center justify-center rounded-lg border border-dashed border-border bg-secondary/30">
              {theme.icon ? (
                <img src={theme.icon} alt="Icon" className="size-10 rounded-md object-contain" />
              ) : (
                <TideMark className="size-7 text-muted-foreground" />
              )}
            </div>
            <div className="mt-3 flex gap-2">
              <Button type="button" variant="outline" size="sm" className="h-8 rounded-lg px-2.5 text-[12px]" onClick={() => iconRef.current?.click()} disabled={uploading === "icon"}>
                <Upload className="size-3.5" /> {uploading === "icon" ? "上传中…" : "上传"}
              </Button>
              {theme.icon && (
                <Button type="button" variant="ghost" size="sm" className="h-8 rounded-lg px-2.5 text-[12px]" onClick={() => setTheme({ ...theme, icon: "" })}>
                  恢复默认
                </Button>
              )}
              <input ref={iconRef} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && uploadAsset(e.target.files[0], "icon")} />
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-medium">移动悬浮菜单</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            只放高频入口。搜索、通知等仍从顶部导航进入，不再占用悬浮菜单。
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
          悬浮菜单仅在手机端出现，顺序固定为首页、发帖、标签、收藏、我的。
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-medium">信息流配图</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            主题正文中的第一张图片会作为沉浸式封面铺在条目背景，正文区域保持完整宽度。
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
              title: "右侧小图",
              desc: "右侧 72px 小缩略图，保持列表节奏。",
              icon: Image,
            },
            {
              key: "aura" as const,
              title: "羽化侧图",
              desc: "条目右侧一张与行同高的窄图，左缘羽化融入正文；不弹层、不加边框。",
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
          <h2 className="text-sm font-medium">列表密度</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">控制信息流条目的上下留白，默认标准。</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {[
            { key: "compact" as const, title: "紧凑", desc: "条目更密，一屏看更多。" },
            { key: "standard" as const, title: "标准", desc: "默认节奏。" },
            { key: "relaxed" as const, title: "宽松", desc: "留白更多，阅读更松。" },
          ].map((opt) => {
            const on = theme.feedDensity === opt.key
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setTheme({ ...theme, feedDensity: opt.key })}
                className={cn(
                  "rounded-xl border p-3.5 text-left transition-colors",
                  on ? "border-foreground/30 bg-secondary/60" : "border-border hover:bg-secondary/40",
                )}
              >
                <span className="block text-[13px] font-medium">{opt.title}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{opt.desc}</span>
              </button>
            )
          })}
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-medium">站外链接</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            开启后，正文中的外部链接会先进入站内提示页，确认后再以新标签页打开目标网站。
          </p>
        </div>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3.5">
          <input
            type="checkbox"
            checked={theme.externalLink}
            onChange={(e) => setTheme({ ...theme, externalLink: e.target.checked })}
            className="mt-0.5 size-4 rounded border-border accent-[var(--primary)]"
          />
          <span>
            <span className="flex items-center gap-1.5 text-sm font-medium"><Link2 className="size-4" /> 站外链接提示</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">关闭后站外链接会直接跳转，不显示提醒页面。</span>
          </span>
        </label>
        <div className="flex items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
          <ExternalLink className="size-3.5 shrink-0" />
          目标地址始终在新标签页打开，并附带 noreferrer 安全属性。
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-medium">暗色切换</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            使用浏览器 View Transition 从点击位置圆形扩散，新旧画面同时存在，切换过程中不会出现空白或内容消失。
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

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-medium">自定义代码</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            头部代码在页面加载早期注入，适合统计与验证；页脚代码在页面末尾注入，适合客服组件。代码由管理员维护，请只粘贴可信内容。
          </p>
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium">头部代码</label>
          <Textarea
            value={theme.headerCode || ""}
            onChange={(e) => setTheme({ ...theme, headerCode: e.target.value })}
            placeholder={'<meta name="example" content="value" />'}
            className="min-h-24 font-mono text-xs"
            spellCheck={false}
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium">页脚代码</label>
          <Textarea
            value={theme.footerCode || ""}
            onChange={(e) => setTheme({ ...theme, footerCode: e.target.value })}
            placeholder={'<script src="https://example.com/widget.js"></script>'}
            className="min-h-32 font-mono text-xs"
            spellCheck={false}
          />
        </div>
      </section>

      <Button type="submit" disabled={saving} className="h-9 rounded-lg px-4 text-[13px]">
        {saving ? "保存中…" : "保存主题设置"}
      </Button>
    </form>
  )
}
