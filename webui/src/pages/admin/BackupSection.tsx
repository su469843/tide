import { useEffect, useState } from "react"
import { DatabaseBackup, Download, Loader2, RotateCcw, Trash2 } from "lucide-react"
import { api } from "@/lib/api"
import type { BackupEntry } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Spinner } from "@/components/Spinner"
import { useToast } from "@/components/Toast"

function formatBytes(n: number): string {
  if (!n || n <= 0) return "0 B"
  const units = ["B", "KB", "MB", "GB"]
  let v = n
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v >= 10 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`
}

function formatTime(v: string): string {
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return v
  return d.toLocaleString("zh-CN", { hour12: false })
}

export function BackupSection() {
  const toast = useToast()
  const [items, setItems] = useState<BackupEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let alive = true
    setLoading(true)
    api<{ items: BackupEntry[] }>("/admin/backups")
      .then((data) => alive && setItems(data.items || []))
      .catch((err) => alive && toast.error(err instanceof Error ? err.message : "加载备份失败"))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [reloadKey, toast])

  function reload() {
    setReloadKey((k) => k + 1)
  }

  async function createBackup() {
    setCreating(true)
    try {
      const m = await api<{ name: string }>("/admin/backups", { method: "POST" })
      toast.success(`备份已创建 · ${m.name}`)
      reload()
    } catch (err: any) {
      toast.error(err.message || "创建备份失败")
    } finally {
      setCreating(false)
    }
  }

  async function download(b: BackupEntry) {
    setBusy(b.name)
    try {
      const res = await fetch(`/api/admin/backups/${encodeURIComponent(b.name)}/download`, { credentials: "same-origin" })
      if (!res.ok) {
        let msg = "下载失败"
        try {
          const payload = await res.json()
          if (payload?.error) msg = payload.error
        } catch {
          // ignore
        }
        throw new Error(msg)
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `${b.name}.zip`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err: any) {
      toast.error(err.message || "下载失败")
    } finally {
      setBusy(null)
    }
  }

  async function restore(b: BackupEntry) {
    if (!window.confirm("确定恢复到这份备份吗？\n\n恢复不会立即覆盖当前数据，重启服务后才会生效。")) return
    setBusy(b.name)
    try {
      await api(`/admin/backups/${encodeURIComponent(b.name)}/restore`, { method: "POST" })
      toast.success("恢复任务已写入，请重启服务后生效")
    } catch (err: any) {
      toast.error(err.message || "恢复失败")
    } finally {
      setBusy(null)
    }
  }

  async function remove(b: BackupEntry) {
    if (!window.confirm(`确定删除备份「${b.name}」吗？删除后不可恢复。`)) return
    setBusy(b.name)
    try {
      await api(`/admin/backups/${encodeURIComponent(b.name)}`, { method: "DELETE" })
      toast.success("备份已删除")
      reload()
    } catch (err: any) {
      toast.error(err.message || "删除失败")
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-[15px] font-medium">
            <DatabaseBackup className="size-4" /> 站点备份
          </h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            备份包含数据库一致性快照与上传文件，自动保留最近 10 份。恢复需重启服务后生效。
          </p>
        </div>
        <Button onClick={createBackup} disabled={creating || !!busy} className="h-9 shrink-0 rounded-lg px-4 text-[13px]">
          {creating ? <Loader2 className="size-3.5 animate-spin" /> : <DatabaseBackup className="size-3.5" />} 立即备份
        </Button>
      </div>

      {loading ? (
        <Spinner />
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-14 text-center">
          <p className="text-sm text-muted-foreground">暂无备份</p>
          <p className="mt-1 text-xs text-muted-foreground">点击「立即备份」生成第一份站点快照。</p>
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border border-border md:block">
            <div className="grid grid-cols-[1fr_10rem_6rem_11rem] items-center gap-3 border-b border-border bg-secondary/40 px-4 py-2 text-xs font-medium text-muted-foreground">
              <span>备份名称</span>
              <span>创建时间</span>
              <span>大小</span>
              <span className="text-right">操作</span>
            </div>
            <div className="divide-y divide-border">
              {items.map((b) => (
                <div key={b.name} className="grid grid-cols-[1fr_10rem_6rem_11rem] items-center gap-3 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <DatabaseBackup className="size-4 shrink-0 text-muted-foreground" />
                    <span className="truncate font-mono text-[12px]">{b.name}</span>
                    {b.uploadsIncluded && (
                      <Badge variant="secondary" className="shrink-0 rounded-md px-1.5 py-0 text-[10px] font-normal">
                        含上传
                      </Badge>
                    )}
                  </div>
                  <span className="text-xs tabular-nums text-muted-foreground">{formatTime(b.createdAt)}</span>
                  <span className="text-xs tabular-nums text-muted-foreground">{formatBytes(b.size)}</span>
                  <div className="flex items-center justify-end gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-lg px-2.5 text-[12px]"
                      disabled={busy === b.name}
                      onClick={() => download(b)}
                    >
                      <Download className="size-3.5" /> 下载
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-lg px-2.5 text-[12px]"
                      disabled={busy === b.name}
                      onClick={() => restore(b)}
                    >
                      <RotateCcw className="size-3.5" /> 恢复
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 rounded-lg px-2 text-destructive hover:text-destructive"
                      disabled={busy === b.name}
                      onClick={() => remove(b)}
                      aria-label={`删除备份 ${b.name}`}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 md:hidden">
            {items.map((b) => (
              <div key={b.name} className="rounded-xl border border-border p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-[12px]">{b.name}</p>
                    <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">
                      {formatTime(b.createdAt)} · {formatBytes(b.size)}
                    </p>
                  </div>
                  {b.uploadsIncluded && (
                    <Badge variant="secondary" className="shrink-0 rounded-md px-1.5 py-0 text-[10px] font-normal">
                      含上传
                    </Badge>
                  )}
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 flex-1 rounded-lg px-2 text-[12px]"
                    disabled={busy === b.name}
                    onClick={() => download(b)}
                  >
                    <Download className="size-3.5" /> 下载
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 flex-1 rounded-lg px-2 text-[12px]"
                    disabled={busy === b.name}
                    onClick={() => restore(b)}
                  >
                    <RotateCcw className="size-3.5" /> 恢复
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 rounded-lg px-2 text-destructive hover:text-destructive"
                    disabled={busy === b.name}
                    onClick={() => remove(b)}
                    aria-label={`删除备份 ${b.name}`}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
