import { useRef, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { api } from "@/lib/api"
import type { User } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Empty } from "@/components/Empty"
import { TideMark } from "@/components/TideMark"
import { CaptchaDialog } from "@/components/CaptchaDialog"

export function RegisterPage() {
  const { site, setUser, refreshSite } = useApp()
  const navigate = useNavigate()
  const [username, setUsername] = useState("")
  const [nickname, setNickname] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [qq, setQq] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [captchaOpen, setCaptchaOpen] = useState(false)
  const pendingRef = useRef(false)
  const captchaOn = !!(site?.security?.enabled && site.security.register)

  if (site && !site.registrationOpen) {
    return (
      <Empty
        title="暂未开放注册"
        description="该社区当前已关闭注册，请联系管理员。"
        action={
          <Button asChild variant="outline" size="sm">
            <Link to="/">返回首页</Link>
          </Button>
        }
      />
    )
  }

  async function perform(token: string) {
    setLoading(true)
    try {
      const result = await api<User | { verificationRequired: true }>("/auth/register", { json: { username, nickname, email, password, qq, captchaToken: token } })
      if ("verificationRequired" in result) {
        navigate(`/verify-email?sent=1&email=${encodeURIComponent(email)}`, { replace: true })
        return
      }
      setUser(result)
      await refreshSite()
      navigate("/", { replace: true })
    } catch (e: any) {
      setError(e.message || "注册失败")
    } finally {
      setLoading(false)
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    if (captchaOn) {
      pendingRef.current = true
      setCaptchaOpen(true)
      return
    }
    void perform("")
  }

  return (
    <div className="mx-auto w-full max-w-[380px] py-6 sm:py-12">
      <div className="mb-6 text-center">
        <span className="mx-auto grid size-10 place-items-center rounded-lg bg-primary text-primary-foreground">
          <TideMark className="size-5" />
        </span>
        <h1 className="mt-4 text-[23px] font-semibold tracking-tight">加入 {site?.name || "潮汐 Tide"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">创建账号，开始你的第一次讨论。</p>
      </div>

      <Card className="gap-0 rounded-xl p-6 shadow-none">
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="username">用户名</Label>
            <Input
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="2-24 位，中英文、数字、下划线"
              autoComplete="username"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="nickname">
              昵称 <span className="font-normal text-muted-foreground">（选填）</span>
            </Label>
            <Input id="nickname" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="对外显示的名字" maxLength={32} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">邮箱</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </div>
          {site?.avatarMode === "qq" && (
            <div className="space-y-2">
              <Label htmlFor="qq">
                QQ 号 <span className="font-normal text-muted-foreground">（选填，用于生成头像）</span>
              </Label>
              <Input
                id="qq"
                value={qq}
                onChange={(e) => setQq(e.target.value.replace(/\D/g, "").slice(0, 12))}
                placeholder="留空则使用随机卡通头像"
                inputMode="numeric"
              />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="password">密码</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="至少 8 位"
              autoComplete="new-password"
              required
            />
          </div>
          {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "创建中…" : "创建账号"}
          </Button>
        </form>
      </Card>

      <CaptchaDialog
        open={captchaOpen}
        scene="register"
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
        已有账号？
        <Link to="/login" className="ml-1 font-medium text-foreground underline underline-offset-4">
          去登录
        </Link>
      </p>
    </div>
  )
}
