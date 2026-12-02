import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { ArrowUpRight, PackageCheck, Puzzle } from "lucide-react"
import { api } from "@/lib/api"
import type { OfficialApp } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { useToast } from "@/components/Toast"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/Spinner"

export function AppsSection() {
  const { refreshSite } = useApp()
  const toast = useToast()
  const [items, setItems] = useState<OfficialApp[] | null>(null)
  const [saving, setSaving] = useState("")

  useEffect(() => {
    api<{ items: OfficialApp[] }>("/admin/apps")
      .then((data) => setItems(data.items || []))
      .catch((error) => {
        setItems([])
        toast.error(error.message || "加载官方应用失败")
      })
  }, [])

  async function toggle(app: OfficialApp) {
    setSaving(app.id)
    try {
      const next = await api<OfficialApp>(`/admin/apps/${encodeURIComponent(app.id)}`, {
        method: "PUT",
        json: { enabled: !app.enabled },
      })
      setItems((current) => (current || []).map((item) => (item.id === next.id ? next : item)))
      await refreshSite()
      toast.success(next.enabled ? `${next.name}已启用` : `${next.name}已停用`)
    } catch (error: any) {
      toast.error(error.message || "更新应用状态失败")
    } finally {
      setSaving("")
    }
  }

  if (!items) return <Spinner />
  if (items.length === 0) {
    return <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">当前版本没有可用的官方应用。</div>
  }

  return (
    <div className="max-w-3xl space-y-3">
      {items.map((app) => (
        <section key={app.id} className="rounded-xl border border-border bg-card p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary">
              <Puzzle className="size-[18px] text-muted-foreground" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[15px] font-semibold">{app.name}</h2>
                <Badge variant="secondary" className="gap-1 rounded-md px-1.5 text-[10px] font-normal">
                  <PackageCheck className="size-3" /> 官方
                </Badge>
                <span className="font-mono text-[11px] text-muted-foreground">v{app.version}</span>
              </div>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{app.description}</p>
              <p className="mt-2 font-mono text-[11px] text-muted-foreground/70">{app.id}</p>
            </div>
            <Button
              variant={app.enabled ? "outline" : "default"}
              size="sm"
              disabled={saving !== ""}
              onClick={() => toggle(app)}
              className="h-8 shrink-0 rounded-lg px-3 text-xs"
            >
              {saving === app.id ? "保存中…" : app.enabled ? "停用" : "启用"}
            </Button>
          </div>
          {app.enabled && app.navigation && (
            <div className="mt-4 border-t border-border pt-3">
              <Button asChild variant="ghost" size="sm" className="-ml-2 h-8 rounded-lg px-2 text-xs">
                <Link to={app.navigation.path}>
                  打开{app.navigation.label} <ArrowUpRight className="size-3.5" />
                </Link>
              </Button>
            </div>
          )}
        </section>
      ))}
      <p className="px-1 text-xs leading-relaxed text-muted-foreground">
        官方应用随 Tide 编译并经过版本验证，启停后立即生效，核心社区功能始终可用。
      </p>
    </div>
  )
}
