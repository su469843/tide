import { useEffect, useState } from "react"
import { AlertTriangle, ImageOff, Search, Trash2 } from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/Spinner"
import { Pager } from "@/components/Pager"
import { useToast } from "@/components/Toast"
import { cn } from "@/lib/utils"

interface MediaItem {
  path: string
  name: string
  size: number
  modified: string
  used: boolean
  usage: string[]
  cleanable: boolean
}

interface MediaSummary {
  total: number
  used: number
  unused: number
  unusedSize: number
}

const EMPTY_SUMMARY: MediaSummary = { total: 0, used: 0, unused: 0, unusedSize: 0 }

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function formatDate(value: string) {
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return "—"
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

export function MediaSection() {
  const toast = useToast()
  const size = 20
  const [items, setItems] = useState<MediaItem[]>([])
  const [summary, setSummary] = useState<MediaSummary>(EMPTY_SUMMARY)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [q, setQ] = useState("")
  const [status, setStatus] = useState("all")
  const [kind, setKind] = useState("all")
  const [sort, setSort] = useState("newest")
  const [loading, setLoading] = useState(true)
  const [cleaning, setCleaning] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const pages = Math.max(1, Math.ceil(total / size))

  useEffect(() => {
    let alive = true
    setLoading(true)
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ status, sort, page: String(page), size: String(size) })
      if (kind !== "all") params.set("type", kind)
      if (q.trim()) params.set("q", q.trim())
      api<{ items: MediaItem[]; total: number; summary: MediaSummary }>(`/admin/media?${params.toString()}`)
        .then((data) => {
          if (!alive) return
          setItems(data.items || [])
          setTotal(data.total || 0)
          setSummary(data.summary || EMPTY_SUMMARY)
        })
        .catch((e: any) => {
          if (alive) toast.error(e?.message || "媒体库加载失败")
        })
        .finally(() => alive && setLoading(false))
    }, 220)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [q, status, kind, sort, page, refreshKey, toast])

  async function cleanup() {
    if (summary.unused === 0) return
    const ok = window.confirm(
      `将清理所有未关联且已过保护期的媒体文件，预计释放 ${formatBytes(summary.unusedSize)}。此操作不可恢复，确定继续吗？`,
    )
    if (!ok) return
    setCleaning(true)
    try {
      const res = await api<{ removed: number; freed: number }>("/admin/media/cleanup", { method: "POST" })
      toast.success(`已清理 ${res.removed} 个文件，释放 ${formatBytes(res.freed)}`)
      setPage(1)
      setRefreshKey((v) => v + 1)
    } catch (e: any) {
      toast.error(e?.message || "清理失败")
    } finally {
      setCleaning(false)
    }
  }

  const stats = [
    { label: "文件总数", value: String(summary.total) },
    { label: "已使用", value: String(summary.used) },
    { label: "未关联", value: String(summary.unused) },
    { label: "可释放", value: formatBytes(summary.unusedSize) },
  ]

  return (
    <div className="max-w-4xl space-y-5">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-border px-4 py-3">
            <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">{s.label}</p>
            <p className="mt-1 font-mono text-lg font-medium tabular-nums">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2.5 rounded-xl border border-border p-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative w-full sm:w-56">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setPage(1)
            }}
            placeholder="搜索文件名或路径"
            className="h-9 pl-9 text-[13px]"
          />
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-border p-0.5">
          {[
            { key: "all", label: "全部" },
            { key: "used", label: "已使用" },
            { key: "unused", label: "未关联" },
          ].map((f) => (
            <button
              key={f.key}
              onClick={() => {
                setStatus(f.key)
                setPage(1)
              }}
              className={cn(
                "rounded-md px-2.5 py-1.5 text-[12px] transition-colors",
                status === f.key ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <select
          value={kind}
          onChange={(e) => {
            setKind(e.target.value)
            setPage(1)
          }}
          aria-label="按文件类型筛选"
          className="h-9 rounded-md border border-input bg-transparent px-2 text-[12px] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <option value="all">全部格式</option>
          <option value="jpg">JPG</option>
          <option value="jpeg">JPEG</option>
          <option value="png">PNG</option>
          <option value="gif">GIF</option>
          <option value="webp">WebP</option>
        </select>
        <select
          value={sort}
          onChange={(e) => {
            setSort(e.target.value)
            setPage(1)
          }}
          className="h-9 rounded-md border border-input bg-transparent px-2 text-[12px] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <option value="newest">最新上传</option>
          <option value="oldest">最早上传</option>
          <option value="largest">文件最大</option>
        </select>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={cleanup}
          disabled={cleaning || summary.unused === 0}
          className="h-9 shrink-0 rounded-lg px-3 text-[12px] sm:ml-auto"
        >
          <Trash2 className="size-3.5" /> {cleaning ? "清理中…" : `清理未关联`}
        </Button>
      </div>

      {loading && items.length === 0 ? (
        <Spinner />
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center text-sm text-muted-foreground">
          <ImageOff className="mx-auto size-7" />
          <p className="mt-3">没有符合条件的媒体文件</p>
        </div>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
          {items.map((item) => (
            <div key={item.path} className="flex gap-3 p-3 sm:items-center">
              <a
                href={item.path}
                target="_blank"
                rel="noreferrer"
                className="size-16 shrink-0 overflow-hidden rounded-lg border border-border bg-secondary"
              >
                <img src={item.path} alt="" loading="lazy" className="size-full object-cover" />
              </a>
              <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-[12px] text-foreground">{item.name}</p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">{item.path}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {item.used ? (
                    <>
                      <span className="rounded border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-400">
                        已使用
                      </span>
                      {item.usage.map((u) => (
                        <span key={u} className="rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          {u}
                        </span>
                      ))}
                    </>
                  ) : (
                    <>
                      <span className="rounded border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-700 dark:text-amber-400">
                        未关联
                      </span>
                      {!item.cleanable && (
                        <span className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          <AlertTriangle className="size-2.5" /> 保护期
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>
              <div className="shrink-0 text-right text-[11px] text-muted-foreground">
                <p className="font-mono tabular-nums">{formatBytes(item.size)}</p>
                <p className="mt-0.5">{formatDate(item.modified)}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      <Pager page={page} pages={pages} total={total} onChange={setPage} />

      <p className="text-[12px] leading-relaxed text-muted-foreground">
        清理只针对未被主题、回复、用户头像、系统设置或表情资源引用的图片。上传后 10 分钟内的文件处于保护期，避免误删尚未保存的内容。
      </p>
    </div>
  )
}
