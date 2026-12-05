import { useRef, useState } from "react"
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom"
import { api, ApiError } from "@/lib/api"
import type { AutoCheckinResult, User } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { TideMark } from "@/components/TideMark"
import { CaptchaDialog } from "@/components/CaptchaDialog"
import { notifyAutoCheckin } from "@/components/AutoCheckinNotice"

export function LoginPage() {
  const { site, setUser, refreshSite } = useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const next = params.get("next") || "/"
  const [identity, setIdentity] = useState("")
  const [password, setPassword] = useState("")
  const successMessage = (location.state as { message?: string } | null)?.message || ""
  const [error, setError] = useState("")
  const [verificationRequired, setVerificationRequired] = useState(false)
  const [loading, setLoading] = useState(false)
  const [captchaOpen, setCaptchaOpen] = useState(false)
  const pendingRef = useRef(false)

  async function perform(token: string) {
    setLoading(true)
    try {
      const user = await api<User & { autoCheckin?: AutoCheckinResult }>("/auth/login", { json: { identity, password, captchaToken: token } })
      setUser(user)
      if (user.autoCheckin) notifyAutoCheckin(user.autoCheckin, true)
      await refreshSite()
      navigate(next, { replace: true })
    } catch (e: any) {
      if (token === "" && e instanceof ApiError && e.status === 400 && e.message.includes("安全验证")) {
        pendingRef.current = true
        setCaptchaOpen(true)
        return
      }
      setVerificationRequired(e instanceof ApiError && e.status === 403 && e.message.includes("验证邮箱"))
      setError(e.message || "登录失败")
    } finally {
      setLoading(false)
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    setVerificationRequired(false)
    void perform("")
  }

  return (
    <div className="mx-auto w-full max-w-[380px] py-6 sm:py-12">
      <div className="mb-6 text-center">
        <span className="mx-auto grid size-10 place-items-center rounded-lg bg-primary text-primary-foreground">
          <TideMark className="size-5" />
        </span>
        <h1 className="mt-4 text-[23px] font-semibold tracking-tight">登录 {site?.name || "潮汐 Tide"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">登录后继续参与讨论。</p>
      </div>

      <Card className="gap-0 rounded-xl p-6 shadow-none">
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="identity">用户名或邮箱</Label>
            <Input id="identity" value={identity} onChange={(e) => setIdentity(e.target.value)} autoComplete="username" required />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="password">密码</Label>
              {site?.emailAuth?.passwordReset && <Link to="/forgot-password" className="text-xs text-muted-foreground underline underline-offset-4">忘记密码？</Link>}
            </div>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>
          {successMessage && <p className="rounded-md bg-secondary px-3 py-2 text-sm" role="status">{successMessage}</p>}
          {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
          {verificationRequired && <p className="text-sm"><Link to={`/verify-email${identity.includes("@") ? `?email=${encodeURIComponent(identity)}` : ""}`} className="font-medium underline underline-offset-4">重新发送验证邮件</Link></p>}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "登录中…" : "登录"}
          </Button>
        </form>
      </Card>

      <CaptchaDialog
        open={captchaOpen}
        scene="login"
        onOpenChange={(open) => {
          setCaptchaOpen(open)
          if (!open) pendingRef.current = false
        }}
        onPass={(token) => {
          if (pendingRef.current) {
            pendingRef.current = false
            void perform(token)
          }
        }}
      />

      <p className="mt-4 text-center text-sm text-muted-foreground">
        还没有账号？
        <Link to="/register" className="ml-1 font-medium text-foreground underline underline-offset-4">
          立即注册
        </Link>
      </p>
    </div>
  )
}
