import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import {
  ArrowUpRight,
  BadgeCheck,
  Boxes,
  Check,
  Download,
  ExternalLink,
  PackageCheck,
  RefreshCw,
  Save,
  Settings2,
  Shield,
  Star,
  Store,
  Users,
  X,
} from "lucide-react"
import { api } from "@/lib/api"
import type {
  AppCenterAppRecord,
  AppCenterDeveloper,
  AppCenterMeta,
  AppCenterOverview,
  AppCenterSettings,
  OfficialApp,
} from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { useToast } from "@/components/Toast"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Spinner } from "@/components/Spinner"
import { numberShort, timeAgo } from "@/lib/format"

const BASE = "/plugins/app-center"
const APP_STATUS: Record<string, { label: string; tone: string }> = {
  draft: { label: "草稿", tone: "text-muted-foreground" },
  pending: { label: "待审核", tone: "text-amber-600 dark:text-amber-400" },
  published: { label: "已发布", tone: "text-emerald-600 dark:text-emerald-400" },
  rejected: { label: "未通过", tone: "text-destructive" },
  archived: { label: "已归档", tone: "text-muted-foreground" },
}
const DEV_STATUS: Record<string, { label: string; tone: string }> = {
  pending: { label: "待审核", tone: "text-amber-600 dark:text-amber-400" },
  approved: { label: "已认证", tone: "text-emerald-600 dark:text-emerald-400" },
  rejected: { label: "未通过", tone: "text-destructive" },
  revoked: { label: "已撤销", tone: "text-destructive" },
}

