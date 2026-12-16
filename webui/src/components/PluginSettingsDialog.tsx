import { useEffect, useMemo, useState } from "react"
import { Image as ImageIcon, Loader2, Mail, RotateCcw, Save, Send, Webhook } from "lucide-react"
import { api } from "@/lib/api"
import { useToast } from "@/components/Toast"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

const PLUGIN_ID_ALIASES: Record<string, string> = {
  "image-optimizer": "tide_image-optimizer",
  "mail-template": "tide_mail-template",
  "domain-whois": "tide_domain-whois",
  "music-search": "tide_music-search",
}

export function PluginSettingsDialog({
  slug,
  open,
  onOpenChange,
}: {
  slug: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const pluginId = PLUGIN_ID_ALIASES[slug] || slug
  if (pluginId === "tide_image-optimizer") return <ImageSettingsDialog pluginId={pluginId} open={open} onOpenChange={onOpenChange} />
  if (pluginId === "tide_mail-template") return <MailSettingsDialog pluginId={pluginId} open={open} onOpenChange={onOpenChange} />
  if (pluginId === "tide_webhook") return <WebhookSettingsDialog pluginId={pluginId} open={open} onOpenChange={onOpenChange} />
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>插件设置</DialogTitle>
          <DialogDescription>该插件暂无可配置项。</DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  )
}

interface ImageSettings {
  enabled: boolean
  maxWidth: number
  maxHeight: number
  quality: number
}

