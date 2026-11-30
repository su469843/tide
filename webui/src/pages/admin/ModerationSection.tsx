import { useEffect, useState } from "react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Spinner } from "@/components/Spinner"
import { useToast } from "@/components/Toast"
import { cn } from "@/lib/utils"

type Provider = "local" | "tencent" | "aliyun"

interface ModerationSettings {
  enabled: boolean
  provider: Provider
  keywords: string
  failOpen: boolean
  tencent: {
    secretId: string
    secretKey: string
    hasSecret: boolean
    region: string
    endpoint: string
    service: string
  }
  aliyun: {
    accessKeyId: string
    accessKeySecret: string
    hasSecret: boolean
    region: string
    endpoint: string
  }
}

const DEFAULT_SETTINGS: ModerationSettings = {
  enabled: false,
  provider: "local",
  keywords: "",
  failOpen: true,
  tencent: {
    secretId: "",
    secretKey: "",
    hasSecret: false,
    region: "ap-guangzhou",
    endpoint: "https://api.hk0.cc",
    service: "tms",
  },
  aliyun: {
    accessKeyId: "",
    accessKeySecret: "",
    hasSecret: false,
    region: "cn-shanghai",
    endpoint: "https://green.cn-shanghai.aliyuncs.com",
  },
}

const PROVIDERS: { key: Provider; label: string; desc: string }[] = [
  { key: "local", label: "本地关键词", desc: "仅使用下方敏感词库，零外部依赖" },
  { key: "tencent", label: "腾讯云审核", desc: "TC3 签名，兼容腾讯云 TextModeration" },
  { key: "aliyun", label: "阿里云审核", desc: "内容安全 TextModeration 接口" },
]

