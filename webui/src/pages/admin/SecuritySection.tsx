import { useEffect, useState } from "react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/Spinner"
import { useToast } from "@/components/Toast"
import { cn } from "@/lib/utils"
import { ModerationSection } from "@/pages/admin/ModerationSection"

interface SecuritySettings {
  enabled: boolean
  login: boolean
  register: boolean
  topic: boolean
  post: boolean
  modes: string[]
  sliderRotate: boolean
}

const DEFAULT: SecuritySettings = {
  enabled: false,
  login: true,
  register: true,
  topic: true,
  post: true,
  modes: ["slider", "point", "text", "chars", "math"],
  sliderRotate: true,
}

const MODES: { key: string; label: string; desc: string }[] = [
  { key: "slider", label: "旋转滑块", desc: "拖动拼图落位，并把旋转角调回正位，校验轨迹风险" },
  { key: "point", label: "图形点选", desc: "按题面顺序点击图中的目标图形" },
  { key: "text", label: "文字点选", desc: "按顺序点击图中的指定文字" },
  { key: "chars", label: "字符识别", desc: "识别图中字符并输入，含干扰与扭曲" },
  { key: "math", label: "算术题", desc: "计算图中算式并填写结果" },
]

export function SecuritySection({ allowModeration = false, initialTab }: { allowModeration?: boolean; initialTab?: "moderation" }) {
  const toast = useToast()
  const [tab, setTab] = useState<"captcha" | "moderation">(initialTab === "moderation" && allowModeration ? "moderation" : "captcha")
  const [form, setForm] = useState<SecuritySettings>(DEFAULT)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api<SecuritySettings>("/admin/security")
      .then((d) => setForm({ ...DEFAULT, ...d, modes: d.modes?.length ? d.modes : DEFAULT.modes }))
      .catch(() => setForm(DEFAULT))
      .finally(() => setLoading(false))
  }, [])

  function toggleMode(key: string) {
    const next = form.modes.includes(key) ? form.modes.filter((m) => m !== key) : [...form.modes, key]
    if (next.length === 0) {
      toast.error("至少保留一种验证方式")
      return
    }
    setForm({ ...form, modes: next })
  }

  async function save() {
    setSaving(true)
    try {
      await api("/admin/security", { method: "PUT", json: form })
      toast.success("安全验证策略已保存")
    } catch (e: any) {
      toast.error(e.message || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <Spinner />

  const tabs = allowModeration
    ? [
        { key: "captcha" as const, label: "行为验证" },
        { key: "moderation" as const, label: "内容审核" },
      ]
    : [{ key: "captcha" as const, label: "行为验证" }]

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex gap-1 border-b border-border">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            aria-pressed={tab === item.key}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-[13px] transition-colors",
              tab === item.key ? "border-foreground font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "moderation" && allowModeration ? (
        <ModerationSection />
      ) : (
    <div className="space-y-6">

      <div className="rounded-xl border border-border bg-secondary/30 p-3.5 text-xs leading-relaxed text-muted-foreground">
        行为验证的图形渲染、轨迹风险评分、旋转与点选校验全部在本地进程内完成，无需第三方 Key 或外部接口。每种挑战一次性使用、限时且限制尝试次数，并绑定当前客户端指纹。
      </div>

      <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border p-4">
        <div>
          <div className="text-sm font-medium">启用行为验证</div>
          <p className="mt-0.5 text-xs text-muted-foreground">关闭后登录与注册不再要求完成验证。</p>
        </div>
        <input
          type="checkbox"
          checked={form.enabled}
          onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
          className="size-4 rounded border-border accent-[var(--primary)]"
        />
      </label>

      <div className={cn("space-y-3 rounded-xl border border-border p-4", !form.enabled && "opacity-60")}>
        <div className="text-sm font-medium">生效场景</div>
        {[
          { key: "login" as const, label: "登录", desc: "提交登录前需要验证" },
          { key: "register" as const, label: "注册", desc: "提交注册前需要验证" },
          { key: "topic" as const, label: "发帖", desc: "提交新主题前需要验证" },
          { key: "post" as const, label: "回复", desc: "提交回复前需要验证" },
        ].map((item) => (
          <label key={item.key} className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-border px-3 py-2.5">
            <div>
              <div className="text-[13px] font-medium">{item.label}</div>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{item.desc}</p>
            </div>
            <input
              type="checkbox"
              checked={form[item.key]}
              disabled={!form.enabled}
              onChange={(e) => setForm({ ...form, [item.key]: e.target.checked })}
              className="size-4 rounded border-border accent-[var(--primary)]"
            />
          </label>
        ))}
      </div>

      <div className={cn("space-y-3 rounded-xl border border-border p-4", !form.enabled && "opacity-60")}>
        <div>
          <div className="text-sm font-medium">验证方式</div>
          <p className="mt-0.5 text-xs text-muted-foreground">每次随机选择一种已启用的方式，至少保留一项。</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {MODES.map((mode) => {
            const active = form.modes.includes(mode.key)
            return (
              <button
                key={mode.key}
                type="button"
                disabled={!form.enabled}
                onClick={() => toggleMode(mode.key)}
                className={cn(
                  "rounded-lg border p-3 text-left transition-colors",
                  active ? "border-foreground bg-foreground/[0.04]" : "border-border hover:border-foreground/30",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-medium">{mode.label}</span>
                  <span className={cn("size-2 rounded-full", active ? "bg-foreground" : "bg-border")} />
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{mode.desc}</p>
              </button>
            )
          })}
        </div>
        <label className="flex cursor-pointer items-center justify-between gap-4 border-t border-border pt-3">
          <div>
            <div className="text-[13px] font-medium">滑块要求旋转对齐</div>
            <p className="mt-0.5 text-xs text-muted-foreground">关闭后滑块只校验水平落点与轨迹。</p>
          </div>
          <input
            type="checkbox"
            checked={form.sliderRotate}
            disabled={!form.enabled}
            onChange={(e) => setForm({ ...form, sliderRotate: e.target.checked })}
            className="size-4 rounded border-border accent-[var(--primary)]"
          />
        </label>
      </div>

      <div className="flex justify-end">
        <Button disabled={saving} onClick={save} className="h-9 rounded-lg px-5">
          {saving ? "保存中…" : "保存策略"}
        </Button>
      </div>
        </div>
      )}
    </div>
  )
}