const IMAGE_LIMITS = { minSide: 320, maxSide: 4096, minQuality: 40, maxQuality: 95 }

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${checked ? "bg-foreground" : "bg-input"}`}
    >
      <span className={`block size-4 rounded-full bg-background transition-transform ${checked ? "translate-x-6" : "translate-x-1"}`} />
    </button>
  )
}

function ImageSettingsDialog({ pluginId, open, onOpenChange }: { pluginId: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const toast = useToast()
  const [settings, setSettings] = useState<ImageSettings>({ enabled: false, maxWidth: 1920, maxHeight: 1920, quality: 82 })
  const [defaults, setDefaults] = useState<ImageSettings>(settings)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    let alive = true
    setLoading(true)
    api<{ settings: ImageSettings; defaults: ImageSettings }>(`/plugins/${pluginId}/admin/settings`)
      .then((data) => {
        if (!alive) return
        setSettings(data.settings)
        setDefaults(data.defaults)
      })
      .catch((reason) => alive && toast.error(reason?.message || "设置读取失败"))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const set = (patch: Partial<ImageSettings>) => setSettings((prev) => ({ ...prev, ...patch }))

  async function save() {
    setSaving(true)
    try {
      const result = await api<{ settings: ImageSettings }>(`/plugins/${pluginId}/admin/settings`, {
        method: "PUT",
        json: settings,
      })
      if (result?.settings) setSettings(result.settings)
      toast.success("图片压缩设置已保存")
      onOpenChange(false)
    } catch (reason: any) {
      toast.error(reason?.message || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ImageIcon className="size-4" /> 图片压缩设置</DialogTitle>
          <DialogDescription>上传图片时按最大边长缩放，并按质量重新编码为 JPEG。</DialogDescription>
        </DialogHeader>
        {loading ? (
          <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin" /> 读取设置…
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center justify-between rounded-lg border border-border px-3.5 py-3">
              <div>
                <p className="text-sm font-medium">启用压缩</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">关闭后保留原图，仅做安全检查。</p>
              </div>
              <Toggle checked={settings.enabled} onChange={(enabled) => set({ enabled })} label="启用压缩" />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>压缩质量</Label>
                <span className="font-mono text-xs tabular-nums text-muted-foreground">{settings.quality}</span>
              </div>
              <input
                type="range"
                min={IMAGE_LIMITS.minQuality}
                max={IMAGE_LIMITS.maxQuality}
                value={settings.quality}
                onChange={(e) => set({ quality: Number(e.target.value) })}
                className="w-full accent-foreground"
              />
              <p className="text-[11px] text-muted-foreground">数值越低体积越小，{IMAGE_LIMITS.minQuality}–{IMAGE_LIMITS.maxQuality}。</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="maxWidth">最大宽度</Label>
                <Input
                  id="maxWidth"
                  type="number"
                  min={IMAGE_LIMITS.minSide}
                  max={IMAGE_LIMITS.maxSide}
                  value={settings.maxWidth}
                  onChange={(e) => set({ maxWidth: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="maxHeight">最大高度</Label>
                <Input
                  id="maxHeight"
                  type="number"
                  min={IMAGE_LIMITS.minSide}
                  max={IMAGE_LIMITS.maxSide}
                  value={settings.maxHeight}
                  onChange={(e) => set({ maxHeight: Number(e.target.value) })}
                />
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">边长范围 {IMAGE_LIMITS.minSide}–{IMAGE_LIMITS.maxSide} 像素，超过上限会等比缩放。</p>
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => setSettings(defaults)} disabled={loading || saving}>
            <RotateCcw /> 恢复默认
          </Button>
          <Button type="button" onClick={save} disabled={loading || saving}>
            {saving ? <Loader2 className="animate-spin" /> : <Save />} 保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

type MailKind = "welcome" | "verify" | "password-reset" | "notification" | "test"
const MAIL_KINDS: { key: MailKind; label: string; vars: string[] }[] = [
  { key: "welcome", label: "欢迎邮件", vars: ["siteName", "nickname", "username", "url"] },
  { key: "verify", label: "邮箱验证", vars: ["siteName", "nickname", "code", "url"] },
  { key: "password-reset", label: "密码找回", vars: ["siteName", "nickname", "url"] },
  { key: "notification", label: "通知邮件", vars: ["siteName", "nickname", "topicTitle", "url"] },
  { key: "test", label: "测试邮件", vars: ["siteName", "url"] },
]

interface MailSettings {
  enabled: boolean
  subjects: Record<string, string>
  bodies: Record<string, string>
}

function MailSettingsDialog({ pluginId, open, onOpenChange }: { pluginId: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const toast = useToast()
  const [kind, setKind] = useState<MailKind>("welcome")
  const [settings, setSettings] = useState<MailSettings>({ enabled: false, subjects: {}, bodies: {} })
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const active = useMemo(() => MAIL_KINDS.find((item) => item.key === kind)!, [kind])

  useEffect(() => {
    if (!open) return
    let alive = true
    setLoading(true)
    setPreview(null)
    api<MailSettings>(`/plugins/${pluginId}/admin/settings`)
      .then((data) => alive && setSettings({ enabled: !!data.enabled, subjects: data.subjects || {}, bodies: data.bodies || {} }))
      .catch((reason) => alive && toast.error(reason?.message || "模板读取失败"))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  function update(field: "subjects" | "bodies", value: string) {
    setSettings((prev) => ({ ...prev, [field]: { ...prev[field], [kind]: value } }))
  }

  async function save() {
    setSaving(true)
    try {
      await api(`/plugins/${pluginId}/admin/settings`, { method: "PUT", json: settings })
      toast.success("邮件模板已保存")
      onOpenChange(false)
    } catch (reason: any) {
      toast.error(reason?.message || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  async function runPreview() {
    setPreviewing(true)
    try {
      const vars: Record<string, string> = {}
      for (const key of active.vars) vars[key] = key === "url" ? "https://example.com" : key === "code" ? "123456" : `示例${key}`
      const result = await api<{ subject: string; html: string }>(`/plugins/${pluginId}/admin/preview`, {
        method: "POST",
        json: { kind, vars },
      })
      setPreview(result)
    } catch (reason: any) {
      toast.error(reason?.message || "预览失败")
    } finally {
      setPreviewing(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-[720px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Mail className="size-4" /> 邮件模板设置</DialogTitle>
          <DialogDescription>自定义各类邮件的主题与正文，使用变量插入动态内容。</DialogDescription>
        </DialogHeader>
        {loading ? (
          <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin" /> 读取模板…
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border border-border px-3.5 py-3">
              <div>
                <p className="text-sm font-medium">启用自定义模板</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">关闭后使用系统默认邮件内容。</p>
              </div>
              <Toggle checked={settings.enabled} onChange={(enabled) => setSettings((prev) => ({ ...prev, enabled }))} label="启用自定义模板" />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {MAIL_KINDS.map((item) => (
                <Button
                  key={item.key}
                  type="button"
                  size="sm"
                  variant={kind === item.key ? "default" : "outline"}
                  onClick={() => {
                    setKind(item.key)
                    setPreview(null)
                  }}
                >
                  {item.label}
                </Button>
              ))}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mail-subject">邮件主题</Label>
              <Input
                id="mail-subject"
                value={settings.subjects[kind] || ""}
                onChange={(e) => update("subjects", e.target.value)}
                placeholder="{{.siteName}} 通知"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mail-body">正文（HTML 模板）</Label>
              <Textarea
                id="mail-body"
                value={settings.bodies[kind] || ""}
                onChange={(e) => update("bodies", e.target.value)}
                className="min-h-40 font-mono text-xs"
                spellCheck={false}
              />
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground">可用变量：</span>
                {active.vars.map((v) => (
                  <code key={v} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">{`{{.${v}}}`}</code>
                ))}
              </div>
            </div>

            {preview && (
              <div className="space-y-2 rounded-lg border border-border p-3">
                <p className="text-xs text-muted-foreground">预览主题：<span className="text-foreground">{preview.subject}</span></p>
                <iframe
                  title="邮件预览"
                  sandbox=""
                  srcDoc={preview.html}
                  className="h-56 w-full rounded-md border border-border bg-white"
                />
              </div>
            )}
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={runPreview} disabled={loading || previewing || saving}>
            {previewing ? <Loader2 className="animate-spin" /> : null} 预览
          </Button>
          <Button type="button" onClick={save} disabled={loading || saving}>
            {saving ? <Loader2 className="animate-spin" /> : <Save />} 保存模板
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}


interface WebhookSettings {
  enabled: boolean
  url: string
  format: string
  chatId: string
  siteUrl: string
  events: { topic: boolean; post: boolean; user: boolean; checkin: boolean }
}

const WEBHOOK_FORMATS: { value: string; label: string }[] = [
  { value: "generic", label: "通用 JSON" },
  { value: "telegram", label: "Telegram" },
  { value: "discord", label: "Discord" },
  { value: "wecom", label: "企业微信" },
  { value: "dingtalk", label: "钉钉" },
  { value: "feishu", label: "飞书" },
]

const WEBHOOK_EVENTS: { key: keyof WebhookSettings["events"]; label: string; desc: string }[] = [
  { key: "topic", label: "新主题", desc: "发帖成功后推送标题、作者与链接" },
  { key: "post", label: "新回复", desc: "回复成功后推送主题楼层与回复者" },
  { key: "user", label: "新成员", desc: "注册成功后推送成员" },
  { key: "checkin", label: "签到", desc: "签到成功后推送连续天数与积分" },
]

function WebhookSettingsDialog({ pluginId, open, onOpenChange }: { pluginId: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const toast = useToast()
  const [settings, setSettings] = useState<WebhookSettings>({
    enabled: false,
    url: "",
    format: "generic",
    chatId: "",
    siteUrl: "",
    events: { topic: true, post: true, user: true, checkin: true },
  })
  const [defaults, setDefaults] = useState<WebhookSettings>(settings)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)

  useEffect(() => {
    if (!open) return
    let alive = true
    setLoading(true)
    api<{ settings: WebhookSettings; defaults: WebhookSettings }>(`/plugins/${pluginId}/admin/settings`)
      .then((data) => {
        if (!alive) return
        setSettings(data.settings)
        setDefaults(data.defaults)
      })
      .catch((reason) => alive && toast.error(reason?.message || "设置读取失败"))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const set = (patch: Partial<WebhookSettings>) => setSettings((prev) => ({ ...prev, ...patch }))
  const setEvent = (key: keyof WebhookSettings["events"], value: boolean) =>
    setSettings((prev) => ({ ...prev, events: { ...prev.events, [key]: value } }))

  async function save() {
    setSaving(true)
    try {
      const result = await api<{ settings: WebhookSettings }>(`/plugins/${pluginId}/admin/settings`, {
        method: "PUT",
        json: settings,
      })
      if (result?.settings) setSettings(result.settings)
      toast.success("事件推送设置已保存")
      onOpenChange(false)
    } catch (reason: any) {
      toast.error(reason?.message || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  async function test() {
    setTesting(true)
    try {
      await api(`/plugins/${pluginId}/admin/test`, { method: "POST" })
      toast.success("测试消息已发送")
    } catch (reason: any) {
      toast.error(reason?.message || "测试推送失败")
    } finally {
      setTesting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[540px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Webhook className="size-4" /> 事件推送设置</DialogTitle>
          <DialogDescription>把论坛事件推送到外部 Webhook；失败只记日志，不影响发帖与注册。</DialogDescription>
        </DialogHeader>
        {loading ? (
          <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin" /> 读取设置…
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center justify-between rounded-lg border border-border px-3.5 py-3">
              <div>
                <p className="text-sm font-medium">启用推送</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">关闭后不再请求 Webhook 地址。</p>
              </div>
              <Toggle checked={settings.enabled} onChange={(enabled) => set({ enabled })} label="启用推送" />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="webhook-format">接收格式</Label>
                <select
                  id="webhook-format"
                  value={settings.format}
                  onChange={(e) => set({ format: e.target.value })}
                  className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {WEBHOOK_FORMATS.map((f) => (
                    <option key={f.value} value={f.value}>{f.label}</option>
                  ))}
                </select>
              </div>
              {settings.format === "telegram" && (
                <div className="space-y-1.5">
                  <Label htmlFor="webhook-chat">Telegram chat_id</Label>
                  <Input
                    id="webhook-chat"
                    value={settings.chatId}
                    onChange={(e) => set({ chatId: e.target.value })}
                    placeholder="-1001234567890"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="webhook-url">Webhook 地址（https）</Label>
              <Input
                id="webhook-url"
                value={settings.url}
                onChange={(e) => set({ url: e.target.value })}
                placeholder="https://example.com/webhook"
                spellCheck={false}
              />
              <p className="text-[11px] text-muted-foreground">
                Telegram 填 sendMessage 接口地址（含 bot token）；其余服务填机器人 Webhook 地址。
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="webhook-site">站点地址（生成链接用，可选）</Label>
              <Input
                id="webhook-site"
                value={settings.siteUrl}
                onChange={(e) => set({ siteUrl: e.target.value })}
                placeholder="https://bbs.example.com"
                spellCheck={false}
              />
            </div>

            <div className="space-y-2">
              <Label>推送哪些事件</Label>
              <div className="grid gap-1.5">
                {WEBHOOK_EVENTS.map((item) => (
                  <label key={item.key} className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5">
                    <span>
                      <span className="block text-sm">{item.label}</span>
                      <span className="block text-[11px] text-muted-foreground">{item.desc}</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.events[item.key]}
                      onChange={(e) => setEvent(item.key, e.target.checked)}
                      className="size-4 accent-foreground"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => setSettings(defaults)} disabled={loading || saving}>
            <RotateCcw /> 恢复默认
          </Button>
          <Button type="button" variant="outline" onClick={test} disabled={loading || saving || testing || !settings.url}>
            {testing ? <Loader2 className="animate-spin" /> : <Send />} 发送测试
          </Button>
          <Button type="button" onClick={save} disabled={loading || saving}>
            {saving ? <Loader2 className="animate-spin" /> : <Save />} 保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
