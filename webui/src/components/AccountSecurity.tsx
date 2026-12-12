import { useEffect, useState } from "react"
import {
  Check,
  Copy,
  Download,
  KeyRound,
  Loader2,
  LogOut,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from "lucide-react"
import { api } from "@/lib/api"
import type { LoginSession, TwoFactorEnableResult, TwoFactorSetup, TwoFactorStatus } from "@/lib/types"
import { useToast } from "@/components/Toast"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

function groupSecret(secret: string) {
  return secret.replace(/(.{4})/g, "$1 ").trim()
}

function describeUserAgent(ua: string) {
  if (!ua) return "未知浏览器"
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "浏览器"
  const os = /Android/.test(ua)
    ? "Android"
    : /iPhone|iPad|iPod/.test(ua)
      ? "iOS"
      : /Mac OS X/.test(ua)
        ? "macOS"
        : /Windows/.test(ua)
          ? "Windows"
          : /Linux/.test(ua)
            ? "Linux"
            : ""
  return os ? `${browser} · ${os}` : browser
}

function formatTime(input: string) {
  const d = new Date(input)
  if (Number.isNaN(d.getTime())) return ""
  return d.toLocaleString("zh-CN", { dateStyle: "medium", timeStyle: "short" })
}

function ErrorBlock({ message }: { message: string }) {
  return (
    <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
      {message}
    </p>
  )
}

function TwoFactorCard() {
  const toast = useToast()
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [open, setOpen] = useState(false)
  const [stage, setStage] = useState<"setup" | "recovery">("setup")
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null)
  const [code, setCode] = useState("")
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([])
  const [err, setErr] = useState("")
  const [busy, setBusy] = useState(false)
  const [disableOpen, setDisableOpen] = useState(false)
  const [password, setPassword] = useState("")
  const [disableErr, setDisableErr] = useState("")

  useEffect(() => {
    api<TwoFactorStatus>("/auth/2fa")
      .then((res) => setEnabled(res.enabled))
      .catch(() => setEnabled(false))
  }, [])

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`${label}已复制`)
    } catch {
      toast.error("复制失败，请手动复制")
    }
  }

  function downloadRecoveryCodes() {
    const content = ["Tide 两步验证恢复码", "每个恢复码仅可使用一次，请妥善保管。", "", ...recoveryCodes].join("\n")
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = "tide-recovery-codes.txt"
    link.click()
    URL.revokeObjectURL(url)
  }

  function resetDialog() {
    setStage("setup")
    setSetup(null)
    setCode("")
    setRecoveryCodes([])
    setErr("")
  }

  async function startSetup() {
    setBusy(true)
    setErr("")
    try {
      const res = await api<TwoFactorSetup>("/auth/2fa/setup", { method: "POST", json: {} })
      setSetup(res)
      setStage("setup")
      setOpen(true)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "获取密钥失败")
    } finally {
      setBusy(false)
    }
  }

  async function enable(e: React.FormEvent) {
    e.preventDefault()
    if (!/^\d{6}$/.test(code.trim())) {
      setErr("请输入 6 位数字验证码")
      return
    }
    setBusy(true)
    setErr("")
    try {
      const res = await api<TwoFactorEnableResult>("/auth/2fa/enable", { json: { code: code.trim() } })
      setRecoveryCodes(res.recoveryCodes)
      setEnabled(true)
      setStage("recovery")
      toast.success("两步验证已开启")
    } catch (e) {
      setErr(e instanceof Error ? e.message : "启用失败")
    } finally {
      setBusy(false)
    }
  }

  async function disable(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setDisableErr("")
    try {
      await api("/auth/2fa/disable", { json: { password } })
      setEnabled(false)
      setDisableOpen(false)
      setPassword("")
      toast.success("两步验证已关闭")
    } catch (e) {
      setDisableErr(e instanceof Error ? e.message : "关闭失败")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="size-4 text-muted-foreground" />
          两步验证
        </CardTitle>
        <CardDescription>使用身份验证器 App 生成动态验证码，在密码之外再加一层保护。</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col gap-3 rounded-xl border border-border/60 bg-secondary/30 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-medium">
              两步验证
              {enabled === null ? (
                <span className="text-xs text-muted-foreground">读取中…</span>
              ) : (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-medium",
                    enabled ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-secondary text-muted-foreground",
                  )}
                >
                  {enabled ? "已开启" : "未开启"}
                </span>
              )}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {enabled ? "登录时需要输入验证器中的 6 位验证码或恢复码。" : "建议开启，防止密码泄露导致账号被盗。"}
            </p>
          </div>
          {enabled ? (
            <Button type="button" variant="outline" size="sm" className="rounded-lg" onClick={() => setDisableOpen(true)}>
              关闭
            </Button>
          ) : (
            <Button type="button" size="sm" className="rounded-lg" onClick={startSetup} disabled={busy || enabled === null}>
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : <KeyRound className="size-3.5" />}
              启用
            </Button>
          )}
        </div>
        <ul className="space-y-1.5 text-xs text-muted-foreground">
          <li>· 支持 Google Authenticator、Microsoft Authenticator、1Password 等 TOTP 应用。</li>
          <li>· 开启后会生成 10 个一次性恢复码，请与验证器分开保存。</li>
        </ul>
      </CardContent>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) resetDialog()
        }}
      >
        <DialogContent>
          {stage === "setup" ? (
            <>
              <DialogHeader>
                <DialogTitle>设置两步验证</DialogTitle>
                <DialogDescription>在验证器 App 中添加以下密钥，然后输入生成的 6 位验证码。</DialogDescription>
              </DialogHeader>
              <form onSubmit={enable} className="space-y-4">
                <div className="space-y-2">
                  <Label>密钥</Label>
                  <div className="flex items-center gap-2">
                    <code className="min-w-0 flex-1 overflow-x-auto rounded-lg bg-secondary px-3 py-2 font-mono text-sm tracking-wider">
                      {setup ? groupSecret(setup.secret) : ""}
                    </code>
                    <Button type="button" variant="outline" size="icon" className="size-9 shrink-0 rounded-lg" onClick={() => setup && copy(setup.secret, "密钥")}>
                      <Copy className="size-4" />
                      <span className="sr-only">复制密钥</span>
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">账户：{setup?.account}</p>
                </div>
                <div className="space-y-2">
                  <Label>otpauth 链接</Label>
                  <div className="flex items-center gap-2">
                    <a
                      href={setup?.otpauthUrl}
                      className="block min-w-0 flex-1 truncate rounded-lg border border-border/60 bg-secondary/40 px-3 py-2 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
                      title={setup?.otpauthUrl}
                    >
                      {setup?.otpauthUrl}
                    </a>
                    <Button type="button" variant="outline" size="icon" className="size-9 shrink-0 rounded-lg" onClick={() => setup && copy(setup.otpauthUrl, "链接")}>
                      <Copy className="size-4" />
                      <span className="sr-only">复制链接</span>
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">手机点开链接可直接添加到验证器；桌面端可复制链接后手动导入。</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="totp-code">6 位验证码</Label>
                  <Input
                    id="totp-code"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="000000"
                    className="text-center font-mono text-lg tracking-[0.4em]"
                    maxLength={6}
                    required
                  />
                </div>
                {err && <ErrorBlock message={err} />}
                <DialogFooter>
                  <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                    取消
                  </Button>
                  <Button type="submit" disabled={busy}>
                    {busy ? "验证中…" : "验证并启用"}
                  </Button>
                </DialogFooter>
              </form>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>保存恢复码</DialogTitle>
                <DialogDescription>每个恢复码仅可使用一次，离开后不再显示，请立即保存。</DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {recoveryCodes.map((item) => (
                  <code key={item} className="rounded-lg bg-secondary px-3 py-2 text-center font-mono text-sm tracking-wide">
                    {item}
                  </code>
                ))}
              </div>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <Button type="button" variant="outline" className="flex-1" onClick={() => copy(recoveryCodes.join("\n"), "恢复码")}>
                  <Copy className="size-4" />
                  复制全部
                </Button>
                <Button type="button" variant="outline" className="flex-1" onClick={downloadRecoveryCodes}>
                  <Download className="size-4" />
                  下载 .txt
                </Button>
              </div>
              <DialogFooter>
                <Button type="button" onClick={() => setOpen(false)}>
                  <Check className="size-4" />
                  我已保存
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={disableOpen}
        onOpenChange={(next) => {
          setDisableOpen(next)
          if (!next) {
            setPassword("")
            setDisableErr("")
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>关闭两步验证</DialogTitle>
            <DialogDescription>关闭后登录只需密码，恢复码也会同时作废。</DialogDescription>
          </DialogHeader>
          <form onSubmit={disable} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="disable-password">登录密码</Label>
              <Input
                id="disable-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                placeholder="确认身份"
                required
              />
            </div>
            {disableErr && <ErrorBlock message={disableErr} />}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setDisableOpen(false)}>
                取消
              </Button>
              <Button type="submit" variant="destructive" disabled={busy}>
                {busy ? "关闭中…" : "确认关闭"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

function SessionsCard() {
  const toast = useToast()
  const [sessions, setSessions] = useState<LoginSession[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [showAll, setShowAll] = useState(false)

  async function load() {
    try {
      const res = await api<LoginSession[]>("/auth/sessions")
      setSessions(res)
    } catch (e) {
      setSessions([])
      toast.error(e instanceof Error ? e.message : "读取登录设备失败")
    }
  }

  useEffect(() => {
    void load()
  }, [])

  async function revoke(session: LoginSession) {
    if (!window.confirm(`确定退出「${describeUserAgent(session.userAgent)}」吗？该设备需要重新登录。`)) return
    setBusy(true)
    try {
      await api(`/auth/sessions/${session.id}`, { method: "DELETE" })
      toast.success("已退出该设备")
      await load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "退出失败")
    } finally {
      setBusy(false)
    }
  }

  async function revokeOthers() {
    if (!window.confirm("确定退出除当前设备外的所有设备吗？其他设备将需要重新登录。")) return
    setBusy(true)
    try {
      const res = await api<{ revoked: number }>("/auth/sessions/revoke-others", { method: "POST", json: {} })
      toast.success(res.revoked > 0 ? `已退出 ${res.revoked} 台设备` : "没有其他登录设备")
      await load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "操作失败")
    } finally {
      setBusy(false)
    }
  }

  const others = (sessions ?? []).filter((item) => !item.current).length
  const visibleSessions = sessions ? (showAll ? sessions : sessions.slice(0, 5)) : []

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <CardTitle className="flex items-center gap-2 text-base">
              <Monitor className="size-4 text-muted-foreground" />
              登录设备
            </CardTitle>
            <CardDescription>查看当前账号的登录会话，可退出不再使用的设备。</CardDescription>
          </div>
          <Button type="button" variant="outline" size="sm" className="rounded-lg" onClick={revokeOthers} disabled={busy || others === 0}>
            <LogOut className="size-3.5" />
            退出其他设备
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {sessions === null ? (
          <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            正在读取登录设备…
          </p>
        ) : sessions.length === 0 ? (
          <p className="rounded-lg bg-secondary/40 px-3 py-2.5 text-sm text-muted-foreground">暂无登录设备记录。</p>
        ) : (
          <ul className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60">
            {visibleSessions.map((session) => (
              <li key={session.id} className="flex flex-col gap-2 bg-card px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-secondary text-muted-foreground">
                    {/Mobile|Android|iPhone|iPad/.test(session.userAgent) ? <Smartphone className="size-4" /> : <Monitor className="size-4" />}
                  </span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      <span className="truncate">{describeUserAgent(session.userAgent)}</span>
                      {session.current && (
                        <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          当前设备
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {session.ip || "未知 IP"} · 登录于 {formatTime(session.createdAt)}
                    </p>
                  </div>
                </div>
                {session.current ? (
                  <span className="text-xs text-muted-foreground sm:shrink-0">使用中</span>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="self-start rounded-lg text-muted-foreground sm:self-auto"
                    onClick={() => revoke(session)}
                    disabled={busy}
                  >
                    <LogOut className="size-3.5" />
                    退出
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {(sessions?.length ?? 0) > 5 && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="mt-2 text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
          >
            {showAll ? "收起设备列表" : `展开其余 ${sessions.length - 5} 台设备`}
          </button>
        )}
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <RefreshCw className="size-3" />
          修改密码后，除当前设备外的会话会自动失效。
        </p>
      </CardContent>
    </Card>
  )
}

export function AccountSecurity() {
  return (
    <div className="space-y-5">
      <TwoFactorCard />
      <SessionsCard />
    </div>
  )
}
