import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { CheckCircle2, ChevronLeft, Database, Loader2, ShieldCheck } from "lucide-react"
import { api } from "@/lib/api"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { TideMark } from "@/components/TideMark"

type Driver = "sqlite" | "mysql" | "postgres"

export function InstallPage() {
  const { site, refreshSite } = useApp()
  const navigate = useNavigate()
  const [step, setStep] = useState(1)
  const [driver, setDriver] = useState<Driver>("sqlite")
  const [conn, setConn] = useState({ host: "127.0.0.1", port: "3306", database: "", username: "", password: "", path: "data/tide.db" })
  const [testing, setTesting] = useState(false)
  const [tested, setTested] = useState(false)
  const [testErr, setTestErr] = useState("")
  const [siteForm, setSiteForm] = useState({ name: "潮汐社区", tagline: "让每一次讨论都泛起涟漪" })
  const [admin, setAdmin] = useState({ username: "admin", email: "", password: "" })
  const [running, setRunning] = useState(false)
  const [runErr, setRunErr] = useState("")

  if (site?.installed) {
    return (
      <div className="grid min-h-dvh place-items-center px-4">
        <Card className="max-w-md p-8 text-center">
          <CheckCircle2 className="mx-auto size-12 text-primary" />
          <h1 className="mt-4 font-display text-2xl font-semibold">站点已完成安装</h1>
          <p className="mt-2 text-sm text-muted-foreground">无需重复安装，直接进入社区即可。</p>
          <Button className="mt-6" onClick={() => navigate("/")}>
            进入社区
          </Button>
        </Card>
      </div>
    )
  }

  function pickDriver(d: Driver) {
    setDriver(d)
    setTested(false)
    setTestErr("")
    if (d === "mysql") setConn((c) => ({ ...c, port: "3306" }))
    if (d === "postgres") setConn((c) => ({ ...c, port: "5432" }))
  }

  function body() {
    return { driver, ...conn }
  }

  async function testConnection() {
    setTesting(true)
    setTestErr("")
    setTested(false)
    try {
      await api("/install/test", { json: body() })
      setTested(true)
    } catch (e: any) {
      setTestErr(e.message || "连接失败")
    } finally {
      setTesting(false)
    }
  }

  async function run() {
    setRunning(true)
    setRunErr("")
    try {
      await api("/install/run", { json: { ...body(), site: siteForm, admin } })
      await refreshSite()
      navigate("/", { replace: true })
    } catch (e: any) {
      setRunErr(e.message || "安装失败")
    } finally {
      setRunning(false)
    }
  }

  const canNext = driver === "sqlite" || (conn.host && conn.database && conn.username)

  return (
    <div className="min-h-dvh bg-background">
      <div className="tide-hero min-h-dvh">
        <div className="mx-auto flex max-w-3xl flex-col px-4 py-10 sm:py-16">
          <div className="mb-8 flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-primary to-cyan-400 text-primary-foreground shadow-sm">
              <TideMark className="size-5" />
            </span>
            <div>
              <p className="font-display text-xl font-semibold">潮汐社区 · 安装向导</p>
              <p className="text-xs text-muted-foreground">三步完成，几分钟即可上线</p>
            </div>
          </div>

          <div className="mb-6 flex items-center gap-2 text-sm">
            {[1, 2].map((n) => (
              <div key={n} className="flex items-center gap-2">
                <span
                  className={`grid size-7 place-items-center rounded-full text-xs font-semibold ${
                    step >= n ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {step > n ? <CheckCircle2 className="size-4" /> : n}
                </span>
                <span className={step >= n ? "font-medium" : "text-muted-foreground"}>{n === 1 ? "数据库" : "站点与管理员"}</span>
                {n === 1 && <span className="mx-1 h-px w-8 bg-border" />}
              </div>
            ))}
          </div>

          <Card className="p-6 sm:p-8">
            {step === 1 && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-display text-2xl font-semibold">选择数据库</h1>
                  <p className="mt-1 text-sm text-muted-foreground">SQLite 开箱即用；生产环境可选择 MySQL 或 PostgreSQL。</p>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  {(["sqlite", "mysql", "postgres"] as Driver[]).map((d) => (
                    <button
                      key={d}
                      onClick={() => pickDriver(d)}
                      className={`rounded-xl border p-4 text-left transition-colors ${
                        driver === d ? "border-primary bg-primary/8 ring-1 ring-primary/30" : "border-border hover:bg-accent"
                      }`}
                    >
                      <Database className="size-5 text-primary" />
                      <p className="mt-2 font-medium uppercase">{d === "postgres" ? "PostgreSQL" : d}</p>
                      <p className="text-xs text-muted-foreground">
                        {d === "sqlite" ? "单文件，零配置" : d === "mysql" ? "常见 Web 组合" : "功能强大"}
                      </p>
                    </button>
                  ))}
                </div>

                {driver === "sqlite" ? (
                  <div className="space-y-2">
                    <Label htmlFor="path">数据文件路径</Label>
                    <Input id="path" value={conn.path} onChange={(e) => setConn({ ...conn, path: e.target.value })} />
                    <p className="text-xs text-muted-foreground">相对路径以程序运行目录为基准。</p>
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="host">主机</Label>
                      <Input id="host" value={conn.host} onChange={(e) => setConn({ ...conn, host: e.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="port">端口</Label>
                      <Input id="port" value={conn.port} onChange={(e) => setConn({ ...conn, port: e.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="database">数据库名</Label>
                      <Input id="database" value={conn.database} onChange={(e) => setConn({ ...conn, database: e.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="username">用户名</Label>
                      <Input id="username" value={conn.username} onChange={(e) => setConn({ ...conn, username: e.target.value })} />
                    </div>
                    <div className="space-y-2 sm:col-span-2">
                      <Label htmlFor="password">密码</Label>
                      <Input id="password" type="password" value={conn.password} onChange={(e) => setConn({ ...conn, password: e.target.value })} />
                    </div>
                  </div>
                )}

                {driver !== "sqlite" && (
                  <div className="flex items-center gap-3">
                    <Button variant="outline" onClick={testConnection} disabled={testing || !conn.host}>
                      {testing ? <Loader2 className="size-4 animate-spin" /> : null} 测试连接
                    </Button>
                    {tested && (
                      <span className="inline-flex items-center gap-1 text-sm text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="size-4" /> 连接成功
                      </span>
                    )}
                  </div>
                )}
                {testErr && <p className="text-sm text-destructive">{testErr}</p>}

                <div className="flex justify-end">
                  <Button onClick={() => setStep(2)} disabled={!canNext}>
                    下一步
                  </Button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-display text-2xl font-semibold">站点信息</h1>
                  <p className="mt-1 text-sm text-muted-foreground">这些信息随时可以在管理后台修改。</p>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="siteName">站点名称</Label>
                    <Input id="siteName" value={siteForm.name} onChange={(e) => setSiteForm({ ...siteForm, name: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="tagline">站点标语</Label>
                    <Input id="tagline" value={siteForm.tagline} onChange={(e) => setSiteForm({ ...siteForm, tagline: e.target.value })} />
                  </div>
                </div>

                <div className="rounded-xl border border-border p-4">
                  <p className="mb-3 flex items-center gap-2 text-sm font-medium">
                    <ShieldCheck className="size-4 text-primary" /> 管理员账号
                  </p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="adminUser">用户名</Label>
                      <Input id="adminUser" value={admin.username} onChange={(e) => setAdmin({ ...admin, username: e.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="adminEmail">邮箱</Label>
                      <Input id="adminEmail" type="email" value={admin.email} onChange={(e) => setAdmin({ ...admin, email: e.target.value })} />
                    </div>
                    <div className="space-y-2 sm:col-span-2">
                      <Label htmlFor="adminPass">密码</Label>
                      <Input id="adminPass" type="password" value={admin.password} onChange={(e) => setAdmin({ ...admin, password: e.target.value })} placeholder="至少 8 位" />
                    </div>
                  </div>
                </div>

                {runErr && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{runErr}</p>}

                <div className="flex items-center justify-between">
                  <Button variant="ghost" onClick={() => setStep(1)}>
                    <ChevronLeft className="size-4" /> 上一步
                  </Button>
                  <Button onClick={run} disabled={running || !admin.email || admin.password.length < 8}>
                    {running ? "安装中…" : "完成安装"}
                  </Button>
                </div>
              </div>
            )}
          </Card>

          <p className="mt-6 text-center text-xs text-muted-foreground">
            Powered by Tide · 安装完成后所有配置保存在 data/config.json
          </p>
        </div>
      </div>
    </div>
  )
}
