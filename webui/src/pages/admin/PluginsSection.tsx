import { useEffect, useState } from "react"
import { Boxes, Check, PackageCheck, Trash2, Upload } from "lucide-react"
import { api } from "@/lib/api"
import type { OfficialApp } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { useToast } from "@/components/Toast"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/Spinner"

export function PluginsSection() {
  const { user, refreshSite } = useApp()
  const toast = useToast()
  const canManage = !!user && (user.role === "admin" || !!user.permissions?.includes("*") || !!user.permissions?.includes("apps.manage"))

  const [plugins, setPlugins] = useState<OfficialApp[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState("")
  const [zip, setZip] = useState<File | null>(null)
  const [sha256, setSha256] = useState("")
  const [installing, setInstalling] = useState(false)

  async function load() {
    setLoading(true)
    try {
      const items = await api<OfficialApp[]>("/admin/plugins/runtime").catch(() => [])
      setPlugins(items)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManage])

  async function install() {
    if (!zip) {
      toast.error("请选择插件 ZIP 包")
      return
    }
    const form = new FormData()
    form.append("file", zip)
    if (sha256.trim()) form.append("sha256", sha256.trim())
    setInstalling(true)
    try {
      await api("/admin/plugins/runtime", { method: "POST", body: form })
      toast.success("插件已安装并启用")
      setZip(null)
      setSha256("")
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

  if (loading && !plugins) return <Spinner />
  if (!canManage) return null

  const list = plugins || []
  const enabled = list.filter((item) => item.enabled).length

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
          上传单个 ZIP（包含 manifest.json 与入口脚本）即可热安装，无需重启或重新编译 Tide。插件声明 apiVersion，宿主保持向后兼容。
        </p>
        <div className="mt-3 space-y-1.5">
          <Label htmlFor="plugin-zip">插件 ZIP 包</Label>
          <Input id="plugin-zip" type="file" accept=".zip,application/zip" onChange={(event) => setZip(event.target.files?.[0] ?? null)} />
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
        <Button size="sm" className="mt-3 w-full sm:w-auto" disabled={installing || !zip} onClick={install}>
          {installing ? "安装中…" : "安装并启用"}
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
