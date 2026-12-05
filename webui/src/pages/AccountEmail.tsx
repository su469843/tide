import { useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { api } from "@/lib/api"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { TideMark } from "@/components/TideMark"

function AccountEmailCard({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  const { site } = useApp()
  return (
    <div className="mx-auto w-full max-w-[420px] py-6 sm:py-12">
      <div className="mb-6 text-center">
        <span className="mx-auto grid size-10 place-items-center rounded-lg bg-primary text-primary-foreground">
          <TideMark className="size-5" />
        </span>
        <h1 className="mt-4 text-[23px] font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      <Card className="gap-0 rounded-xl p-6 shadow-none">{children}</Card>
      <p className="mt-4 text-center text-sm text-muted-foreground">{site?.name || "潮汐 Tide"}</p>
    </div>
  )
}

export function VerifyEmailPage() {
  const { site } = useApp()
  const [params] = useSearchParams()
  const token = params.get("token") || ""
  const [email, setEmail] = useState(params.get("email") || "")
  const [message, setMessage] = useState(params.get("sent") ? "请查收验证邮件，并点击邮件中的链接。" : "")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [verified, setVerified] = useState(false)

  async function verify() {
    setLoading(true)
    setMessage("")
    setError("")
    try {
      await api("/auth/email/verification/confirm", { method: "POST", json: { token } })
      setVerified(true)
      setMessage("邮箱验证成功，现在可以登录。")
    } catch (reason: any) {
      setError(reason?.message || "验证失败")
    } finally {
      setLoading(false)
    }
  }

  async function resend(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setMessage("")
    setError("")
    try {
      const result = await api<{ message: string }>("/auth/email/verification/request", { method: "POST", json: { email } })
      setMessage(result.message)
    } catch (reason: any) {
      setError(reason?.message || "请求失败")
    } finally {
      setLoading(false)
    }
  }

  return (
    <AccountEmailCard title="验证邮箱" description="完成邮箱验证后即可登录社区。">
      <div className="space-y-4">
        {token && !verified && (
          <Button className="w-full" disabled={loading} onClick={() => void verify()}>
            {loading ? "验证中…" : "确认验证邮箱"}
          </Button>
        )}
        {!verified && site?.emailAuth?.registrationVerification && (
          <form onSubmit={resend} className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="verification-email">注册邮箱</Label>
              <Input id="verification-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <Button type="submit" variant="outline" className="w-full" disabled={loading}>
              {loading ? "处理中…" : "重新发送验证邮件"}
            </Button>
          </form>
        )}
        {!site?.emailAuth?.registrationVerification && !token && <p className="text-sm text-muted-foreground">邮箱验证当前未开放。</p>}
        {message && <p className="rounded-md bg-secondary px-3 py-2 text-sm" role="status">{message}</p>}
        {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">{error}</p>}
        <Button asChild variant={verified ? "default" : "ghost"} className="w-full"><Link to="/login">{verified ? "前往登录" : "返回登录"}</Link></Button>
      </div>
    </AccountEmailCard>
  )
}

export function ForgotPasswordPage() {
  const { site } = useApp()
  const [email, setEmail] = useState("")
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError("")
    try {
      const result = await api<{ message: string }>("/auth/password/reset/request", { method: "POST", json: { email } })
      setMessage(result.message)
    } catch (reason: any) {
      setError(reason?.message || "请求失败")
    } finally {
      setLoading(false)
    }
  }

  return (
    <AccountEmailCard title="找回密码" description="输入账号邮箱以申请密码重置链接。">
      {site?.emailAuth?.passwordReset ? (
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="reset-email">注册邮箱</Label>
            <Input id="reset-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          {message && <p className="rounded-md bg-secondary px-3 py-2 text-sm" role="status">{message}</p>}
          {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">{error}</p>}
          <Button type="submit" className="w-full" disabled={loading}>{loading ? "提交中…" : "发送重置邮件"}</Button>
          <Button asChild variant="ghost" className="w-full"><Link to="/login">返回登录</Link></Button>
        </form>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">密码找回当前未开放，请联系站点管理员。</p>
          <Button asChild variant="outline" className="w-full"><Link to="/login">返回登录</Link></Button>
        </div>
      )}
    </AccountEmailCard>
  )
}

export function ResetPasswordPage() {
  const { refreshUser } = useApp()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const token = params.get("token") || ""
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    if (!token) {
      setError("重置链接缺少凭据，请重新申请。")
      return
    }
    if (password !== confirmPassword) {
      setError("两次输入的密码不一致")
      return
    }
    setLoading(true)
    try {
      await api("/auth/password/reset/confirm", { method: "POST", json: { token, password } })
      await refreshUser()
      navigate("/login", { replace: true, state: { message: "密码已重置，请使用新密码登录。" } })
    } catch (reason: any) {
      setError(reason?.message || "密码重置失败")
    } finally {
      setLoading(false)
    }
  }

  return (
    <AccountEmailCard title="设置新密码" description="重置链接有效期为 1 小时，成功后原登录会话将退出。">
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="new-password">新密码</Label>
          <Input id="new-password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm-password">确认新密码</Label>
          <Input id="confirm-password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
        </div>
        {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">{error}</p>}
        <Button type="submit" className="w-full" disabled={loading}>{loading ? "保存中…" : "更新密码"}</Button>
      </form>
    </AccountEmailCard>
  )
}
