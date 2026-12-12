import { FormEvent, useEffect, useMemo, useState } from "react"
import { Link, Navigate, useParams } from "react-router-dom"
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  Download,
  Github,
  Loader2,
  PackagePlus,
  Palette,
  Plug,
  Search,
  Settings,
  ShieldCheck,
  Store,
  Upload,
  UserRoundCheck,
  XCircle,
} from "lucide-react"
import { api } from "@/lib/api"
import { useApp } from "@/context/AppContext"
import { usePageSEO } from "@/components/RouteMetadata"
import { useToast } from "@/components/Toast"
import { Markdown } from "@/components/Markdown"
import { Empty } from "@/components/Empty"
import { Spinner } from "@/components/Spinner"
import { PluginSettingsDialog } from "@/components/PluginSettingsDialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { numberShort, timeAgo } from "@/lib/format"
import type {
  AppCenterAppDetail,
  AppCenterAppRecord,
  AppCenterCatalog,
  AppCenterCatalogItem,
  AppCenterDeveloper,
  AppCenterMeta,
} from "@/lib/types"

const BASE = "/plugins/app-center"
const KIND_LABEL: Record<string, string> = { plugin: "插件", theme: "主题" }
const APP_STATUS: Record<string, { label: string; tone: string }> = {
  draft: { label: "草稿", tone: "text-muted-foreground" },
  pending: { label: "待审核", tone: "text-amber-600 dark:text-amber-400" },
  published: { label: "已发布", tone: "text-emerald-600 dark:text-emerald-400" },
  rejected: { label: "未通过", tone: "text-destructive" },
  archived: { label: "已归档", tone: "text-muted-foreground" },
}
const DEV_STATUS: Record<string, { label: string; tone: string }> = {
  pending: { label: "审核中", tone: "text-amber-600 dark:text-amber-400" },
  approved: { label: "已认证", tone: "text-emerald-600 dark:text-emerald-400" },
  rejected: { label: "未通过", tone: "text-destructive" },
  revoked: { label: "已撤销", tone: "text-destructive" },
}

function KindIcon({ kind, className = "size-4" }: { kind: string; className?: string }) {
  return kind === "theme" ? <Palette className={className} /> : <Plug className={className} />
}

function useMeta() {
  const [meta, setMeta] = useState<AppCenterMeta | null>(null)
  useEffect(() => {
    api<AppCenterMeta>(`${BASE}/meta`).then(setMeta).catch(() => setMeta(null))
  }, [])
  return meta
}