export function ModerationSection() {
  const toast = useToast()
  const [form, setForm] = useState<ModerationSettings>(DEFAULT_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testText, setTestText] = useState("")
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ blocked: boolean; reason?: string; provider?: string; error?: string } | null>(null)

  useEffect(() => {
    api<ModerationSettings>("/admin/moderation")
      .then((d) => setForm({ ...DEFAULT_SETTINGS, ...d, tencent: { ...DEFAULT_SETTINGS.tencent, ...d.tencent }, aliyun: { ...DEFAULT_SETTINGS.aliyun, ...d.aliyun } }))
      .catch(() => setForm(DEFAULT_SETTINGS))
      .finally(() => setLoading(false))
  }, [])

  function patch<K extends keyof ModerationSettings>(key: K, value: ModerationSettings[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function save() {
    setSaving(true)
    try {
      await api("/admin/moderation", { method: "PUT", json: form })
      toast.success("内容审核策略已保存")
      const fresh = await api<ModerationSettings>("/admin/moderation")
      setForm({ ...DEFAULT_SETTINGS, ...fresh, tencent: { ...DEFAULT_SETTINGS.tencent, ...fresh.tencent }, aliyun: { ...DEFAULT_SETTINGS.aliyun, ...fresh.aliyun } })
    } catch (e: any) {
      toast.error(e.message || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  async function runTest() {
    if (!testText.trim()) {
      toast.error("请输入测试文本")
      return
    }
    setTesting(true)
    setTestResult(null)
    try {
      const res = await api<{ blocked: boolean; reason?: string; provider?: string; error?: string }>("/admin/moderation/test", {
        method: "POST",
        json: { text: testText },
      })
      setTestResult(res)
    } catch (e: any) {
      toast.error(e.message || "测试失败")
    } finally {
      setTesting(false)
    }
  }

  if (loading) return <Spinner />

  const keywords = form.keywords.split(/\r?\n/).filter((x) => x.trim()).length

  return (
    <div className="max-w-2xl space-y-6">
      <div className="rounded-xl border border-border bg-secondary/30 p-3.5 text-xs leading-relaxed text-muted-foreground">
        发布主题、回复及编辑内容时会先做本地敏感词拦截，再按需调用云端审核。命中审核时直接拒绝提交，并提示命中原因。
      </div>

      <div className="space-y-3 rounded-xl border border-border p-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium">敏感词拦截</div>
            <p className="mt-0.5 text-xs text-muted-foreground">每行一个词，也支持逗号分隔；匹配不区分大小写，会忽略常见分隔符。</p>
          </div>
          <span className="shrink-0 text-xs text-muted-foreground">已配置 {keywords} 个</span>
        </div>
        <Textarea
          value={form.keywords}
          onChange={(e) => patch("keywords", e.target.value)}
          rows={6}
          placeholder={"广告推广\n加微信\n博彩"}
          className="text-[13px]"
        />
      </div>

      <div className="space-y-3 rounded-xl border border-border p-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium">云端审核增强</div>
            <p className="mt-0.5 text-xs text-muted-foreground">本地敏感词始终生效；开启后会额外调用所选云服务。</p>
          </div>
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(e) => patch("enabled", e.target.checked)}
            className="size-4 rounded border-border accent-[var(--primary)]"
            aria-label="启用云端审核"
          />
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          {PROVIDERS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => patch("provider", p.key)}
              className={cn(
                "rounded-lg border p-3 text-left transition-colors",
                form.provider === p.key ? "border-foreground bg-foreground/[0.04]" : "border-border hover:border-foreground/30",
              )}
            >
              <div className="text-[13px] font-medium">{p.label}</div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{p.desc}</p>
            </button>
          ))}
        </div>

        {form.provider === "tencent" && (
          <div className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">SecretId</span>
              <Input
                value={form.tencent.secretId}
                onChange={(e) => patch("tencent", { ...form.tencent, secretId: e.target.value })}
                placeholder="AKID..."
                autoComplete="off"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">SecretKey</span>
              <Input
                type="password"
                value={form.tencent.secretKey}
                onChange={(e) => patch("tencent", { ...form.tencent, secretKey: e.target.value })}
                placeholder={form.tencent.hasSecret ? "已设置，留空保持不变" : "腾讯云 SecretKey"}
                autoComplete="new-password"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">接口地址</span>
              <Input
                value={form.tencent.endpoint}
                onChange={(e) => patch("tencent", { ...form.tencent, endpoint: e.target.value })}
                placeholder="https://api.hk0.cc"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">地域</span>
              <Input
                value={form.tencent.region}
                onChange={(e) => patch("tencent", { ...form.tencent, region: e.target.value })}
                placeholder="ap-guangzhou"
              />
            </label>
            <label className="space-y-1.5 sm:col-span-2">
              <span className="text-xs font-medium text-muted-foreground">服务名</span>
              <Input
                value={form.tencent.service}
                onChange={(e) => patch("tencent", { ...form.tencent, service: e.target.value })}
                placeholder="tms"
              />
            </label>
            <p className="text-[11px] leading-relaxed text-muted-foreground sm:col-span-2">
              默认对接腾讯云内容安全 TextModeration，接口地址已预填 api.hk0.cc，可按实际网关调整。
            </p>
          </div>
        )}

        {form.provider === "aliyun" && (
          <div className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">AccessKeyId</span>
              <Input
                value={form.aliyun.accessKeyId}
                onChange={(e) => patch("aliyun", { ...form.aliyun, accessKeyId: e.target.value })}
                placeholder="LTAI..."
                autoComplete="off"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">AccessKeySecret</span>
              <Input
                type="password"
                value={form.aliyun.accessKeySecret}
                onChange={(e) => patch("aliyun", { ...form.aliyun, accessKeySecret: e.target.value })}
                placeholder={form.aliyun.hasSecret ? "已设置，留空保持不变" : "AccessKeySecret"}
                autoComplete="new-password"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">接口地址</span>
              <Input
                value={form.aliyun.endpoint}
                onChange={(e) => patch("aliyun", { ...form.aliyun, endpoint: e.target.value })}
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">地域</span>
              <Input
                value={form.aliyun.region}
                onChange={(e) => patch("aliyun", { ...form.aliyun, region: e.target.value })}
              />
            </label>
          </div>
        )}

        <label className="flex cursor-pointer items-center justify-between gap-4 border-t border-border pt-3">
          <div>
            <div className="text-[13px] font-medium">云端异常时放行</div>
            <p className="mt-0.5 text-xs text-muted-foreground">关闭后云审核不可用时会拒绝发布，更严格但可能影响发帖。</p>
          </div>
          <input
            type="checkbox"
            checked={form.failOpen}
            onChange={(e) => patch("failOpen", e.target.checked)}
            className="size-4 rounded border-border accent-[var(--primary)]"
          />
        </label>
      </div>

      <div className="space-y-3 rounded-xl border border-dashed border-border p-4">
        <div className="text-sm font-medium">策略测试</div>
        <p className="text-xs text-muted-foreground">使用已保存的策略检测文本，修改后请先保存。</p>
        <Textarea value={testText} onChange={(e) => setTestText(e.target.value)} rows={3} placeholder="输入一段文本进行检测" className="text-[13px]" />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" className="h-8 rounded-lg px-3" disabled={testing} onClick={runTest}>
            {testing ? "检测中…" : "开始检测"}
          </Button>
          {testResult && (
            <span
              className={cn(
                "text-xs",
                testResult.error ? "text-amber-600" : testResult.blocked ? "text-destructive" : "text-emerald-600",
              )}
            >
              {testResult.error
                ? `审核服务异常：${testResult.error}`
                : testResult.blocked
                  ? `已拦截${testResult.reason ? "：" + testResult.reason : ""}`
                  : "通过"}
            </span>
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <Button disabled={saving} onClick={save} className="h-9 rounded-lg px-5">
          {saving ? "保存中…" : "保存策略"}
        </Button>
      </div>
    </div>
  )
}
