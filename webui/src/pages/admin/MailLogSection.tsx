import { useEffect, useState } from "react"
import { Mail } from "lucide-react"
import { api } from "@/lib/api"
import type { MailLog, MailLogStats, Paged } from "@/lib/types"
import { Badge } from "@/components/ui/badge"
import { Spinner } from "@/components/Spinner"
import { Pager } from "@/components/Pager"
import { useToast } from "@/components/Toast"
import { cn } from "@/lib/utils"

const KIND_LABELS: Record<string, string> = {
  notify: "互动提醒",
  test: "测试邮件",
  verify: "邮箱验证",
  "password-reset": "密码重置",
  welcome: "欢迎邮件",
}

function kindLabel(kind: string): string {
  return KIND_LABELS[kind] || kind || "其他"
}

function formatTime(v: string): string {
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return v
  return d.toLocaleString("zh-CN", { hour12: false })
}

function clip(text: string, n: number): string {
  const chars = Array.from(text)
  return chars.length > n ? chars.slice(0, n).join("") + "…" : text
}

export function MailLogSection() {
  const toast = useToast()
  const size = 20
  const [status, setStatus] = useState<"all" | "sent" | "failed">("all")
  const [items, setItems] = useState<MailLog[]>([])
  const [stats, setStats] = useState<MailLogStats>({ sent: 0, failed: 0, today: 0 })
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState<number | null>(null)
  const pages = Math.max(1, Math.ceil(total / size))

  useEffect(() => {
    let alive = true
    setLoading(true)
    const qs = new URLSearchParams({ page: String(page), size: String(size) })
    if (status !== "all") qs.set("status", status)
    api<Paged<MailLog> & { stats?: MailLogStats }>(`/admin/mail-logs?${qs.toString()}`)
      .then((data) => {
        if (!alive) return
        setItems(data.items || [])
        setTotal(data.total || 0)
        if (data.stats) setStats(data.stats)
      })
      .catch((err) => {
        if (!alive) return
        setItems([])
        toast.error(err instanceof Error ? err.message : "加载邮件记录失败")
      })
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [status, page, toast])

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { key: "all", label: "全部" },
            { key: "sent", label: "成功" },
            { key: "failed", label: "失败" },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => {
                setStatus(tab.key as typeof status)
                setPage(1)
                setExpanded(null)
              }}
              className={cn(
                "rounded-lg px-2.5 py-1.5 text-[13px] transition-colors",
                status === tab.key ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground sm:ml-auto">
          <span>成功 {stats.sent}</span>
          <span>失败 {stats.failed}</span>
          <span>今日 {stats.today}</span>
          <span className="text-muted-foreground/60">共 {total} 条</span>
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-14 text-center">
          <Mail className="mx-auto mb-2 size-5 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">暂无邮件发送记录</p>
          <p className="mt-1 text-xs text-muted-foreground">系统发出验证、通知或测试邮件后会在此显示结果。</p>
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border border-border md:block">
            <div className="grid grid-cols-[9.5rem_11rem_6rem_1fr_4.5rem] items-center gap-3 border-b border-border bg-secondary/40 px-4 py-2 text-xs font-medium text-muted-foreground">
              <span>时间</span>
              <span>收件人</span>
              <span>类型</span>
              <span>主题</span>
              <span className="text-right">状态</span>
            </div>
            <div className="divide-y divide-border">
              {items.map((log) => (
                <div key={log.id} className="px-4 py-3">
                  <div className="grid grid-cols-[9.5rem_11rem_6rem_1fr_4.5rem] items-center gap-3">
                    <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{formatTime(log.createdAt)}</span>
                    <span className="truncate text-[12px]" title={log.to}>
                      {log.to}
                    </span>
                    <span className="text-[12px] text-muted-foreground">{kindLabel(log.kind)}</span>
                    <div className="min-w-0">
                      <p className="truncate text-[13px]" title={log.subject}>
                        {log.subject || "（无主题）"}
                      </p>
                      {log.status === "failed" && log.error && (
                        <button
                          type="button"
                          onClick={() => setExpanded(expanded === log.id ? null : log.id)}
                          className="mt-0.5 block max-w-full truncate text-left text-[11px] text-destructive/80 hover:text-destructive"
                          title={expanded === log.id ? "收起失败原因" : "展开失败原因"}
                        >
                          {expanded === log.id ? log.error : clip(log.error, 48)}
                          <span className="ml-1 underline underline-offset-2">{expanded === log.id ? "收起" : "展开"}</span>
                        </button>
                      )}
                    </div>
                    <div className="flex justify-end">
                      <Badge
                        variant={log.status === "sent" ? "secondary" : "outline"}
                        className={cn("rounded-md font-normal", log.status === "failed" && "border-destructive/40 text-destructive")}
                      >
                        {log.status === "sent" ? "成功" : "失败"}
                      </Badge>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="divide-y divide-border rounded-xl border border-border md:hidden">
            {items.map((log) => (
              <div key={log.id} className="space-y-1.5 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium">{log.subject || "（无主题）"}</p>
                    <p className="mt-0.5 text-[12px] text-muted-foreground break-all">{log.to}</p>
                  </div>
                  <Badge
                    variant={log.status === "sent" ? "secondary" : "outline"}
                    className={cn("shrink-0 rounded-md font-normal", log.status === "failed" && "border-destructive/40 text-destructive")}
                  >
                    {log.status === "sent" ? "成功" : "失败"}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                  <span>{kindLabel(log.kind)}</span>
                  <span className="tabular-nums">{formatTime(log.createdAt)}</span>
                </div>
                {log.status === "failed" && log.error && (
                  <>
                    <p className="break-words text-[11px] text-destructive/80">{clip(log.error, 80)}</p>
                    {Array.from(log.error).length > 80 && (
                      <button
                        type="button"
                        onClick={() => setExpanded(expanded === log.id ? null : log.id)}
                        className="text-[11px] text-muted-foreground underline underline-offset-2"
                      >
                        {expanded === log.id ? "收起原因" : "展开完整原因"}
                      </button>
                    )}
                    {expanded === log.id && <p className="break-words rounded-lg bg-secondary/50 p-2 text-[11px] text-destructive/80">{log.error}</p>}
                  </>
                )}
              </div>
            ))}
          </div>

          <Pager page={page} pages={pages} total={total} onChange={setPage} unit="封" />
        </>
      )}
    </div>
  )
}