export function AppCenterPage() {
  usePageSEO({ title: "应用中心", description: "发现并下载 Tide 社区主题与插件。" })
  const meta = useMeta()
  const [fab, setFab] = useState("featured")
  const [featuredCatalog, setFeaturedCatalog] = useState<AppCenterCatalog | null>(null)
  const [allCatalog, setAllCatalog] = useState<AppCenterCatalog | null>(null)
  const [kind, setKind] = useState("")
  const [query, setQuery] = useState("")
  const [applied, setApplied] = useState("")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    let active = true
    setLoading(true)
    setError("")
    const load = (featured: boolean) => {
      const params = new URLSearchParams()
      if (kind) params.set("kind", kind)
      if (applied) params.set("q", applied)
      if (featured) params.set("featured", "1")
      params.set("size", "48")
      return api<AppCenterCatalog>(`${BASE}/catalog?${params.toString()}`)
    }
    Promise.allSettled([load(true), load(false)])
      .then(([featured, all]) => {
        if (!active) return
        setFeaturedCatalog(featured.status === "fulfilled" ? featured.value : null)
        setAllCatalog(all.status === "fulfilled" ? all.value : null)
        if (featured.status === "rejected" && all.status === "rejected") {
          setError("应用目录暂不可用")
        }
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [kind, applied])

  function submitSearch(event: FormEvent) {
    event.preventDefault()
    setApplied(query.trim())
  }

  const featured = useMemo(() => featuredCatalog?.items || [], [featuredCatalog])
  const items = useMemo(() => allCatalog?.items || [], [allCatalog])

  return (
    <div className="mx-auto w-full max-w-[860px]">
      <header className="border-b border-border pb-7">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-[11px] text-muted-foreground">
            <Store className="size-3.5" /> 官方应用目录
          </span>
          {meta?.mode === "hub" ? <Badge variant="outline">Tide Hub</Badge> : <Badge variant="outline">镜像只读</Badge>}
          {meta?.runtime?.jsPlugins && (
            <Badge variant="outline">JS 插件引擎 · API v{meta.runtime.pluginApi}</Badge>
          )}
        </div>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-semibold tracking-tight">应用中心</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
              发现 Tide 社区发布并审核通过的主题与插件。下载包使用 HTTPS 分发，并提供 SHA-256 校验值。
            </p>
          </div>
          {meta?.mode === "hub" && meta?.viewer && (
            <Button asChild>
              <Link to="/apps/developer">
                <PackagePlus /> 开发者中心
              </Link>
            </Button>
          )}
        </div>
        {meta?.mode === "client" && (
          <p className="mt-4 rounded-xl border border-border bg-secondary/40 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
            当前实例只读官方应用目录。认证、发布与审核由官方 Hub 负责，下载仍可直接完成。
          </p>
        )}
      </header>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <form onSubmit={submitSearch} className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} className="pl-10" placeholder="搜索应用、作者或标识" aria-label="搜索应用" />
        </form>
        <div className="flex flex-nowrap gap-1.5 overflow-x-auto pb-1">
          {[
            { value: "", label: "全部" },
            { value: "plugin", label: "插件" },
            { value: "theme", label: "主题" },
          ].map((option) => (
            <Button
              key={option.value}
              type="button"
              size="sm"
              variant={kind === option.value ? "default" : "outline"}
              onClick={() => setKind(option.value)}
              className="shrink-0 whitespace-nowrap"
            >
              {option.label}
            </Button>
          ))}
        </div>
      </div>

      {error ? (
        <Empty title="目录暂不可用" description={error} />
      ) : (
        <Tabs value={fab} onValueChange={setFab} className="mt-6">
          <TabsList>
            <TabsTrigger value="featured">推荐应用</TabsTrigger>
            <TabsTrigger value="all">全部应用</TabsTrigger>
          </TabsList>
          <TabsContent value="featured" className="mt-5">
            {loading && !featuredCatalog ? (
              <Spinner />
            ) : !featuredCatalog ? (
              <Empty title="推荐暂不可用" description="请稍后刷新再试。" />
            ) : featured.length === 0 ? (
              <Empty title="暂无推荐应用" description={applied || kind ? "当前筛选下没有推荐应用。" : "管理员推荐的应用会显示在这里。"} />
            ) : (
              <div className="grid gap-3 md:grid-cols-3">
                {featured.map((item) => (
                  <AppCard key={item.slug} item={item} featured canManage={meta?.viewer?.canManage} />
                ))}
              </div>
            )}
          </TabsContent>
          <TabsContent value="all" className="mt-5">
            {loading && !allCatalog ? (
              <Spinner />
            ) : !allCatalog ? (
              <Empty title="应用目录暂不可用" description="请稍后刷新再试。" />
            ) : items.length === 0 ? (
              <Empty title="没有找到应用" description={applied || kind ? "换一个关键词或分类再试试。" : "官方目录还没有发布应用。"} />
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-medium">全部应用</h2>
                  <span className="text-[11px] text-muted-foreground">{allCatalog.total} 个</span>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {items.map((item) => (
                    <AppCard key={item.slug} item={item} canManage={meta?.viewer?.canManage} />
                  ))}
                </div>
              </>
            )}
          </TabsContent>
        </Tabs>
      )}
    </div>
  )
}

