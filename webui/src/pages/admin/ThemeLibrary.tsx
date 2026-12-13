import { useEffect, useRef, useState } from "react"
import { ArrowRight, Check, Loader2, Palette, RefreshCw, Settings2, Trash2, Upload } from "lucide-react"
import { api } from "@/lib/api"
import type { Category, ThemeCatalogResponse, ThemeDefinition, ThemeSetting } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { useToast } from "@/components/Toast"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Spinner } from "@/components/Spinner"

const RADII = [
  { value: "0", label: "直角" },
  { value: "0.375rem", label: "紧凑" },
  { value: "0.75rem", label: "标准" },
  { value: "1rem", label: "圆润" },
  { value: "1.5rem", label: "柔和" },
]

export function ThemeLibrary({ onOpen }: { onOpen: () => void }) {
  const { refreshSite } = useApp()
  const toast = useToast()
  const [data, setData] = useState<ThemeCatalogResponse | null>(null)
  const [saving, setSaving] = useState("")
  const [uploading, setUploading] = useState(false)
  const [removing, setRemoving] = useState("")
  const [categories, setCategories] = useState<Category[]>([])
  const [settingsTheme, setSettingsTheme] = useState<ThemeDefinition | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    api<ThemeCatalogResponse>("/admin/themes").then(setData).catch((e) => toast.error(e.message || "加载主题失败"))
    api<{ items: Category[] }>("/categories").then((d) => setCategories(d.items || [])).catch(() => setCategories([]))
  }, [])

  function applyInstall(result: { theme: ThemeDefinition; catalog: ThemeCatalogResponse; errors?: string[] }) {
    setData(result.catalog)
    void refreshSite()
    if (result.errors && result.errors.length > 0) {
      toast.error(`主题已安装，${result.errors.length} 个主题包未通过校验`)
    } else {
      toast.success(`已安装主题「${result.theme.name}」`)
    }
  }

  async function reload() {
    setSaving("reload")
    try {
      const next = await api<ThemeCatalogResponse>("/admin/themes/reload", { method: "POST" })
      setData(next)
      await refreshSite()
      if (next.errors && next.errors.length > 0) {
        toast.error(`已扫描，${next.errors.length} 个主题包未通过校验`)
      } else {
        toast.success("已重新扫描主题目录")
      }
    } catch (e: any) {
      toast.error(e.message || "扫描主题失败")
    } finally {
      setSaving("")
    }
  }

  async function install(file: File) {
    setUploading(true)
    try {
      const form = new FormData()
      form.append("file", file)
      const result = await api<{ theme: ThemeDefinition; catalog: ThemeCatalogResponse; errors?: string[] }>(
        "/admin/themes/install",
        { method: "POST", body: form },
      )
      applyInstall(result)
    } catch (e: any) {
      toast.error(e.message || "安装主题失败")
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ""
    }
  }

  async function removeTheme(theme: ThemeDefinition) {
    if (!window.confirm(`确定卸载主题「${theme.name}」吗？data/themes/${theme.id} 目录会被删除。`)) return
    setRemoving(theme.id)
    try {
      await api(`/admin/themes/${encodeURIComponent(theme.id)}`, { method: "DELETE" })
      const next = await api<ThemeCatalogResponse>("/admin/themes")
      setData(next)
      await refreshSite()
      toast.success(`已卸载主题「${theme.name}」`)
    } catch (e: any) {
      toast.error(e.message || "卸载主题失败")
    } finally {
      setRemoving("")
    }
  }

  async function save(request: { activeId?: string; themeId?: string; config?: { radius?: string } }, key: string) {
    setSaving(key)
    try {
      const next = await api<ThemeCatalogResponse>("/admin/themes", { method: "PUT", json: request })
      setData(next)
      await refreshSite()
      toast.success("主题配置已保存")
    } catch (e: any) {
      toast.error(e.message || "保存主题失败")
    } finally {
      setSaving("")
    }
  }

  if (!data) return <Spinner />

  return (
    <div className="w-full min-w-0 max-w-4xl space-y-5">
      <section className="flex flex-col gap-3 rounded-xl border border-border p-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-start gap-3 sm:flex-1 sm:items-center">
          <Palette className="mt-0.5 size-5 shrink-0 text-muted-foreground sm:mt-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">主题包</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              内置主题随程序发布；第三方主题以主题包（zip，含 theme.json）上传安装，无需重新编译。
            </p>
          </div>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
          <Button variant="outline" disabled={saving === "reload" || uploading} onClick={reload} className="h-9 w-full rounded-lg px-3 text-[13px] sm:w-auto">
            <RefreshCw className={saving === "reload" ? "size-3.5 animate-spin" : "size-3.5"} /> 重新扫描
          </Button>
          <Button disabled={uploading} onClick={() => fileRef.current?.click()} className="h-9 w-full rounded-lg px-3 text-[13px] sm:w-auto">
            <Upload className="size-3.5" /> {uploading ? "安装中…" : "上传主题包"}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void install(file)
            }}
          />
        </div>
      </section>

      {data.errors && data.errors.length > 0 && (
        <ul className="space-y-1 rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-[12px] text-destructive">
          {data.errors.map((message, index) => (
            <li key={index} className="break-words [overflow-wrap:anywhere]">{message}</li>
          ))}
        </ul>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {data.items.map((theme) => {
          const active = data.activeId === theme.id
          const config = data.configs[theme.id] || theme.defaults
          const radius = String(config.radius || theme.defaults.radius || "0.75rem")
          return (
            <section key={theme.id} className="overflow-hidden rounded-xl border border-border bg-card">
              <div
                className="flex aspect-[16/10] items-center justify-center overflow-hidden border-b border-border"
                style={{ background: theme.light.secondary }}
              >
                {theme.previewUrl ? (
                  <img
                    src={theme.previewUrl}
                    alt={`${theme.name} 效果预览`}
                    loading="lazy"
                    className="size-full object-cover object-top"
                  />
                ) : (
                  <div className="mr-4 ml-4 w-full max-w-[260px]">
                    <div
                      className="rounded-xl border p-3 shadow-sm"
                      style={{ background: theme.light.background, borderColor: theme.light.border, borderRadius: radius }}
                    >
                      <div className="flex items-center gap-2">
                        <span className="size-5 rounded-md" style={{ background: theme.light.primary }} />
                        <span className="h-1.5 w-20 rounded-full" style={{ background: theme.light.foreground }} />
                      </div>
                      <div className="mt-4 space-y-2">
                        <div className="h-2 w-4/5 rounded-full" style={{ background: theme.light.foreground, opacity: 0.75 }} />
                        <div className="h-2 w-full rounded-full" style={{ background: theme.light.muted }} />
                        <div className="h-2 w-2/3 rounded-full" style={{ background: theme.light.muted }} />
                      </div>
                    </div>
                  </div>
                )}
              </div>
              <div className="p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[15px] font-semibold">{theme.name}</h2>
                  {theme.source === "external" && (
                    <span className="rounded-full border border-border px-2 py-0.5 text-[10px] text-muted-foreground">
                      第三方{theme.version ? ` · v${theme.version}` : ""}
                    </span>
                  )}
                  {active && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium">
                      <Check className="size-3" /> 当前启用
                    </span>
                  )}
                  {theme.source === "external" && (
                    <Button
                      variant="ghost"
                      size="sm"
                      title={active ? "当前启用的主题不能卸载" : `卸载 ${theme.name}`}
                      aria-label={`卸载主题 ${theme.name}`}
                      disabled={active || saving !== "" || removing === theme.id}
                      onClick={() => void removeTheme(theme)}
                      className="ml-auto h-7 px-2 text-[11px] text-muted-foreground hover:text-destructive"
                    >
                      {removing === theme.id ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
                      卸载
                    </Button>
                  )}
                </div>
                <p className="mt-1.5 min-h-10 text-[13px] leading-relaxed text-muted-foreground">{theme.description}</p>
                {theme.author && <p className="mt-1 text-[11px] text-muted-foreground">作者：{theme.author}</p>}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Button
                    variant={active ? "outline" : "default"}
                    disabled={active || saving !== ""}
                    onClick={() => save({ activeId: theme.id }, `${theme.id}-active`)}
                    className="h-9 rounded-lg px-3"
                  >
                    {saving === `${theme.id}-active` ? "启用中…" : active ? "已启用" : "启用"}
                  </Button>
                  <Button variant="outline" onClick={() => setSettingsTheme(theme)} className="h-9 rounded-lg px-3">
                    <Settings2 className="size-3.5" /> 设置
                  </Button>
                </div>

              </div>
            </section>
          )
        })}
      </div>

      <section className="flex flex-col gap-3 rounded-xl border border-border p-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-start gap-3 sm:flex-1 sm:items-center">
          <Palette className="mt-0.5 size-5 shrink-0 text-muted-foreground sm:mt-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">全站共享外观</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">品牌、悬浮菜单、信息流配图和动效继续作为站点共享配置。</p>
          </div>
        </div>
        <Button variant="outline" onClick={onOpen} className="h-9 w-full rounded-lg px-3 text-[13px] sm:w-auto">
          <Settings2 className="size-3.5" /> 共享设置 <ArrowRight className="size-3.5" />
        </Button>
      </section>

      <Dialog open={!!settingsTheme} onOpenChange={(open) => !open && setSettingsTheme(null)}>
        <DialogContent className="max-h-[88vh] w-[94vw] max-w-3xl overflow-y-auto p-0">
          {settingsTheme && (() => {
            const theme = data.items.find((item) => item.id === settingsTheme.id) || settingsTheme
            const config = data.configs[theme.id] || theme.defaults
            const radius = String(config.radius || theme.defaults.radius || "0.75rem")
            const groups: { name: string; items: ThemeSetting[] }[] = []
            ;(theme.settings || []).forEach((setting) => {
              const name = setting.group || "外观"
              const bucket = groups.find((g) => g.name === name)
              if (bucket) bucket.items.push(setting)
              else groups.push({ name, items: [setting] })
            })
            const commit = (key: string, value: string | number | boolean) =>
              save({ themeId: theme.id, config: { ...config, [key]: value } }, `${theme.id}-${key}`)
            const activeColors = theme.light || {}
            return (
              <>
                <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-border bg-card px-5 py-4">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary">
                    <Palette className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <DialogTitle className="truncate text-base">{theme.name} 设置</DialogTitle>
                    <DialogDescription className="text-[11px]">
                      {theme.source === "external" ? `第三方主题${theme.version ? ` · v${theme.version}` : ""}` : "内置主题"} · 修改即时生效
                    </DialogDescription>
                  </div>
                  <div className="hidden shrink-0 items-center gap-1 sm:flex">
                    {[activeColors.background, activeColors.primary, activeColors.border, activeColors.muted].filter(Boolean).map((color, index) => (
                      <span key={`${color}-${index}`} className="size-4 rounded-full border border-border" style={{ background: color }} />
                    ))}
                  </div>
                </div>

                <div className="space-y-5 px-5 py-5">
                  <section className="rounded-xl border border-border p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="text-[13px] font-medium">圆角</h3>
                      <span className="font-mono text-[11px] text-muted-foreground">{radius}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {RADII.map((item) => (
                        <button
                          key={item.value}
                          type="button"
                          disabled={saving !== ""}
                          onClick={() => save({ themeId: theme.id, config: { ...config, radius: item.value } }, `${theme.id}-radius`)}
                          className={`rounded-lg border px-3 py-1.5 text-xs transition-colors ${
                            radius === item.value
                              ? "border-foreground/40 bg-secondary font-medium text-foreground"
                              : "border-border text-muted-foreground hover:text-foreground"
                          }`}
                          style={{ borderRadius: item.value }}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </section>

                  {groups.map((group) => (
                    <section key={group.name} className="rounded-xl border border-border p-4">
                      <h3 className="mb-3 text-[13px] font-medium">{group.name}</h3>
                      <div className="grid gap-4 sm:grid-cols-2">
                        {group.items.map((setting) => (
                          <ThemeSettingField
                            key={setting.key}
                            setting={setting}
                            categories={categories}
                            value={config[setting.key] ?? setting.default}
                            disabled={saving !== ""}
                            onCommit={(value) => commit(setting.key, value)}
                          />
                        ))}
                      </div>
                    </section>
                  ))}

                  {groups.length === 0 && (
                    <p className="rounded-xl border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
                      该主题没有额外设置项。
                    </p>
                  )}
                </div>

                <div className="sticky bottom-0 flex items-center justify-between gap-3 border-t border-border bg-card px-5 py-3">
                  <span className="text-[11px] text-muted-foreground">
                    {saving ? "保存中…" : "改动即时保存，可直接关窗"}
                  </span>
                  <div className="flex gap-2">
                    {theme.previewUrl && (
                      <a
                        href={`/theme-preview/${theme.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-8 items-center rounded-lg border border-border px-3 text-xs text-muted-foreground hover:text-foreground"
                      >
                        预览主题
                      </a>
                    )}
                    <Button size="sm" className="h-8 rounded-lg px-3" onClick={() => setSettingsTheme(null)}>
                      完成
                    </Button>
                  </div>
                </div>
              </>
            )
          })()}
        </DialogContent>
      </Dialog>
    </div>
  )
}


function ThemeSettingField({
  setting,
  categories,
  value,
  disabled,
  onCommit,
}: {
  setting: ThemeSetting
  categories: Category[]
  value: string | number | boolean | undefined
  disabled: boolean
  onCommit: (value: string | number | boolean) => void
}) {
  const common = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm disabled:opacity-60"
  return (
    <label className="block space-y-1">
      <span className="text-xs text-muted-foreground">{setting.label}</span>
      {setting.type === "number" ? (
        <input
          type="number"
          defaultValue={Number(value ?? setting.default)}
          min={setting.min}
          max={setting.max}
          disabled={disabled}
          className={common}
          onBlur={(event) => {
            const next = Number(event.target.value)
            if (Number.isFinite(next) && next !== Number(value)) onCommit(next)
          }}
        />
      ) : setting.type === "switch" ? (
        <input
          type="checkbox"
          defaultChecked={Boolean(value ?? setting.default)}
          disabled={disabled}
          className="size-4 accent-[var(--primary)]"
          onChange={(event) => onCommit(event.target.checked)}
        />
      ) : setting.type === "select" ? (
        <select
          value={String(value ?? setting.default)}
          disabled={disabled}
          className={common}
          onChange={(event) => onCommit(event.target.value)}
        >
          {(setting.options || []).map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      ) : setting.type === "categories" ? (
        <div className="flex max-h-32 flex-wrap gap-x-3 gap-y-1.5 overflow-y-auto rounded-md border border-input p-2">
          {categories.map((category) => {
            const chosen = String(value ?? "").split(",").filter(Boolean)
            const checked = chosen.includes(category.slug)
            return (
              <label key={category.id} className="inline-flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={disabled}
                  className="size-3.5 accent-[var(--primary)]"
                  onChange={() => {
                    const next = checked ? chosen.filter((slug) => slug !== category.slug) : [...chosen, category.slug]
                    onCommit(next.join(","))
                  }}
                />
                {category.name}
              </label>
            )
          })}
          {categories.length === 0 && <span className="text-xs text-muted-foreground">暂无版块</span>}
        </div>
      ) : (
        <input
          type={setting.type === "color" ? "color" : "text"}
          defaultValue={String(value ?? setting.default)}
          disabled={disabled}
          className={common}
          onBlur={(event) => {
            const next = event.target.value.trim()
            if (next !== String(value ?? setting.default)) onCommit(next)
          }}
        />
      )}
      {setting.help && <span className="block text-[11px] text-muted-foreground">{setting.help}</span>}
    </label>
  )
}
