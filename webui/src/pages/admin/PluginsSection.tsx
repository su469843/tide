import { useEffect, useState } from "react"
import { AlertTriangle, Boxes, Check, Loader2, PackageCheck, RefreshCw, RotateCcw, ScrollText, ShieldAlert, Trash2, Upload } from "lucide-react"
import { api } from "@/lib/api"
import type { OfficialApp, PluginBackup, PluginInspect, PluginLogEntry } from "@/lib/types"
import { timeAgo } from "@/lib/format"
import { useApp } from "@/context/AppContext"
import { useToast } from "@/components/Toast"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/Spinner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

const PERMISSION_LABELS: Record<string, string> = {
  "user.read": "读取当前登录用户",
  "coins.read": "读取金币余额",
  "coins.transfer": "转移金币",
  kv: "读写插件存储",
  "redpacket.fund": "发放红包",
  "redpacket.claim": "领取红包",
  "redpacket.read": "读取红包信息",
  "http.request": "访问外部网络",
  "http.proxy": "代理外部网络请求",
  "config.read": "读取插件配置",
  "config.write": "修改插件配置",
  "image.optimize": "处理上传图片",
  "whois.decorate": "装饰 Whois 结果",
}

export function PluginsSection() {
  const { user, refreshSite } = useApp()
  const toast = useToast()
  const canManage = !!user && (user.role === "admin" || !!user.permissions?.includes("*") || !!user.permissions?.includes("apps.manage"))

  const [plugins, setPlugins] = useState<OfficialApp[] | null>(null)
  const [backups, setBackups] = useState<Record<string, PluginBackup[]>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState("")
  const [zip, setZip] = useState<File | null>(null)
  const [sha256, setSha256] = useState("")
  const [inspect, setInspect] = useState<PluginInspect | null>(null)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [accept, setAccept] = useState(false)
  const [inspecting, setInspecting] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [rollbackFor, setRollbackFor] = useState<OfficialApp | null>(null)
  const [rollbackChoice, setRollbackChoice] = useState("")
  const [logsFor, setLogsFor] = useState<OfficialApp | null>(null)
  const [logs, setLogs] = useState<PluginLogEntry[]>([])
  const [logsLoading, setLogsLoading] = useState(false)

  async function load() {
    setLoading(true)
    try {
      const items = await api<OfficialApp[]>("/admin/plugins/runtime").catch(() => [])
      setPlugins(items)
      const pairs = await Promise.all(
        items.map(async (plugin) => {
          const result = await api<{ items: PluginBackup[] }>(`/admin/plugins/runtime/${encodeURIComponent(plugin.id)}/backups`).catch(() => ({ items: [] }))
          return [plugin.id, result.items || []] as const
        }),
      )
      setBackups(Object.fromEntries(pairs))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManage])

  async function startInspect() {
    if (!zip) {
      toast.error("请选择插件 ZIP 包")
      return
    }
    const form = new FormData()
    form.append("file", zip)
    setInspecting(true)
    try {
      const result = await api<PluginInspect>("/admin/plugins/runtime/inspect", { method: "POST", body: form })
      setInspect(result)
      setAccept(false)
      setReviewOpen(true)
    } catch (error: any) {
      setInspect(null)
      toast.error(error.message || "插件包检查失败")
    } finally {
      setInspecting(false)
    }
  }

  async function install() {
    if (!zip || !inspect) return
    if (sha256.trim() && sha256.trim().toLowerCase() !== inspect.sha256) {
      toast.error("SHA-256 与检查结果不匹配，请重新检查插件包")
      return
    }
    if (inspect.manifest.permissions.length > 0 && !accept) {
      toast.error("请先确认该插件申请的权限")
      return
    }
    const form = new FormData()
    form.append("file", zip)
    form.append("expectedSha256", inspect.sha256)
    form.append("acceptPermissions", "true")
    setInstalling(true)
    try {
      await api("/admin/plugins/runtime", { method: "POST", body: form })
      toast.success(installedIds.has(inspect.manifest.id) ? "插件已升级并启用" : "插件已安装并启用")
      setReviewOpen(false)
      setZip(null)
      setSha256("")
      setInspect(null)
      await load()
      await refreshSite()
    } catch (error: any) {
      toast.error(error.message || "插件安装失败")
    } finally {
      setInstalling(false)
    }
  }

  async function toggle(plugin: OfficialApp) {
    setSaving(plugin.id)
    try {
      const next = await api<OfficialApp>(`/admin/plugins/runtime/${encodeURIComponent(plugin.id)}`, {
        method: "PUT",
        json: { enabled: !plugin.enabled },
      })
      setPlugins((current) => (current || []).map((item) => (item.id === next.id ? next : item)))
      await refreshSite()
      toast.success(next.enabled ? `${next.name}已启用` : `${next.name}已停用`)
    } catch (error: any) {
      toast.error(error.message || "更新插件状态失败")
    } finally {
      setSaving("")
    }
  }

  // 重载：从磁盘重新编译 main.js，开发时改完文件不用重新打包上传。
  async function reload(plugin: OfficialApp) {
    setSaving(plugin.id)
    try {
      await api(`/admin/plugins/runtime/${encodeURIComponent(plugin.id)}/reload`, { method: "POST" })
      toast.success(`已重载「${plugin.name}」`)
      load()
    } catch (error: any) {
      toast.error(error.message || "重载失败")
    } finally {
      setSaving("")
    }
  }

  async function uninstall(plugin: OfficialApp) {
    if (!window.confirm(`卸载 ${plugin.name}？磁盘文件会保留，可重新安装。`)) return
    setSaving(plugin.id)
    try {
      await api(`/admin/plugins/runtime/${encodeURIComponent(plugin.id)}`, { method: "DELETE" })
      await load()
      await refreshSite()
      toast.success("插件已卸载")
    } catch (error: any) {
      toast.error(error.message || "卸载失败")
    } finally {
      setSaving("")
    }
  }

  function openRollback(plugin: OfficialApp) {
    const items = backups[plugin.id] || []
    setRollbackFor(plugin)
    setRollbackChoice(items[0]?.name || "")
  }

  async function doRollback() {
    if (!rollbackFor) return
    setSaving(rollbackFor.id)
    try {
      await api(`/admin/plugins/runtime/${encodeURIComponent(rollbackFor.id)}/rollback`, {
        method: "POST",
        json: { backup: rollbackChoice },
      })
      toast.success("已回滚到所选版本")
      setRollbackFor(null)
      await load()
      await refreshSite()
    } catch (error: any) {
      toast.error(error.message || "回滚失败")
    } finally {
      setSaving("")
    }
  }

  async function openLogs(plugin: OfficialApp) {
    setLogsFor(plugin)
    setLogs([])
    await loadLogs(plugin)
  }

  async function loadLogs(plugin: OfficialApp) {
    setLogsLoading(true)
    try {
      const result = await api<{ items: PluginLogEntry[] }>(
        `/admin/plugins/runtime/logs?pluginId=${encodeURIComponent(plugin.id)}&limit=50`,
      )
      setLogs(result.items || [])
    } catch (error: any) {
      toast.error(error.message || "日志读取失败")
    } finally {
      setLogsLoading(false)
    }
  }

  if (loading && !plugins) return <Spinner />
  if (!canManage) return null

  const list = plugins || []
  const enabled = list.filter((item) => item.enabled).length
  const installedIds = new Set(list.map((item) => item.id))
  const upgrading = !!inspect && installedIds.has(inspect.manifest.id)

  return (
    <div className="w-full min-w-0 max-w-4xl space-y-5">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
        <Stat label="已安装" value={list.length} icon={Boxes} />
        <Stat label="已启用" value={enabled} icon={Check} />
        <Stat label="引擎" value="JS（goja）" icon={PackageCheck} />
      </div>

      <section className="rounded-xl border border-dashed border-border bg-card p-3 sm:p-4">
        <div className="flex items-center gap-2">
          <Upload className="size-[18px] text-muted-foreground" />
          <h2 className="text-sm font-semibold">安装插件</h2>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          上传单个 ZIP（包含 manifest.json 与入口脚本）。先检查清单与权限，确认后才会写入磁盘并热加载，无需重启或重新编译 Tide。
        </p>
        <div className="mt-3 space-y-1.5">
          <Label htmlFor="plugin-zip">插件 ZIP 包</Label>
          <Input
            id="plugin-zip"
            type="file"
            accept=".zip,application/zip"
            onChange={(event) => {
              setZip(event.target.files?.[0] ?? null)
              setInspect(null)
            }}
          />
          <p className="text-[11px] leading-relaxed text-muted-foreground">包内默认入口为 main.js；解压上限 8MB，文件数上限 128。</p>
        </div>
        <div className="mt-3 space-y-1.5">
          <Label htmlFor="plugin-sha256">SHA-256（可选）</Label>
          <Input
            id="plugin-sha256"
            value={sha256}
            onChange={(event) => setSha256(event.target.value)}
            placeholder="下载页提供的 64 位摘要，用于校验包完整性"
            className="font-mono text-xs"
            maxLength={64}
          />
        </div>
        <Button size="sm" className="mt-3 w-full sm:w-auto" disabled={inspecting || !zip} onClick={startInspect}>
          {inspecting ? <Loader2 className="animate-spin" /> : <ShieldAlert />}
          {inspecting ? "检查中…" : "检查并继续"}
        </Button>
      </section>

      <div className="space-y-2">
        <h2 className="px-1 text-sm font-semibold">已安装插件</h2>

        {list.map((plugin) => (
          <section key={plugin.id} className="rounded-xl border border-border bg-card p-3 sm:p-4">
            <div className="flex flex-wrap items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary">
                <Boxes className="size-[18px] text-muted-foreground" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="min-w-0 break-words text-sm font-semibold">{plugin.name}</h3>
                  {!!plugin.apiVersion && <Badge variant="outline" className="text-[10px]">API v{plugin.apiVersion}</Badge>}
                  <span className="font-mono text-[11px] text-muted-foreground">v{plugin.version}</span>
                  {(backups[plugin.id]?.length || 0) > 0 && <Badge variant="outline" className="text-[10px]">有备份</Badge>}
                </div>
                <p className="mt-1.5 break-words text-xs leading-relaxed text-muted-foreground">{plugin.description}</p>
                <p className="mt-1.5 break-all font-mono text-[11px] text-muted-foreground/70">{plugin.id}</p>
              </div>
              <div className="flex w-full flex-col gap-2 sm:w-auto">
                <Button
                  variant={plugin.enabled ? "outline" : "default"}
                  size="sm"
                  disabled={saving !== ""}
                  onClick={() => toggle(plugin)}
                  className="w-full sm:w-auto"
                >
                  {saving === plugin.id ? "保存中…" : plugin.enabled ? "停用" : "启用"}
                </Button>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={saving !== ""} onClick={() => openLogs(plugin)} className="flex-1 sm:flex-none">
                    <ScrollText /> 日志
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={saving !== ""}
                    onClick={() => reload(plugin)}
                    className="flex-1 sm:flex-none"
                    title="从磁盘重新加载插件脚本"
                  >
                    <RefreshCw /> 重载
                  </Button>
                  {(backups[plugin.id]?.length || 0) > 0 && (
                    <Button variant="outline" size="sm" disabled={saving !== ""} onClick={() => openRollback(plugin)} className="flex-1 sm:flex-none">
                      <RotateCcw /> 回滚
                    </Button>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={saving !== ""}
                  onClick={() => uninstall(plugin)}
                  className="w-full text-destructive hover:text-destructive sm:w-auto"
                >
                  <Trash2 /> 卸载
                </Button>
              </div>
            </div>
          </section>
        ))}

        {list.length === 0 && (
          <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            还没有已安装的插件，上传 ZIP 即可开始。
          </div>
        )}
      </div>

      <Dialog open={reviewOpen} onOpenChange={(open) => !installing && setReviewOpen(open)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{upgrading ? "确认升级" : "确认安装"}</DialogTitle>
            <DialogDescription>请核对插件来源与权限后再继续。</DialogDescription>
          </DialogHeader>
          {inspect && (
            <div className="space-y-4">
              <dl className="grid grid-cols-[72px_minmax(0,1fr)] gap-y-2 text-xs">
                <dt className="text-muted-foreground">名称</dt>
                <dd className="font-medium">{inspect.manifest.name}</dd>
                <dt className="text-muted-foreground">版本</dt>
                <dd className="font-mono">v{inspect.manifest.version}</dd>
                <dt className="text-muted-foreground">标识</dt>
                <dd className="break-all font-mono">{inspect.manifest.id}</dd>
                <dt className="text-muted-foreground">API 版本</dt>
                <dd>v{inspect.manifest.apiVersion || 1}</dd>
                <dt className="text-muted-foreground">SHA-256</dt>
                <dd className="break-all font-mono text-[11px] text-muted-foreground">{inspect.sha256}</dd>
              </dl>

              <div>
                <p className="text-xs font-medium">申请权限</p>
                {inspect.manifest.permissions.length === 0 ? (
                  <p className="mt-1.5 text-xs text-muted-foreground">该插件未申请额外权限。</p>
                ) : (
                  <ul className="mt-1.5 space-y-1.5">
                    {inspect.manifest.permissions.map((perm) => (
                      <li key={perm} className="flex items-start gap-2 text-xs">
                        <ShieldAlert className={`mt-0.5 size-3.5 shrink-0 ${PERMISSION_LABELS[perm] ? "text-muted-foreground" : "text-destructive"}`} />
                        <span className={PERMISSION_LABELS[perm] ? "" : "text-destructive"}>
                          {PERMISSION_LABELS[perm] || "未知权限（插件调用时会被拒绝）"}
                          <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">{perm}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {!inspect.compatible && (
                <p className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-2.5 text-xs text-destructive">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  API 版本不兼容，当前 Tide 无法安装该插件。请升级 Tide 或联系作者。
                </p>
              )}
              {inspect.warnings.length > 0 && (
                <ul className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5 text-[11px] text-amber-700 dark:text-amber-400">
                  {inspect.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              )}

              {inspect.manifest.permissions.length > 0 && (
                <label className="flex items-start gap-2 text-xs leading-relaxed">
                  <input
                    type="checkbox"
                    checked={accept}
                    onChange={(event) => setAccept(event.target.checked)}
                    className="mt-0.5 size-3.5 accent-primary"
                  />
                  <span>我已了解该插件申请的权限，并确认其来源可信。</span>
                </label>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setReviewOpen(false)} disabled={installing}>
              取消
            </Button>
            <Button onClick={install} disabled={installing || !inspect || !inspect.compatible || (inspect.manifest.permissions.length > 0 && !accept)}>
              {installing ? <Loader2 className="animate-spin" /> : <Check />}
              {installing ? "安装中…" : upgrading ? "升级安装" : "确认安装"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!rollbackFor} onOpenChange={(open) => !open && setRollbackFor(null)}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>回滚插件</DialogTitle>
            <DialogDescription>选择一个备份版本恢复，插件会重新加载并启用。</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {(rollbackFor ? backups[rollbackFor.id] || [] : []).map((backup) => (
              <label
                key={backup.name}
                className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-xs transition-colors ${
                  rollbackChoice === backup.name ? "border-foreground/40 bg-secondary/40" : "border-border"
                }`}
              >
                <input
                  type="radio"
                  name="plugin-backup"
                  checked={rollbackChoice === backup.name}
                  onChange={() => setRollbackChoice(backup.name)}
                  className="mt-0.5 size-3.5 accent-primary"
                />
                <span>
                  <span className="font-mono font-medium">v{backup.version}</span>
                  <span className="ml-2 text-muted-foreground">{timeAgo(backup.createdAt)}</span>
                  <span className="mt-0.5 block break-all font-mono text-[11px] text-muted-foreground/70">{backup.name}</span>
                </span>
              </label>
            ))}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRollbackFor(null)}>取消</Button>
            <Button onClick={doRollback} disabled={!rollbackChoice || saving !== ""}>
              {saving !== "" ? <Loader2 className="animate-spin" /> : <RotateCcw />} 恢复此版本
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!logsFor} onOpenChange={(open) => !open && setLogsFor(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[640px]">
          <DialogHeader>
            <DialogTitle>插件日志</DialogTitle>
            <DialogDescription>{logsFor?.name} · 最近 50 条路由与钩子调用，仅记录状态与耗时。</DialogDescription>
          </DialogHeader>
          {logsLoading ? (
            <Spinner />
          ) : logs.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">暂无日志。插件被调用后会显示在这里。</p>
          ) : (
            <div className="divide-y divide-border">
              {logs.map((entry, index) => (
                <div key={`${entry.at}-${index}`} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2 text-xs">
                  <span className="w-[104px] shrink-0 text-muted-foreground">{new Date(entry.at).toLocaleString()}</span>
                  <Badge variant="outline" className="text-[10px]">{entry.kind === "hook" ? "钩子" : "路由"}</Badge>
                  <span className="min-w-0 flex-1 break-all font-mono text-[11px]">{entry.name}</span>
                  <span className={entry.status >= 400 ? "text-destructive" : "text-emerald-600 dark:text-emerald-400"}>{entry.status}</span>
                  <span className="w-[60px] text-right text-muted-foreground">{entry.durationMs}ms</span>
                  {entry.error && <span className="w-full break-all text-[11px] text-destructive">{entry.error}</span>}
                </div>
              ))}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => logsFor && loadLogs(logsFor)} disabled={logsLoading}>
              {logsLoading ? <Loader2 className="animate-spin" /> : <ScrollText />} 刷新
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Stat({ label, value, icon: Icon }: { label: string; value: number | string; icon: typeof Boxes }) {
  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Icon className="size-3.5" /> {label}
      </div>
      <p className="mt-1 text-lg font-semibold">{value}</p>
    </div>
  )
}