function AppCard({ item, featured = false, canManage = false }: { item: AppCenterCatalogItem; featured?: boolean; canManage?: boolean }) {
  return (
    <Link
      to={`/apps/${item.slug}`}
      className="group flex min-h-[140px] flex-col rounded-xl border border-border p-4 transition-colors hover:border-foreground/25 hover:bg-secondary/30"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary text-foreground">
          <KindIcon kind={item.kind} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-medium group-hover:underline">{item.name}</p>
            {canManage && item.installed && <Badge variant="secondary">已安装</Badge>}
            {item.updateAvailable && <Badge variant="coral">可更新</Badge>}
            {featured && <Badge variant="coral">推荐</Badge>}
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {KIND_LABEL[item.kind] || item.kind} · {item.ownerName} ·{" "}
            {item.updateAvailable ? `v${item.localVersion} → v${item.latestVersion}` : `v${item.localVersion || item.latestVersion}`}
          </p>
        </div>
        <ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </div>
      <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{item.summary}</p>
      <p className="mt-auto pt-3 text-[11px] text-muted-foreground">
        {numberShort(item.downloads)} 次下载
        {item.publishedAt ? ` · ${timeAgo(item.publishedAt)}` : ""}
      </p>
    </Link>
  )
}

export function AppDetailPage() {
  const { slug = "" } = useParams()
  const meta = useMeta()
  const toast = useToast()
  const { user, coinName } = useApp()
  const [data, setData] = useState<{ app: AppCenterAppDetail; mode: string; hubUrl: string; purchased?: boolean } | null>(null)
  const [error, setError] = useState("")
  const [installing, setInstalling] = useState(false)
  const [purchasing, setPurchasing] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  usePageSEO(data ? { title: data.app.name, description: data.app.summary } : { title: "应用详情" })

  function load() {
    setError("")
    return api<{ app: AppCenterAppDetail; mode: string; hubUrl: string; purchased?: boolean }>(`${BASE}/apps/${encodeURIComponent(slug)}`)
      .then(setData)
      .catch((reason) => setError(reason.message || "应用不存在"))
  }

  useEffect(() => {
    setData(null)
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug])

  async function toggleInstall(app: AppCenterAppDetail) {
    setInstalling(true)
    try {
      const action = app.installed ? "uninstall" : "install"
      await api(`${BASE}/apps/${encodeURIComponent(app.slug)}/${action}`, { method: "POST" })
      toast.success(app.installed ? "插件已停用" : "插件已安装并启用")
      await load()
    } catch (reason: any) {
      toast.error(reason?.message || "操作失败")
    } finally {
      setInstalling(false)
    }
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-[720px]">
        <Empty title="应用不存在" description={error} action={<Button asChild variant="outline"><Link to="/apps">返回应用中心</Link></Button>} />
      </div>
    )
  }
  if (!data) return <Spinner />

  const app = data.app
  const locked = (app.priceCoins ?? 0) > 0 && !data.purchased

  async function buy() {
    setPurchasing(true)
    try {
      await api(`${BASE}/apps/${encodeURIComponent(app.slug)}/purchase`, { method: "POST" })
      toast.success("购买成功，开始下载")
      await load()
      window.location.href = `/api${BASE}/apps/${app.slug}/download`
    } catch (reason: any) {
      toast.error(reason?.message || "购买失败")
    } finally {
      setPurchasing(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <Link to="/apps" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3.5" /> 应用中心
      </Link>
      <header className="mt-4 border-b border-border pb-6">
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary">
            <KindIcon kind={app.kind} className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">{app.name}</h1>
              <Badge variant="secondary">{KIND_LABEL[app.kind] || app.kind}</Badge>
              {app.updateAvailable && <Badge variant="coral">可更新至 v{app.versions[0]?.version}</Badge>}
              {app.featured && <Badge variant="coral">推荐</Badge>}
            </div>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{app.summary}</p>
            <p className="mt-2 text-[11px] text-muted-foreground">
              {app.ownerName} · v{app.localVersion || app.versions[0]?.version} · {numberShort(app.downloads)} 次下载
              {app.priceCoins ? ` · ${app.priceCoins} ${coinName}` : " · 免费"}
              {app.license ? ` · ${app.license}` : ""}
            </p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          {app.installable && meta?.viewer?.canManage && (
            <Button onClick={() => toggleInstall(app)} disabled={installing} variant={app.installed ? "outline" : "default"}>
              {installing ? <Loader2 className="animate-spin" /> : app.installed ? <CheckCircle2 /> : <PackagePlus />}
              {app.installed ? "已安装 · 停用" : "一键安装"}
            </Button>
          )}
          {app.installed && app.configurable && meta?.viewer?.canManage && (
            <Button type="button" variant="outline" onClick={() => setSettingsOpen(true)}>
              <Settings /> 设置
            </Button>
          )}
          {locked ? (
            !user ? (
              <Button asChild variant={app.installable && meta?.viewer?.canManage ? "outline" : "default"}>
                <Link to={`/login?next=${encodeURIComponent(`/apps/${app.slug}`)}`}>
                  <Download /> 登录后购买
                </Link>
              </Button>
            ) : (
              <Button
                onClick={buy}
                disabled={purchasing}
                variant={app.installable && meta?.viewer?.canManage ? "outline" : "default"}
              >
                {purchasing ? <Loader2 className="animate-spin" /> : <Download />}
                支付 {app.priceCoins} {coinName} 下载
              </Button>
            )
          ) : (
            <Button asChild variant={app.installable && meta?.viewer?.canManage ? "outline" : "default"}>
              <a href={`/api${BASE}/apps/${app.slug}/download`}>
                <Download /> 下载最新版
              </a>
            </Button>
          )}
          {app.homepage && (
            <Button asChild variant="outline">
              <a href={app.homepage} target="_blank" rel="noopener noreferrer">
                <ArrowUpRight /> 主页
              </a>
            </Button>
          )}
          {app.repoUrl && (
            <Button asChild variant="outline">
              <a href={app.repoUrl} target="_blank" rel="noopener noreferrer">
                <Github /> 仓库
              </a>
            </Button>
          )}
        </div>
      </header>

      <div className="mt-6 space-y-8">
        {app.descriptionHtml ? (
          <Markdown html={app.descriptionHtml} />
        ) : (
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{app.description || "作者暂未填写详细介绍。"}</p>
        )}

        <section>
          <h2 className="text-sm font-medium">版本与校验</h2>
          <div className="mt-3 divide-y divide-border border-y border-border">
            {app.versions.map((release) => (
              <div key={release.version} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">v{release.version}</span>
                    {release.publishedAt && <span className="text-[11px] text-muted-foreground">{timeAgo(release.publishedAt)}</span>}
                  </div>
                  {locked ? (
                    <Button size="sm" variant="outline" onClick={buy} disabled={purchasing}>
                      {purchasing ? <Loader2 className="animate-spin" /> : <Download />} 购买后下载
                    </Button>
                  ) : (
                    <Button asChild size="sm" variant="outline">
                      <a href={`/api${BASE}/apps/${app.slug}/download?version=${encodeURIComponent(release.version)}`}>
                        <Download /> 下载
                      </a>
                    </Button>
                  )}
                </div>
                {release.changelog && <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">{release.changelog}</p>}
                <dl className="mt-2 grid gap-1 text-[11px] text-muted-foreground sm:grid-cols-[72px_minmax(0,1fr)]">
                  <dt>SHA-256</dt>
                  <dd className="break-all font-mono">{release.sha256}</dd>
                  <dt>兼容 Tide</dt>
                  <dd>{release.minTideVersion || "*"} – {release.maxTideVersion || "最新"}</dd>
                </dl>
              </div>
            ))}
          </div>
        </section>

        <p className="rounded-xl border border-border bg-secondary/40 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
          {meta?.viewer?.canManage
            ? app.installable
              ? "该组件已内置在 Tide 中，始终启用，无需手动部署或重新编译。"
              : app.kind === "theme"
                ? "主题包可下载后交由站点管理员部署；下载前请核对 SHA-256。"
                : "该插件以 ZIP 安装包分发。下载后在后台「已安装插件」上传，由内置 JS 引擎热加载，无需重启或重新编译 Tide。"
            : "可下载应用包并核对 SHA-256。安装与配置由站点管理员负责。"}
        </p>
      </div>

      <PluginSettingsDialog slug={app.slug} open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  )
}

export function DeveloperCenterPage() {
  usePageSEO({ title: "开发者中心", robots: "noindex,nofollow" })
  const { user, loading: appLoading } = useApp()
  const meta = useMeta()
  const toast = useToast()
  const [data, setData] = useState<{ developer: AppCenterDeveloper | null; apps: AppCenterAppRecord[]; mode: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  async function reload() {
    if (!user) return
    setLoading(true)
    try {
      const result = await api<{ developer: AppCenterDeveloper | null; apps: AppCenterAppRecord[]; mode: string }>(`${BASE}/me`)
      setData(result)
      setError("")
    } catch (reason: any) {
      setError(reason.message || "开发者信息读取失败")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (appLoading) return
    if (!user) {
      setLoading(false)
      return
    }
    void reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appLoading, user?.id])

  if (appLoading || (user && loading && !data)) return <Spinner />
  if (!user) {
    return (
      <div className="mx-auto w-full max-w-[720px]">
        <Empty title="请先登录" description="登录后可以申请开发者认证并发布主题或插件。" action={<Button asChild><Link to="/login">去登录</Link></Button>} />
      </div>
    )
  }
  if (error) {
    return <div className="mx-auto w-full max-w-[720px]"><Empty title="无法加载开发者中心" description={error} /></div>
  }

  const developer = data?.developer || null
  const apps = data?.apps || []
  const hub = data?.mode === "hub"
  // 自建实例没有开发者发布能力，直接回到只读目录，不保留控制页空壳。
  if (data && !hub) return <Navigate to="/apps" replace />

  return (
    <div className="mx-auto w-full max-w-[760px]">
      <Link to="/apps" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3.5" /> 应用中心
      </Link>
      <header className="mt-4 border-b border-border pb-6">
        <h1 className="text-[28px] font-semibold tracking-tight">开发者中心</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">申请认证、提交应用与版本，并跟踪审核状态。</p>
      </header>

      {!hub ? (
        <div className="mt-6">
          <Empty title="只读应用目录" description="当前实例不提供开发者发布能力，请前往官方 Tide Hub 申请认证与发布。" />
        </div>
      ) : (
        <div className="mt-6 space-y-8">
          <section>
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-sm font-medium"><UserRoundCheck className="size-4" /> 开发者认证</h2>
              {developer && (
                <span className={`text-xs ${DEV_STATUS[developer.status]?.tone || ""}`}>
                  {DEV_STATUS[developer.status]?.label || developer.status}
                </span>
              )}
            </div>
            <div className="mt-3 rounded-xl border border-border p-4">
              {!developer ? (
                <DeveloperForm onDone={reload} />
              ) : developer.status === "pending" ? (
                <StatusNote icon={<Clock3 className="size-4" />} title="认证审核中" description="官方会在审核完成后更新结果，请耐心等待。" />
              ) : developer.status === "approved" ? (
                <div className="space-y-2">
                  <StatusNote icon={<CheckCircle2 className="size-4" />} title={`已认证为 ${developer.displayName}`} description="你可以创建应用、提交新版本并跟踪审核。" />
                  {developer.reviewNote && <p className="text-xs text-muted-foreground">审核说明：{developer.reviewNote}</p>}
                </div>
              ) : (
                <div className="space-y-3">
                  <StatusNote
                    icon={<XCircle className="size-4" />}
                    title={developer.status === "revoked" ? "认证已被撤销" : "认证未通过"}
                    description={developer.reviewNote || "可以补充资料后重新提交。"}
                  />
                  <DeveloperForm initial={developer} onDone={reload} />
                </div>
              )}
            </div>
          </section>

          {developer?.status === "approved" && (
            <>
              <section>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-sm font-medium"><PackagePlus className="size-4" /> 发布新应用</h2>
                  <span className="text-[11px] text-muted-foreground">首个版本随应用一并提交</span>
                </div>
                <div className="mt-3 rounded-xl border border-border p-4">
                  <AppForm
                    onDone={() => {
                      toast.success("应用已提交审核")
                      void reload()
                    }}
                  />
                </div>
              </section>

              <section>
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-medium">我的应用</h2>
                  <span className="text-[11px] text-muted-foreground">{apps.length} 个</span>
                </div>
                {apps.length === 0 ? (
                  <p className="mt-3 rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">还没有提交过应用。</p>
                ) : (
                  <div className="mt-3 space-y-3">
                    {apps.map((app) => (
                      <MyAppCard key={app.id} app={app} onChanged={reload} />
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}
    </div>
  )
}

function StatusNote({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 text-muted-foreground">{icon}</span>
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
      </div>
    </div>
  )
}

function DeveloperForm({ initial, onDone }: { initial?: AppCenterDeveloper; onDone: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState({
    displayName: initial?.displayName || "",
    realName: initial?.realName || "",
    contact: initial?.contact || "",
    experience: initial?.experience || "",
    portfolio: initial?.portfolio || "",
  })
  const [saving, setSaving] = useState(false)
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [key]: event.target.value }))

  async function submit(event: { preventDefault: () => void }, draft = false) {
    event.preventDefault()
    setSaving(true)
    try {
      await api(`${BASE}/developers/apply`, { json: form })
      toast.success("开发者认证已提交")
      onDone()
    } catch (reason: any) {
      toast.error(reason.message || "提交失败")
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="开发者名称">
          <Input value={form.displayName} onChange={set("displayName")} maxLength={60} required placeholder="展示在应用页的名称" />
        </Field>
        <Field label="真实姓名">
          <Input value={form.realName} onChange={set("realName")} maxLength={60} required />
        </Field>
      </div>
      <Field label="联系方式">
        <Input value={form.contact} onChange={set("contact")} maxLength={160} required placeholder="邮箱或其他可联系渠道" />
      </Field>
      <Field label="作品集">
        <Input value={form.portfolio} onChange={set("portfolio")} maxLength={255} placeholder="https://..." />
      </Field>
      <Field label="开发经历">
        <Textarea value={form.experience} onChange={set("experience")} maxLength={2000} placeholder="简要介绍你开发过的主题或插件。" />
      </Field>
      <div className="flex justify-end">
        <Button type="submit" disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : <ShieldCheck />} 提交认证
        </Button>
      </div>
    </form>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
      {hint && <p className="text-[11px] leading-relaxed text-muted-foreground">{hint}</p>}
    </div>
  )
}

const EMPTY_APP = {
  name: "",
  slug: "",
  kind: "plugin",
  summary: "",
  description: "",
  homepage: "",
  repoUrl: "",
  license: "MIT",
  version: "",
  minTideVersion: "",
  maxTideVersion: "",
  downloadUrl: "",
  sha256: "",
  changelog: "",
  priceCoins: "",
  draft: false,
}

function AppForm({ onDone }: { onDone: () => void }) {
  const toast = useToast()
  const { coinName } = useApp()
  const [form, setForm] = useState(EMPTY_APP)
  const [saving, setSaving] = useState(false)
  const set = (key: keyof typeof EMPTY_APP) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((prev) => ({ ...prev, [key]: event.target.value }))

  async function submit(event: { preventDefault: () => void }, draft = false) {
    event.preventDefault()
    setSaving(true)
    try {
      await api(`${BASE}/apps`, { json: { ...form, priceCoins: form.priceCoins ? Number(form.priceCoins) : 0, draft } })
      setForm(EMPTY_APP)
      onDone()
    } catch (reason: any) {
      toast.error(reason.message || "提交失败")
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(event) => submit(event)} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="应用名称">
          <Input value={form.name} onChange={set("name")} maxLength={80} required />
        </Field>
        <Field label="应用标识" hint="小写字母、数字和连字符，创建后用于下载地址。">
          <Input value={form.slug} onChange={set("slug")} maxLength={64} required placeholder="tide-dark-theme" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="类型">
          <select value={form.kind} onChange={set("kind")} className="h-10 w-full rounded-xl border border-input bg-card px-3.5 text-sm">
            <option value="plugin">插件</option>
            <option value="theme">主题</option>
          </select>
        </Field>
        <Field label="许可证">
          <Input value={form.license} onChange={set("license")} maxLength={40} />
        </Field>
      </div>
      <Field label="一句话简介">
        <Input value={form.summary} onChange={set("summary")} maxLength={200} required />
      </Field>
      <Field label="详细介绍" hint="支持 Markdown，发布时会被安全渲染。">
        <Textarea value={form.description} onChange={set("description")} maxLength={20000} className="min-h-32" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="主页">
          <Input value={form.homepage} onChange={set("homepage")} placeholder="https://..." />
        </Field>
        <Field label="代码仓库">
          <Input value={form.repoUrl} onChange={set("repoUrl")} placeholder="https://..." />
        </Field>
      </div>
      <Field label={`下载价格（${coinName}）`} hint="0 表示免费。付费应用下载时按后台设置的抽成比例分成，其余归作者。">
        <Input
          type="number"
          inputMode="numeric"
          min={0}
          max={1000000}
          value={form.priceCoins}
          onChange={set("priceCoins")}
          placeholder="0"
        />
      </Field>
      <div className="rounded-xl border border-border bg-secondary/30 p-4">
        <p className="text-xs font-medium">首个版本</p>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <Field label="版本号">
            <Input value={form.version} onChange={set("version")} placeholder="1.0.0" required />
          </Field>
          <Field label="最低 Tide">
            <Input value={form.minTideVersion} onChange={set("minTideVersion")} placeholder="0.9.0" />
          </Field>
          <Field label="最高 Tide">
            <Input value={form.maxTideVersion} onChange={set("maxTideVersion")} placeholder="留空表示最新" />
          </Field>
        </div>
        <div className="mt-4 space-y-4">
          <Field label="HTTPS 下载地址">
            <Input value={form.downloadUrl} onChange={set("downloadUrl")} placeholder="https://..." required />
          </Field>
          <Field label="SHA-256" hint="64 位十六进制摘要，用于下载校验。">
            <Input value={form.sha256} onChange={set("sha256")} className="font-mono text-xs" maxLength={64} required />
          </Field>
          <Field label="更新说明">
            <Textarea value={form.changelog} onChange={set("changelog")} className="min-h-20" />
          </Field>
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" disabled={saving} onClick={(event) => submit(event, true)}>
          保存草稿
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : <Upload />} 提交审核
        </Button>
      </div>
    </form>
  )
}

function MyAppCard({ app, onChanged }: { app: AppCenterAppRecord; onChanged: () => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState("")
  const [showVersion, setShowVersion] = useState(false)
  const state = APP_STATUS[app.status] || { label: app.status, tone: "" }
  const pendingVersion = (app.versions || []).find((version) => version.status === "pending")

  async function act(action: string, path: string) {
    setBusy(action)
    try {
      await api(path, { method: "POST" })
      toast.success("操作已完成")
      onChanged()
    } catch (reason: any) {
      toast.error(reason.message || "操作失败")
    } finally {
      setBusy("")
    }
  }

  return (
    <div className="rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <KindIcon kind={app.kind} />
            <p className="text-sm font-medium">{app.name}</p>
            <span className={`text-[11px] ${state.tone}`}>{state.label}</span>
            {pendingVersion && <Badge variant="outline">v{pendingVersion.version} 待审核</Badge>}
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">/{app.slug} · v{app.versions?.[0]?.version || "-"} · 更新于 {timeAgo(app.updatedAt)}</p>
          {app.reviewNote && <p className="mt-2 text-xs text-destructive">审核说明：{app.reviewNote}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            <span>下载 {app.downloads ?? 0}</span>
            <span>已发布 {(app.versions || []).filter((v) => v.status === "published").length} 个版本</span>
            {app.publishedAt && <span>上架于 {timeAgo(app.publishedAt)}</span>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {app.status === "published" && (
            <Button asChild size="sm" variant="outline">
              <Link to={`/apps/${app.slug}`}>查看</Link>
            </Button>
          )}
          {(app.status === "draft" || app.status === "rejected") && (
            <Button size="sm" disabled={busy === "submit"} onClick={() => act("submit", `${BASE}/apps/${app.id}/submit`)}>
              {busy === "submit" && <Loader2 className="animate-spin" />} 提交审核
            </Button>
          )}
          {(app.status === "published" || app.status === "rejected") && (
            <Button size="sm" variant="outline" onClick={() => setShowVersion((value) => !value)}>
              <PlusIcon /> 新版本
            </Button>
          )}
          {app.status !== "archived" && (
            <Button size="sm" variant="ghost" disabled={busy === "archive"} onClick={() => act("archive", `${BASE}/apps/${app.id}/archive`)}>
              归档
            </Button>
          )}
        </div>
      </div>

      {showVersion && (
        <div className="mt-4 border-t border-border pt-4">
          <VersionForm appId={app.id} onDone={() => { setShowVersion(false); onChanged() }} />
        </div>
      )}

      {app.versions && app.versions.length > 0 && (
        <details className="mt-3 text-xs text-muted-foreground">
          <summary className="cursor-pointer">版本历史 ({app.versions.length})</summary>
          <div className="mt-2 space-y-1.5">
            {app.versions.map((version) => (
              <div key={version.id} className="flex flex-wrap items-center gap-2">
                <span className="font-mono">v{version.version}</span>
                <span>{version.status === "published" ? "已发布" : version.status === "pending" ? "待审核" : "未通过"}</span>
                <span>{timeAgo(version.createdAt)}</span>
                {version.reviewNote && <span className="text-destructive">{version.reviewNote}</span>}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}

function PlusIcon() {
  return <span className="text-base leading-none">+</span>
}

function VersionForm({ appId, onDone }: { appId: number; onDone: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState({ version: "", minTideVersion: "", maxTideVersion: "", downloadUrl: "", sha256: "", changelog: "" })
  const [saving, setSaving] = useState(false)
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [key]: event.target.value }))

  async function submit(event: { preventDefault: () => void }, draft = false) {
    event.preventDefault()
    setSaving(true)
    try {
      await api(`${BASE}/apps/${appId}/versions`, { json: form })
      toast.success("新版本已提交审核")
      onDone()
    } catch (reason: any) {
      toast.error(reason.message || "提交失败")
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="版本号"><Input value={form.version} onChange={set("version")} required /></Field>
        <Field label="最低 Tide"><Input value={form.minTideVersion} onChange={set("minTideVersion")} /></Field>
        <Field label="最高 Tide"><Input value={form.maxTideVersion} onChange={set("maxTideVersion")} /></Field>
      </div>
      <Field label="HTTPS 下载地址"><Input value={form.downloadUrl} onChange={set("downloadUrl")} required placeholder="https://..." /></Field>
      <Field label="SHA-256"><Input value={form.sha256} onChange={set("sha256")} required maxLength={64} className="font-mono text-xs" /></Field>
      <Field label="更新说明"><Textarea value={form.changelog} onChange={set("changelog")} className="min-h-20" /></Field>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>取消</Button>
        <Button type="submit" disabled={saving}>{saving && <Loader2 className="animate-spin" />} 提交版本</Button>
      </div>
    </form>
  )
}
