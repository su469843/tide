import { useState, type FormEvent } from "react"
import { useNavigate } from "react-router-dom"
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  Database,
  Eye,
  EyeOff,
  FileJson,
  HardDrive,
  Loader2,
  LockKeyhole,
  Server,
  ShieldCheck,
} from "lucide-react"
import { api } from "@/lib/api"
import { useApp } from "@/context/AppContext"
import type { SiteInfo } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { TideMark } from "@/components/TideMark"

type Driver = "sqlite" | "mysql" | "postgres"

const drivers: Array<{ id: Driver; name: string; description: string; detail: string }> = [
  { id: "sqlite", name: "SQLite", description: "零配置，开箱即用", detail: "适合个人社区与快速部署" },
  { id: "mysql", name: "MySQL", description: "常见 Web 数据库", detail: "适合现有 LAMP / LNMP 环境" },
  { id: "postgres", name: "PostgreSQL", description: "可靠的关系数据库", detail: "适合已有 PostgreSQL 基础设施" },
]

export function InstallPage() {
  const { site, refreshSite } = useApp()
  const navigate = useNavigate()
  const [completed, setCompleted] = useState(false)
  const [step, setStep] = useState(1)
  const [driver, setDriver] = useState<Driver>("sqlite")
  const [conn, setConn] = useState({ host: "127.0.0.1", port: "3306", database: "", username: "", password: "", path: "data/tide.db" })
  const [testing, setTesting] = useState(false)
  const [testedFingerprint, setTestedFingerprint] = useState("")
  const [testErr, setTestErr] = useState("")
  const [siteForm, setSiteForm] = useState({ name: "潮汐社区", tagline: "让每一次讨论都泛起涟漪" })
  const [admin, setAdmin] = useState({ username: "admin", email: "", password: "" })
  const [passwordConfirm, setPasswordConfirm] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [showDBPassword, setShowDBPassword] = useState(false)
  const [running, setRunning] = useState(false)
  const [runErr, setRunErr] = useState("")

  const requestBody = { driver, ...conn }
  const fingerprint = JSON.stringify(requestBody)
  const tested = testedFingerprint === fingerprint
  const hasConnectionFields = driver === "sqlite"
    ? Boolean(conn.path.trim())
    : Boolean(conn.host.trim() && conn.port.trim() && conn.database.trim() && conn.username.trim())
  const canNext = hasConnectionFields && (driver === "sqlite" || tested)
  const passwordsMatch = admin.password === passwordConfirm
  const canInstall = Boolean(
    siteForm.name.trim() &&
    admin.username.trim().length >= 2 &&
    admin.email.trim() &&
    admin.password.length >= 8 &&
    passwordsMatch,
  )

  if (site?.installed || completed) {
    return (
      <main className="grid min-h-dvh place-items-center bg-background px-4 py-10">
        <Card className="w-full max-w-md p-8 text-center shadow-sm sm:p-10">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground">
            <CheckCircle2 className="size-7" />
          </span>
          <p className="mt-6 text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">Installation complete</p>
          <h1 className="mt-2 font-display text-2xl font-semibold">站点已完成安装</h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">数据库和管理员已经就绪，可以开始创建你的社区内容。</p>
          <Button className="mt-7 h-11 w-full" onClick={() => navigate("/")}>
            进入社区 <ArrowRight className="size-4" />
          </Button>
        </Card>
      </main>
    )
  }

  function updateConn(key: keyof typeof conn, value: string) {
    setConn((current) => ({ ...current, [key]: value }))
    setTestErr("")
  }

  function pickDriver(next: Driver) {
    setDriver(next)
    setTestErr("")
    if (next === "mysql") setConn((current) => ({ ...current, port: "3306" }))
    if (next === "postgres") setConn((current) => ({ ...current, port: "5432" }))
  }

  async function testConnection() {
    setTesting(true)
    setTestErr("")
    setTestedFingerprint("")
    try {
      await api("/install/test", { json: requestBody })
      setTestedFingerprint(fingerprint)
    } catch (error: any) {
      setTestErr(error.message || "连接失败，请检查数据库参数后重试")
    } finally {
      setTesting(false)
    }
  }

  function continueToSite(event: FormEvent) {
    event.preventDefault()
    if (canNext) setStep(2)
  }

  async function run(event: FormEvent) {
    event.preventDefault()
    if (!canInstall || running) return
    setRunning(true)
    setRunErr("")
    try {
      await api("/install/run", { json: { ...requestBody, site: siteForm, admin } })
      const installedSite = await api<SiteInfo>("/site")
      if (!installedSite.installed) throw new Error("安装已提交，请刷新页面确认安装状态")
      await refreshSite()
      setCompleted(true)
    } catch (error: any) {
      setRunErr(error.message || "安装失败，请检查配置后重试")
      setRunning(false)
    }
  }

  return (
    <main className="min-h-dvh bg-background">
      <div className="mx-auto grid min-h-dvh max-w-6xl lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="flex flex-col border-b border-border px-5 py-7 sm:px-8 lg:border-b-0 lg:border-r lg:px-10 lg:py-12">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
              <TideMark className="size-5" />
            </span>
            <div>
              <p className="font-display text-xl font-semibold tracking-tight">潮汐 Tide</p>
              <p className="text-xs text-muted-foreground">社区安装向导</p>
            </div>
          </div>

          <div className="mt-8 lg:mt-14">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">Setup your community</p>
            <h1 className="mt-3 max-w-xs font-display text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">从一个想法，到一座社区。</h1>
            <p className="mt-4 max-w-xs text-sm leading-6 text-muted-foreground">完成数据库与管理员配置，Tide 会自动创建数据表和初始内容。</p>
          </div>

          <ol className="mt-8 grid grid-cols-2 gap-3 lg:mt-10 lg:grid-cols-1 lg:gap-0" aria-label="安装步骤">
            {["连接数据库", "配置站点"].map((label, index) => {
              const number = index + 1
              const active = step === number
              const complete = step > number
              return (
                <li key={label} className="relative flex items-center gap-3 lg:pb-8" aria-current={active ? "step" : undefined}>
                  {number === 1 && <span className="absolute left-[17px] top-9 hidden h-8 w-px bg-border lg:block" />}
                  <span className={`grid size-9 shrink-0 place-items-center rounded-full border text-sm font-semibold ${active || complete ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-muted-foreground"}`}>
                    {complete ? <Check className="size-4" /> : number}
                  </span>
                  <div>
                    <p className={`text-sm font-medium ${active || complete ? "text-foreground" : "text-muted-foreground"}`}>{label}</p>
                    <p className="mt-0.5 hidden text-xs text-muted-foreground sm:block">{number === 1 ? "选择存储方式" : "站点与管理员"}</p>
                  </div>
                </li>
              )
            })}
          </ol>

          <div className="mt-auto hidden pt-10 lg:block">
            <div className="flex items-start gap-3 rounded-xl bg-muted/60 p-4 text-xs leading-5 text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-foreground" />
              <p>配置仅保存在当前服务器。数据库密码会写入受保护的本地配置文件。</p>
            </div>
          </div>
        </aside>

        <section className="flex items-center px-4 py-8 sm:px-8 sm:py-12 lg:px-14">
          <div className="mx-auto w-full max-w-2xl">
            {step === 1 ? (
              <form onSubmit={continueToSite} className="space-y-7">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">步骤 1 / 2</p>
                  <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight sm:text-3xl">选择数据存储方式</h2>
                  <p className="mt-3 text-sm leading-6 text-muted-foreground">不确定如何选择时，SQLite 是简单可靠的默认方案。</p>
                </div>

                <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="数据库类型">
                  {drivers.map((item) => {
                    const selected = driver === item.id
                    const Icon = item.id === "sqlite" ? HardDrive : item.id === "mysql" ? Database : Server
                    return (
                      <button
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        key={item.id}
                        onClick={() => pickDriver(item.id)}
                        className={`relative min-h-32 cursor-pointer rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selected ? "border-primary bg-accent/60" : "border-border bg-card hover:bg-accent/40"}`}
                      >
                        <span className="flex items-center justify-between">
                          <Icon className="size-5" />
                          <span className={`grid size-5 place-items-center rounded-full border ${selected ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>
                            {selected && <Check className="size-3" />}
                          </span>
                        </span>
                        <span className="mt-4 block text-sm font-semibold">{item.name}</span>
                        <span className="mt-1 block text-xs leading-5 text-muted-foreground">{item.description}</span>
                      </button>
                    )
                  })}
                </div>

                <Card className="space-y-5 p-5 shadow-none sm:p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-semibold">{drivers.find((item) => item.id === driver)?.name} 连接信息</h3>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">{drivers.find((item) => item.id === driver)?.detail}</p>
                    </div>
                    <span className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">必需</span>
                  </div>

                  {driver === "sqlite" ? (
                    <div className="space-y-2">
                      <Label htmlFor="path">数据文件路径</Label>
                      <Input id="path" className="h-11" value={conn.path} onChange={(event) => updateConn("path", event.target.value)} required />
                      <p className="text-xs leading-5 text-muted-foreground">相对路径以程序运行目录为基准，请确保目录可写并纳入定期备份。</p>
                    </div>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="host">主机地址</Label>
                        <Input id="host" className="h-11" value={conn.host} onChange={(event) => updateConn("host", event.target.value)} autoComplete="off" required />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="port">端口</Label>
                        <Input id="port" className="h-11" inputMode="numeric" value={conn.port} onChange={(event) => updateConn("port", event.target.value)} required />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="username">数据库用户</Label>
                        <Input id="username" className="h-11" value={conn.username} onChange={(event) => updateConn("username", event.target.value)} autoComplete="off" required />
                      </div>
                      <div className="space-y-2 sm:col-span-2">
                        <Label htmlFor="password">数据库密码</Label>
                        <div className="relative">
                          <Input id="password" className="h-11 pr-12" type={showDBPassword ? "text" : "password"} value={conn.password} onChange={(event) => updateConn("password", event.target.value)} autoComplete="current-password" />
                          <button type="button" className="absolute inset-y-0 right-0 grid w-12 cursor-pointer place-items-center text-muted-foreground hover:text-foreground" onClick={() => setShowDBPassword((value) => !value)} aria-label={showDBPassword ? "隐藏数据库密码" : "显示数据库密码"}>
                            {showDBPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {driver !== "sqlite" && (
                    <div className="border-t border-border pt-5">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        <Button type="button" variant="outline" className="h-11 sm:min-w-32" onClick={testConnection} disabled={testing || !hasConnectionFields}>
                          {testing ? <Loader2 className="size-4 animate-spin" /> : <Database className="size-4" />}
                          {testing ? "正在连接" : "测试连接"}
                        </Button>
                        {tested && <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400" role="status"><CheckCircle2 className="size-4" /> 当前参数连接成功</p>}
                        {!tested && !testing && <p className="text-xs text-muted-foreground">继续前需要验证当前连接参数</p>}
                      </div>
                    </div>
                  )}
                  {testErr && <p className="rounded-lg bg-destructive/10 px-3 py-2.5 text-sm leading-5 text-destructive" role="alert">{testErr}</p>}
                </Card>

                <div className="flex items-center justify-between gap-4">
                  <p className="hidden text-xs text-muted-foreground sm:block">下一步：设置站点与管理员</p>
                  <Button type="submit" className="h-11 w-full sm:w-auto" disabled={!canNext}>
                    继续配置 <ArrowRight className="size-4" />
                  </Button>
                </div>
              </form>
            ) : (
              <form onSubmit={run} className="space-y-7" aria-busy={running}>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">步骤 2 / 2</p>
                  <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight sm:text-3xl">完善站点与管理员</h2>
                  <p className="mt-3 text-sm leading-6 text-muted-foreground">站点信息之后可在后台修改，管理员账号用于首次登录。</p>
                </div>

                <Card className="space-y-5 p-5 shadow-none sm:p-6">
                  <div className="flex items-center gap-2 text-sm font-semibold"><FileJson className="size-4" /> 站点信息</div>
                  <div className="space-y-2">
                    <Label htmlFor="siteName">站点名称</Label>
                    <Input id="siteName" className="h-11" value={siteForm.name} onChange={(event) => setSiteForm({ ...siteForm, name: event.target.value })} maxLength={60} required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="tagline">站点标语</Label>
                    <Input id="tagline" className="h-11" value={siteForm.tagline} onChange={(event) => setSiteForm({ ...siteForm, tagline: event.target.value })} maxLength={120} />
                    <p className="text-xs text-muted-foreground">一句简短的介绍，会展示在社区首页。</p>
                  </div>
                </Card>

                <Card className="space-y-5 p-5 shadow-none sm:p-6">
                  <div className="flex items-center gap-2 text-sm font-semibold"><LockKeyhole className="size-4" /> 管理员账号</div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="adminUser">用户名</Label>
                      <Input id="adminUser" className="h-11" value={admin.username} onChange={(event) => setAdmin({ ...admin, username: event.target.value })} minLength={2} maxLength={24} autoComplete="username" required />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="adminEmail">邮箱</Label>
                      <Input id="adminEmail" className="h-11" type="email" value={admin.email} onChange={(event) => setAdmin({ ...admin, email: event.target.value })} autoComplete="email" placeholder="admin@example.com" required />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="adminPass">密码</Label>
                      <div className="relative">
                        <Input id="adminPass" className="h-11 pr-12" type={showPassword ? "text" : "password"} value={admin.password} onChange={(event) => setAdmin({ ...admin, password: event.target.value })} minLength={8} autoComplete="new-password" placeholder="至少 8 位" required />
                        <button type="button" className="absolute inset-y-0 right-0 grid w-12 cursor-pointer place-items-center text-muted-foreground hover:text-foreground" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "隐藏管理员密码" : "显示管理员密码"}>
                          {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                        </button>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="adminPassConfirm">确认密码</Label>
                      <Input id="adminPassConfirm" className="h-11" type={showPassword ? "text" : "password"} value={passwordConfirm} onChange={(event) => setPasswordConfirm(event.target.value)} minLength={8} autoComplete="new-password" required aria-describedby="password-match" />
                    </div>
                  </div>
                  <div id="password-match" className="text-xs" aria-live="polite">
                    {passwordConfirm && !passwordsMatch ? <p className="text-destructive">两次输入的密码不一致</p> : <p className="text-muted-foreground">请使用至少 8 位、与其他服务不同的独立密码。</p>}
                  </div>
                </Card>

                {running && (
                  <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/50 p-4" role="status">
                    <Loader2 className="mt-0.5 size-5 shrink-0 animate-spin" />
                    <div><p className="text-sm font-medium">正在创建你的社区</p><p className="mt-1 text-xs leading-5 text-muted-foreground">正在创建数据表、初始内容和管理员账号，请保持页面打开。</p></div>
                  </div>
                )}
                {runErr && <p className="rounded-lg bg-destructive/10 px-3 py-2.5 text-sm leading-5 text-destructive" role="alert">{runErr}</p>}

                <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <Button type="button" variant="ghost" className="h-11" onClick={() => setStep(1)} disabled={running}>
                    <ChevronLeft className="size-4" /> 返回数据库
                  </Button>
                  <Button type="submit" className="h-11 sm:min-w-40" disabled={running || !canInstall}>
                    {running ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
                    {running ? "正在安装" : "完成安装"}
                  </Button>
                </div>
              </form>
            )}

            <p className="mt-8 text-center text-xs leading-5 text-muted-foreground">配置文件保存在 <code className="rounded bg-muted px-1.5 py-0.5">data/config.json</code>，请妥善备份。</p>
          </div>
        </section>
      </div>
    </main>
  )
}