export function AppsSection({ mode }: { mode: AppCenterMeta["mode"] | null }) {
  const { user, refreshSite } = useApp()
  const isHub = mode === "hub"
  const toast = useToast()
  const canManage = !!user && (user.role === "admin" || !!user.permissions?.includes("*") || !!user.permissions?.includes("apps.manage"))
  const canReview = !!user && (user.role === "admin" || !!user.permissions?.includes("*") || !!user.permissions?.includes("apps.review"))

  const [overview, setOverview] = useState<AppCenterOverview | null>(null)
  const [extensions, setExtensions] = useState<OfficialApp[] | null>(null)
  const [settings, setSettings] = useState<AppCenterSettings | null>(null)
  const [developers, setDevelopers] = useState<AppCenterDeveloper[] | null>(null)
  const [apps, setApps] = useState<AppCenterAppRecord[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState("")
  const [runtimePlugins, setRuntimePlugins] = useState<OfficialApp[]>([])
  const [runtimeZip, setRuntimeZip] = useState<File | null>(null)
  const [installing, setInstalling] = useState(false)
  const showReview = isHub && canReview
  const [tab, setTab] = useState(showReview ? "review" : canManage ? "extensions" : "review")

  async function load() {
    setLoading(true)
    const [overviewData, extensionData, settingsData, developerData, appData] = await Promise.all([
      isHub ? api<AppCenterOverview>(`${BASE}/admin/overview`).catch(() => null) : Promise.resolve(null),
      canManage
        ? Promise.all([
            api<{ items: OfficialApp[] }>(`${BASE}/admin/extensions`).catch(() => null),
            api<OfficialApp[]>("/admin/plugins/runtime").catch(() => [] as OfficialApp[]),
          ]).then(([ext, runtime]) => ({ ext, runtime }))
        : Promise.resolve(null),
      canManage ? api<AppCenterSettings>(`${BASE}/admin/settings`).catch(() => null) : Promise.resolve(null),
      canReview ? api<{ items: AppCenterDeveloper[] }>(`${BASE}/admin/developers`).catch(() => null) : Promise.resolve(null),
      canReview ? api<{ items: AppCenterAppRecord[] }>(`${BASE}/admin/apps`).catch(() => null) : Promise.resolve(null),
    ])
    setOverview(overviewData)
    setExtensions(extensionData?.ext?.items ?? null)
    setRuntimePlugins(extensionData?.runtime ?? [])
    setSettings(settingsData)
    setDevelopers(developerData?.items ?? null)
    setApps(appData?.items ?? null)
    setLoading(false)
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManage, canReview, isHub])

  const pendingApps = useMemo(() => (apps || []).filter((app) => app.status === "pending"), [apps])
  const pendingVersions = useMemo(
    () => (apps || []).flatMap((app) => (app.versions || []).filter((version) => version.status === "pending").map((version) => ({ app, version }))),
    [apps],
  )
  const pendingDevelopers = useMemo(() => (developers || []).filter((item) => item.status === "pending"), [developers])
  const reviewCount = pendingApps.length + pendingVersions.length + pendingDevelopers.length

  async function toggleExtension(app: OfficialApp) {
    setSaving(app.id)
    try {
      const next = await api<OfficialApp>(`${BASE}/admin/extensions/${encodeURIComponent(app.id)}`, {
        method: "PUT",
        json: { enabled: !app.enabled },
      })
      setExtensions((current) => (current || []).map((item) => (item.id === next.id ? next : item)))
      await refreshSite()
      toast.success(next.enabled ? `${next.name}已启用` : `${next.name}已停用`)
    } catch (error: any) {
      toast.error(error.message || "更新扩展状态失败")
    } finally {
      setSaving("")
    }
  }

  async function toggleRuntimePlugin(app: OfficialApp) {
    setSaving(app.id)
    try {
      const next = await api<OfficialApp>(`/admin/plugins/runtime/${encodeURIComponent(app.id)}`, {
        method: "PUT",
        json: { enabled: !app.enabled },
      })
      setRuntimePlugins((current) => current.map((item) => (item.id === next.id ? next : item)))
      await refreshSite()
      toast.success(next.enabled ? `${next.name}已启用` : `${next.name}已停用`)
    } catch (error: any) {
      toast.error(error.message || "更新插件状态失败")
    } finally {
      setSaving("")
    }
  }

  async function installRuntimePlugin() {
    if (!runtimeZip) {
      toast.error("请选择插件 ZIP 包")
      return
    }
    const form = new FormData()
    form.append("file", runtimeZip)
    setInstalling(true)
    try {
      await api("/admin/plugins/runtime", { method: "POST", body: form })
      toast.success("JS 插件已安装并启用")
      setRuntimeZip(null)
      await load()
      await refreshSite()
    } catch (error: any) {
      toast.error(error.message || "插件安装失败")
    } finally {
      setInstalling(false)
    }
  }

  async function uninstallRuntimePlugin(app: OfficialApp) {
    if (!window.confirm(`卸载 ${app.name}？磁盘文件会保留，可重新安装。`)) return
    setSaving(app.id)
    try {
      await api(`/admin/plugins/runtime/${encodeURIComponent(app.id)}`, { method: "DELETE" })
      await load()
      await refreshSite()
      toast.success("插件已卸载")
    } catch (error: any) {
      toast.error(error.message || "卸载失败")
    } finally {
      setSaving("")
    }
  }

  async function toggleFeatured(app: AppCenterAppRecord) {
    setSaving(`featured-${app.id}`)
    try {
      const next = await api<AppCenterAppRecord>(`${BASE}/admin/apps/${app.id}`, { method: "PUT", json: { featured: !app.featured } })
      setApps((current) => (current || []).map((item) => (item.id === next.id ? next : item)))
      toast.success(next.featured ? "已设为推荐" : "已取消推荐")
    } catch (error: any) {
      toast.error(error.message || "更新推荐状态失败")
    } finally {
      setSaving("")
    }
  }

  async function saveSettings(event: React.FormEvent) {
    event.preventDefault()
    if (!settings) return
    setSaving("settings")
    try {
      const next = await api<AppCenterSettings>(`${BASE}/admin/settings`, { method: "PUT", json: settings })
      setSettings(next)
      toast.success("应用中心设置已保存")
      await load()
    } catch (error: any) {
      toast.error(error.message || "保存设置失败")
    } finally {
      setSaving("")
    }
  }

  const builtins = (extensions || []).filter((item) => !item.runtime)
  const zipPlugins = isHub ? (extensions || []).filter((item) => item.runtime) : runtimePlugins
  const enabledCount = (isHub ? extensions || [] : [...builtins, ...runtimePlugins]).filter((item) => item.enabled).length
  const activeTab = !showReview && (tab === "review" || tab === "apps" || tab === "developers") ? (canManage ? "extensions" : "review") : tab

  if (loading && !overview && (extensions === null || !canManage)) return <Spinner />

  return (
    <div className="w-full min-w-0 max-w-4xl space-y-5">
      {isHub ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
          <Stat label="待审开发者" value={overview?.pendingDevelopers || 0} icon={Users} />
          <Stat label="待审应用" value={overview?.pendingApps || 0} icon={Boxes} />
          <Stat label="待审版本" value={overview?.pendingVersions || 0} icon={RefreshCw} />
          <Stat label="累计下载" value={overview?.downloads || 0} icon={Download} />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
          <Stat label="内置扩展" value={builtins.length} icon={PackageCheck} />
          <Stat label="ZIP 插件" value={zipPlugins.length} icon={Boxes} />
          <Stat label="已启用" value={enabledCount} icon={Check} />
        </div>
      )}

      <Tabs value={activeTab} onValueChange={setTab} className="min-w-0">
        <div className="max-w-full overflow-x-auto pb-1">
          <TabsList className="h-auto w-max min-w-full flex-nowrap justify-start rounded-xl bg-secondary/60 p-1">
            {showReview && (
              <TabsTrigger value="review" className="shrink-0 gap-1.5">
                <Shield className="size-3.5" /> 发布审核
                {reviewCount > 0 && <span className="rounded-full bg-primary px-1.5 text-[10px] text-primary-foreground">{reviewCount}</span>}
              </TabsTrigger>
            )}
            {showReview && <TabsTrigger value="apps" className="shrink-0 gap-1.5"><Store className="size-3.5" /> 应用库</TabsTrigger>}
            {showReview && <TabsTrigger value="developers" className="shrink-0 gap-1.5"><BadgeCheck className="size-3.5" /> 开发者认证</TabsTrigger>}
            {canManage && <TabsTrigger value="extensions" className="shrink-0 gap-1.5"><PackageCheck className="size-3.5" /> 内置扩展</TabsTrigger>}
            {canManage && <TabsTrigger value="settings" className="shrink-0 gap-1.5"><Settings2 className="size-3.5" /> 设置</TabsTrigger>}
          </TabsList>
        </div>

        {showReview && (
          <TabsContent value="review">
            {pendingApps.length + pendingVersions.length + pendingDevelopers.length === 0 ? (
              <EmptyNote text="当前没有待审核内容。" />
            ) : (
              <div className="space-y-6">
                {pendingDevelopers.length > 0 && (
                  <section>
                    <h3 className="text-sm font-medium">开发者认证</h3>
                    <div className="mt-2 space-y-3">
                      {pendingDevelopers.map((developer) => (
                        <DeveloperReview key={developer.id} developer={developer} onDone={load} />
                      ))}
                    </div>
                  </section>
                )}
                {pendingApps.length > 0 && (
                  <section>
                    <h3 className="text-sm font-medium">新应用</h3>
                    <div className="mt-2 space-y-3">
                      {pendingApps.map((app) => (
                        <AppReview key={app.id} app={app} onDone={load} />
                      ))}
                    </div>
                  </section>
                )}
                {pendingVersions.length > 0 && (
                  <section>
                    <h3 className="text-sm font-medium">版本更新</h3>
                    <div className="mt-2 space-y-3">
                      {pendingVersions.map(({ app, version }) => (
                        <VersionReview key={version.id} app={app} version={version} onDone={load} />
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}
          </TabsContent>
        )}

        {showReview && (
          <TabsContent value="apps">
            {!apps || apps.length === 0 ? (
              <EmptyNote text="应用库还没有内容。" />
            ) : (
              <div className="space-y-2">
                {apps.map((app) => (
                  <div key={app.id} className="rounded-xl border border-border bg-card p-3 sm:p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] text-muted-foreground">{app.kind === "theme" ? "主题" : "插件"}</span>
                          <p className="min-w-0 break-words text-sm font-medium">{app.name}</p>
                          <span className={`text-[11px] ${APP_STATUS[app.status]?.tone || ""}`}>{APP_STATUS[app.status]?.label || app.status}</span>
                          {app.featured && <Badge variant="coral">推荐</Badge>}
                        </div>
                        <p className="mt-1 break-words text-[11px] text-muted-foreground [overflow-wrap:anywhere]">
                          /{app.slug} · {app.owner?.nickname || app.owner?.username || "未知作者"} · {numberShort(app.downloads)} 下载
                        </p>
                        <p className="mt-1.5 break-words text-xs text-muted-foreground">{app.summary}</p>
                      </div>
                      <div className={`grid w-full gap-2 sm:flex sm:w-auto sm:flex-wrap ${app.status === "published" ? "grid-cols-2" : "grid-cols-1"}`}>
                        <Button
                          type="button"
                          size="sm"
                          variant={app.featured ? "secondary" : "outline"}
                          disabled={saving === `featured-${app.id}`}
                          onClick={() => toggleFeatured(app)}
                          className="w-full sm:w-auto"
                        >
                          <Star className={app.featured ? "fill-current" : ""} /> {app.featured ? "取消推荐" : "推荐"}
                        </Button>
                        {app.status === "published" && (
                          <Button asChild size="sm" variant="ghost" className="w-full sm:w-auto">
                            <Link to={`/apps/${app.slug}`} target="_blank">查看 <ArrowUpRight /></Link>
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        )}

        {showReview && (
          <TabsContent value="developers">
            {!developers || developers.length === 0 ? (
              <EmptyNote text="还没有开发者认证记录。" />
            ) : (
              <div className="space-y-2">
                {developers.map((developer) => (
                  <DeveloperRow key={developer.id} developer={developer} onDone={load} />
                ))}
              </div>
            )}
          </TabsContent>
        )}

        {canManage && (
          <TabsContent value="extensions">
            <div className="space-y-3">
              {builtins.map((app) => (
                <section key={app.id} className="rounded-xl border border-border bg-card p-3 sm:p-4">
                  <div className="flex flex-wrap items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary">
                      <PackageCheck className="size-[18px] text-muted-foreground" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="min-w-0 break-words text-sm font-semibold">{app.name}</h2>
                        <Badge variant="secondary" className="text-[10px]">官方</Badge>
                        {app.system && <Badge variant="outline" className="text-[10px]">系统</Badge>}
                        <span className="font-mono text-[11px] text-muted-foreground">v{app.version}</span>
                      </div>
                      <p className="mt-1.5 break-words text-xs leading-relaxed text-muted-foreground">{app.description}</p>
                      <p className="mt-1.5 break-all font-mono text-[11px] text-muted-foreground/70">{app.id}</p>
                    </div>
                    <div className="flex w-full flex-col gap-2 sm:w-auto">
                      <Button
                        variant={app.enabled ? "outline" : "default"}
                        size="sm"
                        disabled={saving !== "" || app.system}
                        onClick={() => toggleExtension(app)}
                        title={app.system ? "系统插件不可停用" : undefined}
                        className="w-full sm:w-auto"
                      >
                        {saving === app.id ? "保存中…" : app.system ? "始终启用" : app.enabled ? "停用" : "启用"}
                      </Button>
                    </div>
                  </div>
                  {app.enabled && app.navigation && (
                    <div className="mt-3 border-t border-border pt-2">
                      <Button asChild variant="ghost" size="sm" className="-ml-2">
                        <Link to={app.navigation.path}>打开{app.navigation.label} <ExternalLink /></Link>
                      </Button>
                    </div>
                  )}
                </section>
              ))}
              {zipPlugins.length > 0 && (
                <section className="space-y-2">
                  <h2 className="px-1 text-sm font-semibold">已安装的 ZIP 插件</h2>
                  {zipPlugins.map((app) => (
                    <div key={app.id} className="rounded-xl border border-border bg-card p-3 sm:p-4">
                      <div className="flex flex-wrap items-start gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary">
                          <Boxes className="size-[18px] text-muted-foreground" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="min-w-0 break-words text-sm font-semibold">{app.name}</h2>
                            <Badge variant="outline" className="text-[10px]">ZIP 插件</Badge>
                            {!!app.apiVersion && <Badge variant="outline" className="text-[10px]">API v{app.apiVersion}</Badge>}
                            <span className="font-mono text-[11px] text-muted-foreground">v{app.version}</span>
                          </div>
                          <p className="mt-1.5 break-words text-xs leading-relaxed text-muted-foreground">{app.description}</p>
                          <p className="mt-1.5 break-all font-mono text-[11px] text-muted-foreground/70">{app.id}</p>
                        </div>
                        <div className="flex w-full flex-col gap-2 sm:w-auto">
                          <Button
                            variant={app.enabled ? "outline" : "default"}
                            size="sm"
                            disabled={saving !== "" || (isHub && !!app.system)}
                            onClick={() => (isHub ? toggleExtension(app) : toggleRuntimePlugin(app))}
                            className="w-full sm:w-auto"
                          >
                            {saving === app.id ? "保存中…" : app.enabled ? "停用" : "启用"}
                          </Button>
                          {!isHub && (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={saving !== ""}
                              onClick={() => uninstallRuntimePlugin(app)}
                              className="w-full text-destructive hover:text-destructive sm:w-auto"
                            >
                              卸载
                            </Button>
                          )}
                        </div>
                      </div>
                      {app.enabled && app.navigation && (
                        <div className="mt-3 border-t border-border pt-2">
                          <Button asChild variant="ghost" size="sm" className="-ml-2">
                            <Link to={app.navigation.path}>打开{app.navigation.label} <ExternalLink /></Link>
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </section>
              )}
              <section className="rounded-xl border border-dashed border-border bg-card p-3 sm:p-4">
                <div className="flex items-center gap-2">
                  <Boxes className="size-[18px] text-muted-foreground" />
                  <h2 className="text-sm font-semibold">安装 JS 插件</h2>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  上传单个 ZIP（包含 manifest.json 与入口脚本）即可热安装，无需重启或重新编译 Tide。插件声明 apiVersion，宿主保持向后兼容。
                </p>
                <div className="mt-3 space-y-1.5">
                  <Label htmlFor="runtime-zip">插件 ZIP 包</Label>
                  <Input
                    id="runtime-zip"
                    type="file"
                    accept=".zip,application/zip"
                    onChange={(event) => setRuntimeZip(event.target.files?.[0] ?? null)}
                  />
                  <p className="text-[11px] leading-relaxed text-muted-foreground">包内默认入口为 main.js；解压上限 8MB，文件数上限 128。</p>
                </div>
                <Button
                  size="sm"
                  className="mt-3 w-full sm:w-auto"
                  disabled={installing || !runtimeZip}
                  onClick={installRuntimePlugin}
                >
                  {installing ? "安装中…" : "安装并启用"}
                </Button>
              </section>
              <p className="px-1 text-xs leading-relaxed text-muted-foreground">
                内置扩展随 Tide 编译并通过版本验证，启停立即生效；系统插件承载应用中心入口，始终启用。
              </p>
            </div>
          </TabsContent>
        )}

        {canManage && settings && (
          <TabsContent value="settings">
            <form onSubmit={saveSettings} className="w-full min-w-0 max-w-xl space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5">
              <div className="space-y-2">
                <Label>实例模式</Label>
                <div className="grid gap-2 sm:grid-cols-2">
                  <ModeOption
                    active={settings.mode === "client"}
                    title="只读镜像"
                    description="浏览官方目录并下载，认证与发布由官方 Hub 负责。"
                    onClick={() => setSettings({ ...settings, mode: "client" })}
                  />
                  <ModeOption
                    active={settings.mode === "hub"}
                    title="官方 Hub"
                    description="接收开发者认证、应用发布、审核与分发。"
                    onClick={() => setSettings({ ...settings, mode: "hub" })}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>官方 Hub 地址</Label>
                <Input value={settings.hubUrl} onChange={(event) => setSettings({ ...settings, hubUrl: event.target.value })} placeholder="https://bbs.hk0.cc" />
                <p className="text-[11px] text-muted-foreground">仅支持 HTTPS。只读镜像会从这里同步目录。</p>
              </div>
              <div className="space-y-1.5">
                <Label>目录缓存（分钟）</Label>
                <Input
                  type="number"
                  min={1}
                  max={1440}
                  value={settings.cacheMinutes}
                  onChange={(event) => setSettings({ ...settings, cacheMinutes: Number(event.target.value) })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>付费应用抽成（%）</Label>
                <Input
                  type="number"
                  min={0}
                  max={50}
                  value={settings.commissionPercent ?? 20}
                  onChange={(event) => setSettings({ ...settings, commissionPercent: Number(event.target.value) })}
                />
                <p className="text-[11px] text-muted-foreground">0-50%。付费应用下载时平台按此比例抽成，其余归作者。</p>
              </div>
              <div className="flex justify-end">
                <Button type="submit" disabled={saving === "settings"} className="w-full sm:w-auto">
                  <Save /> 保存设置
                </Button>
              </div>
            </form>
          </TabsContent>
        )}
      </Tabs>
    </div>
  )
}

function Stat({ label, value, icon: Icon }: { label: string; value: number; icon: typeof Users }) {
  return (
    <div className="rounded-xl border border-border bg-card p-3.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-muted-foreground">{label}</span>
        <Icon className="size-3.5 text-muted-foreground" />
      </div>
      <p className="mt-2 text-xl font-semibold tabular-nums">{numberShort(value)}</p>
    </div>
  )
}

function EmptyNote({ text }: { text: string }) {
  return <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{text}</div>
}

function ModeOption({ active, title, description, onClick }: { active: boolean; title: string; description: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border p-3 text-left transition-colors ${active ? "border-foreground/40 bg-secondary" : "border-border hover:bg-secondary/40"}`}
    >
      <p className="text-sm font-medium">{title}</p>
      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{description}</p>
    </button>
  )
}

function ReviewActions({ onReview, disabled = false }: { onReview: (action: "approve" | "reject", note: string) => Promise<void>; disabled?: boolean }) {
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState("")
  async function run(action: "approve" | "reject") {
    if (action === "reject" && !note.trim()) return
    setBusy(action)
    try {
      await onReview(action, note.trim())
      setNote("")
    } finally {
      setBusy("")
    }
  }
  return (
    <div className="mt-3 space-y-2 border-t border-border pt-3">
      <Textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="审核说明（拒绝时必填）" className="min-h-16 text-xs" maxLength={500} />
      <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
        <Button type="button" size="sm" variant="outline" className="w-full sm:w-auto" disabled={disabled || busy !== "" || !note.trim()} onClick={() => run("reject")}>
          {busy === "reject" ? "处理中…" : <><X /> 拒绝</>}
        </Button>
        <Button type="button" size="sm" className="w-full sm:w-auto" disabled={disabled || busy !== ""} onClick={() => run("approve")}>
          {busy === "approve" ? "处理中…" : <><Check /> 通过</>}
        </Button>
      </div>
    </div>
  )
}

function DeveloperReview({ developer, onDone }: { developer: AppCenterDeveloper; onDone: () => void }) {
  const toast = useToast()
  async function review(action: "approve" | "reject", note: string) {
    try {
      await api(`${BASE}/admin/developers/${developer.id}`, { method: "PUT", json: { action, note } })
      toast.success(action === "approve" ? "认证已通过" : "认证已拒绝")
      onDone()
    } catch (error: any) {
      toast.error(error.message || "审核失败")
      throw error
    }
  }
  return (
    <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-medium [overflow-wrap:anywhere]">{developer.displayName} <span className="font-normal text-muted-foreground">/ {developer.realName}</span></p>
          <p className="mt-1 break-words text-[11px] text-muted-foreground [overflow-wrap:anywhere]">
            {developer.user?.nickname || developer.user?.username} · {developer.contact} · {timeAgo(developer.createdAt)}
          </p>
        </div>
        <Badge variant="outline">待审核</Badge>
      </div>
      {developer.portfolio && <a href={developer.portfolio} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">作品集 <ArrowUpRight className="size-3" /></a>}
      {developer.experience && <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{developer.experience}</p>}
      <ReviewActions onReview={review} />
    </div>
  )
}

function DeveloperRow({ developer, onDone }: { developer: AppCenterDeveloper; onDone: () => void }) {
  const toast = useToast()
  const [noteOpen, setNoteOpen] = useState(false)
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState("")
  async function act(action: "approve" | "reject" | "revoke") {
    if ((action === "reject" || action === "revoke") && !note.trim()) return
    setBusy(action)
    try {
      await api(`${BASE}/admin/developers/${developer.id}`, { method: "PUT", json: { action, note: note.trim() } })
      toast.success("开发者状态已更新")
      setNote("")
      setNoteOpen(false)
      onDone()
    } catch (error: any) {
      toast.error(error.message || "操作失败")
    } finally {
      setBusy("")
    }
  }
  return (
    <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-medium [overflow-wrap:anywhere]">{developer.displayName} <span className="font-normal text-muted-foreground">/ {developer.realName}</span></p>
          <p className="mt-1 break-words text-[11px] text-muted-foreground [overflow-wrap:anywhere]">
            {developer.user?.nickname || developer.user?.username} · {developer.contact} · {timeAgo(developer.createdAt)}
          </p>
          {developer.reviewNote && <p className="mt-1 break-words text-[11px] text-muted-foreground">说明：{developer.reviewNote}</p>}
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
          <span className={`w-full text-[11px] sm:w-auto ${DEV_STATUS[developer.status]?.tone || ""}`}>{DEV_STATUS[developer.status]?.label || developer.status}</span>
          {developer.status === "pending" && (
            <>
              <Button size="sm" variant="outline" className="flex-1 sm:flex-none" onClick={() => setNoteOpen((value) => !value)}>拒绝</Button>
              <Button size="sm" className="flex-1 sm:flex-none" disabled={busy !== ""} onClick={() => act("approve")}><Check /> 通过</Button>
            </>
          )}
          {developer.status === "approved" && (
            <Button size="sm" variant="outline" className="w-full sm:w-auto" onClick={() => setNoteOpen((value) => !value)}>撤销认证</Button>
          )}
        </div>
      </div>
      {noteOpen && (
        <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3 sm:flex-row">
          <Textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="填写审核说明" className="min-h-10 flex-1 text-xs" maxLength={500} />
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button size="sm" variant="ghost" className="w-full sm:w-auto" onClick={() => setNoteOpen(false)}>取消</Button>
            <Button size="sm" variant="destructive" className="w-full sm:w-auto" disabled={!note.trim() || busy !== ""} onClick={() => act(developer.status === "pending" ? "reject" : "revoke")}>确认</Button>
          </div>
        </div>
      )}
    </div>
  )
}

function AppReview({ app, onDone }: { app: AppCenterAppRecord; onDone: () => void }) {
  const toast = useToast()
  const pending = (app.versions || []).find((version) => version.status === "pending") || app.versions?.[0]
  async function review(action: "approve" | "reject", note: string) {
    try {
      await api(`${BASE}/admin/apps/${app.id}/review`, { method: "PUT", json: { action, note } })
      toast.success(action === "approve" ? "应用已发布" : "应用已拒绝")
      onDone()
    } catch (error: any) {
      toast.error(error.message || "审核失败")
      throw error
    }
  }
  return (
    <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-medium [overflow-wrap:anywhere]">{app.name} <span className="font-normal text-muted-foreground">/{app.slug}</span></p>
          <p className="mt-1 break-words text-[11px] text-muted-foreground [overflow-wrap:anywhere]">
            {app.kind === "theme" ? "主题" : "插件"} · {app.owner?.nickname || app.owner?.username} · {timeAgo(app.createdAt)}
          </p>
          <p className="mt-2 break-words text-xs leading-relaxed text-muted-foreground">{app.summary}</p>
          {pending && (
            <div className="mt-2 rounded-lg bg-secondary/50 p-2.5 text-[11px] text-muted-foreground">
              <p className="break-words [overflow-wrap:anywhere]">版本 v{pending.version} · 兼容 {pending.minTideVersion || "*"} – {pending.maxTideVersion || "最新"}</p>
              <p className="mt-1 break-all font-mono">SHA-256 {pending.sha256}</p>
              <a href={pending.downloadUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 hover:text-foreground">下载包 <ExternalLink className="size-3" /></a>
            </div>
          )}
        </div>
        <Badge variant="outline">待审核</Badge>
      </div>
      <ReviewActions onReview={review} />
    </div>
  )
}

function VersionReview({ app, version, onDone }: { app: AppCenterAppRecord; version: NonNullable<AppCenterAppRecord["versions"]>[number]; onDone: () => void }) {
  const toast = useToast()
  async function review(action: "approve" | "reject", note: string) {
    try {
      await api(`${BASE}/admin/apps/${app.id}/versions/${version.id}/review`, { method: "PUT", json: { action, note } })
      toast.success(action === "approve" ? "版本已发布" : "版本已拒绝")
      onDone()
    } catch (error: any) {
      toast.error(error.message || "审核失败")
      throw error
    }
  }
  return (
    <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-medium [overflow-wrap:anywhere]">{app.name} <span className="font-normal text-muted-foreground">v{version.version}</span></p>
          <p className="mt-1 break-words text-[11px] text-muted-foreground [overflow-wrap:anywhere]">{app.owner?.nickname || app.owner?.username} · {timeAgo(version.createdAt)}</p>
          {version.changelog && <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{version.changelog}</p>}
          <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">SHA-256 {version.sha256}</p>
          <a href={version.downloadUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">下载包 <ExternalLink className="size-3" /></a>
        </div>
        <Badge variant="outline">待审核</Badge>
      </div>
      <ReviewActions onReview={review} />
    </div>
  )
}
