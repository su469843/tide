import { useEffect, useState } from "react"
import { Clock, DatabaseBackup, Download, Loader2, Pencil, RotateCcw, Trash2, X } from "lucide-react"
import { api } from "@/lib/api"
import type { BackupEntry, BackupSchedule } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/Spinner"
import { timeAgo } from "@/lib/format"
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

// formatNext 把下次执行时间转成「3 小时后」这类相对说法；已到期或即将到期统一显示「即将执行」。
function formatNext(v?: string | null): string {
  if (!v) return "—"
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return "—"
  const diff = d.getTime() - Date.now()
  if (diff <= 60 * 1000) return "即将执行"
  const mins = Math.round(diff / 60000)
  const text = mins < 60 ? `${mins} 分钟` : mins < 1440 ? `${Math.round(mins / 60)} 小时` : `${Math.round(mins / 1440)} 天`
  return `${text}后`
}

export function BackupSection() {
  const toast = useToast()
  const [items, setItems] = useState<BackupEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [schedule, setSchedule] = useState<BackupSchedule | null>(null)
  const [draft, setDraft] = useState<{ enabled: boolean; intervalHours: string; keep: string } | null>(null)
  const [savingSchedule, setSavingSchedule] = useState(false)
  const [editing, setEditing] = useState(false)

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

  useEffect(() => {
    let alive = true
    api<BackupSchedule>("/admin/backups/schedule")
      .then((data) => {
        if (!alive) return
        setSchedule(data)
        setDraft({ enabled: data.enabled, intervalHours: String(data.intervalHours), keep: String(data.keep) })
      })
      .catch((err) => alive && toast.error(err instanceof Error ? err.message : "加载定时设置失败"))
    return () => {
      alive = false
    }
  }, [reloadKey, toast])

  const scheduleDirty =
    !!schedule &&
    !!draft &&
    (draft.enabled !== schedule.enabled ||
      draft.intervalHours !== String(schedule.intervalHours) ||
      draft.keep !== String(schedule.keep))

  // 下次执行时间按「草稿值 + 上次备份时间」实时推算，改间隔时不用等保存就能看到效果。
  const nextPreview = (() => {
    if (!draft) return "—"
    if (!draft.enabled) return "未开启"
    const hours = Number(draft.intervalHours)
    if (!Number.isFinite(hours) || hours < 1) return "—"
    const base = schedule?.lastAt ? new Date(schedule.lastAt).getTime() : Date.now()
    return formatNext(new Date(base + hours * 3600_000).toISOString())
  })()

  async function saveSchedule() {
    if (!draft) return
    const intervalHours = Number(draft.intervalHours)
    const keep = Number(draft.keep)
    if (!Number.isFinite(intervalHours) || intervalHours < 1 || intervalHours > 720) {
      toast.error("备份间隔需在 1–720 小时之间")
      return
    }
    if (!Number.isFinite(keep) || keep < 1 || keep > 50) {
      toast.error("保留份数需在 1–50 之间")
      return
    }
    setSavingSchedule(true)
    try {
      const saved = await api<BackupSchedule>("/admin/backups/schedule", {
        method: "PUT",
        json: { enabled: draft.enabled, intervalHours, keep },
      })
      setSchedule(saved)
      setDraft({ enabled: saved.enabled, intervalHours: String(saved.intervalHours), keep: String(saved.keep) })
      setEditing(false)
      toast.success(saved.enabled ? `已开启定时备份，每 ${saved.intervalHours} 小时一份` : "已关闭定时备份")
      reload()
    } catch (err: any) {
      toast.error(err.message || "保存失败")
    } finally {
      setSavingSchedule(false)
    }
  }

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
            备份包含数据库一致性快照与上传文件，自动保留最近 {schedule?.keep ?? 10} 份。恢复需重启服务后生效。
          </p>
        </div>
        <Button onClick={createBackup} disabled={creating || !!busy} className="h-9 shrink-0 rounded-lg px-4 text-[13px]">
          {creating ? <Loader2 className="size-3.5 animate-spin" /> : <DatabaseBackup className="size-3.5" />} 立即备份
        </Button>
      </div>

      <div className="rounded-xl border border-border">
        <div className="flex items-start justify-between gap-4 border-b border-border px-4 py-3.5">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-sm font-medium">
              <Clock className="size-4" /> 定时备份
            </h3>
            <p className="mt-1 text-[12px] text-muted-foreground">
              后台任务按设定的间隔自动生成快照，与手动备份共用同一份保留策略。
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={draft?.enabled ?? false}
            aria-label="开启定时备份"
            disabled={!draft || savingSchedule}
            onClick={() => draft && setDraft({ ...draft, enabled: !draft.enabled })}
            className={`mt-0.5 flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors disabled:opacity-50 ${
              draft?.enabled ? "justify-end bg-foreground" : "justify-start bg-secondary"
            }`}
          >
            <span className="size-5 shrink-0 rounded-full bg-background shadow-sm transition-[margin] duration-200" />
          </button>
        </div>

        {editing ? (
          <div className="grid gap-4 border-t border-border px-4 py-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-[12px] font-medium text-foreground">备份间隔</span>
              <div className="mt-1.5 flex items-center gap-2">
                <Input
                  type="number"
                  min={1}
                  max={720}
                  inputMode="numeric"
                  autoFocus
                  value={draft?.intervalHours ?? ""}
                  disabled={savingSchedule}
                  onChange={(e) => draft && setDraft({ ...draft, intervalHours: e.target.value })}
                  className="h-9 w-20 rounded-lg text-[13px] tabular-nums"
                />
                <span className="text-[12px] text-muted-foreground">小时</span>
              </div>
              <span className="mt-1 block text-[11px] text-muted-foreground">24 = 每天一次，168 = 每周一次</span>
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-foreground">保留份数</span>
              <div className="mt-1.5 flex items-center gap-2">
                <Input
                  type="number"
                  min={1}
                  max={50}
                  inputMode="numeric"
                  value={draft?.keep ?? ""}
                  disabled={savingSchedule}
                  onChange={(e) => draft && setDraft({ ...draft, keep: e.target.value })}
                  className="h-9 w-20 rounded-lg text-[13px] tabular-nums"
                />
                <span className="text-[12px] text-muted-foreground">份</span>
              </div>
              <span className="mt-1 block text-[11px] text-muted-foreground">超出后自动删除最旧的一份</span>
            </label>
          </div>
        ) : (
          <div className="grid gap-3 px-4 py-3.5 sm:grid-cols-2">
            <div className="flex items-baseline justify-between gap-2 sm:justify-start sm:gap-3">
              <span className="text-[12px] text-muted-foreground">备份间隔</span>
              <span className="font-mono text-[13px] font-medium tabular-nums">
                {draft?.enabled === false ? "未开启" : `每 ${draft?.intervalHours || schedule?.intervalHours || "—"} 小时`}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2 sm:justify-start sm:gap-3">
              <span className="text-[12px] text-muted-foreground">保留份数</span>
              <span className="font-mono text-[13px] font-medium tabular-nums">{draft?.keep || schedule?.keep || "—"} 份</span>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2.5 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <p className="text-[11px] tabular-nums text-muted-foreground">
            上次备份：{schedule?.lastAt ? formatTime(schedule.lastAt) : "暂无"}
            <span className="mx-1.5 text-border">|</span>
            下次预计：{nextPreview}
          </p>
          <div className="flex gap-2">
            {editing ? (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 flex-1 rounded-lg px-3 text-[12px] sm:flex-none"
                  disabled={savingSchedule}
                  onClick={() => {
                    setEditing(false)
                    if (schedule) {
                      setDraft({ enabled: schedule.enabled, intervalHours: String(schedule.intervalHours), keep: String(schedule.keep) })
                    }
                  }}
                >
                  <X className="size-3.5" /> 取消
                </Button>
                <Button
                  size="sm"
                  className="h-8 flex-1 rounded-lg px-3 text-[12px] sm:flex-none"
                  disabled={!scheduleDirty || savingSchedule}
                  onClick={saveSchedule}
                >
                  {savingSchedule && <Loader2 className="size-3.5 animate-spin" />} 保存设置
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                variant="outline"
                className="h-8 w-full rounded-lg px-3 text-[12px] sm:w-auto"
                onClick={() => setEditing(true)}
              >
                <Pencil className="size-3.5" /> 修改设置
              </Button>
            )}
          </div>
        </div>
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
                  <span className="truncate text-xs tabular-nums text-muted-foreground" title={formatTime(b.createdAt)}>{timeAgo(b.createdAt)}</span>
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
                      {timeAgo(b.createdAt)} · {formatBytes(b.size)}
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
