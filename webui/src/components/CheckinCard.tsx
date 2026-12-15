import { useEffect, useRef, useState } from "react"
import { CalendarCheck, Check, ChevronDown, Sparkles } from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { CaptchaDialog } from "@/components/CaptchaDialog"
import { useToast } from "@/components/Toast"
import { cn } from "@/lib/utils"

interface Task {
  id: number
  title: string
  action: string
  goal: number
  reward: number
  period: string
  progress: number
  claimed: boolean
}

interface HistoryRow {
  day: string
  points: number
  streak: number
}

interface Status {
  enabled: boolean
  mode: "auto" | "manual"
  checkedIn: boolean
  streak: number
  points: number
  balance: number
  todayPoints: number
  captchaOn: boolean
  tasks: Task[]
  history: HistoryRow[]
}

const ACTION_LABEL: Record<string, string> = { checkin: "签到", topic: "发帖", post: "发帖", reply: "回复" }

export function CheckinCard() {
  const toast = useToast()
  const [status, setStatus] = useState<Status | null>(null)
  const [loading, setLoading] = useState(false)
  const [captchaOpen, setCaptchaOpen] = useState(false)
  const [open, setOpen] = useState(() => typeof window !== "undefined" && window.location.hash === "#checkin")
  const pendingRef = useRef(false)

  const load = () => {
    api<Status>("/checkin")
      .then(setStatus)
      .catch(() => {})
  }
  useEffect(load, [])

  // 从菜单点「每日签到」跳转 /u/<id>#checkin 时自动展开，不用再点一次。
  useEffect(() => {
    const sync = () => {
      if (window.location.hash === "#checkin") setOpen(true)
    }
    sync()
    window.addEventListener("hashchange", sync)
    return () => window.removeEventListener("hashchange", sync)
  }, [])

  async function perform(token: string) {
    setLoading(true)
    try {
      const res = await api<{ checkedIn: boolean; streak: number; todayPoints: number; balance: number; duplicate?: boolean; awarded?: { title: string; reward: number }[] }>(
        "/checkin",
        { method: "POST", json: { captchaToken: token } },
      )
      if (res.duplicate) {
        toast.success("今天已经签到过了")
      } else {
        const bonus = res.awarded && res.awarded.length > 0 ? `，任务奖励 ${res.awarded.reduce((n, a) => n + a.reward, 0)} 积分` : ""
        toast.success(`签到成功 +${res.todayPoints} 积分${bonus}`)
      }
      load()
    } catch (e: any) {
      toast.error(e.message || "签到失败")
    } finally {
      setLoading(false)
    }
  }

  function checkin() {
    if (!status || status.checkedIn || loading) return
    if (status.captchaOn) {
      pendingRef.current = true
      setCaptchaOpen(true)
      return
    }
    void perform("")
  }

  if (!status || !status.enabled) return null

  const pendingTasks = status.tasks.filter((t) => !t.claimed)
  const checkedDays = new Set((status.history || []).map((h) => h.day))
  if (status.checkedIn) checkedDays.add(new Date().toISOString().slice(0, 10))
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (6 - i))
    return {
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
      label: ["日", "一", "二", "三", "四", "五", "六"][d.getDay()],
      active: checkedDays.has(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`),
      today: i === 6,
    }
  })

  return (
    <div className="mt-6 overflow-hidden rounded-xl border border-border bg-card">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="checkin-detail"
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-secondary/40"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-foreground text-background">
          <CalendarCheck className="size-[17px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-semibold">每日签到</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
              <Sparkles className="size-3" /> {status.balance} 积分
            </span>
            {status.streak > 0 && (
              <span className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">连续 {status.streak} 天</span>
            )}
          </span>
          <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
            {status.checkedIn ? `今日已签到${status.todayPoints ? ` · +${status.todayPoints} 积分` : ""}` : "点开查看进度与签到"}
          </span>
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div id="checkin-detail">
          <div className="flex flex-col gap-4 border-t border-border p-4 sm:flex-row sm:items-start">
            <div className="min-w-0 flex-1">
              <p className="text-xs leading-relaxed text-muted-foreground">
                {status.checkedIn
                  ? `今天已签到，获得 ${status.todayPoints} 积分。`
                  : status.mode === "auto"
                    ? "每天访问社区后自动签到，连续签到有额外加成。"
                    : "每天签到领取积分，连续签到有额外加成。"}
              </p>
              <div className="mt-3 flex items-center gap-1.5">
                {week.map((d) => (
                  <div key={d.key} className="flex flex-1 flex-col items-center gap-1">
                    <span
                      className={
                        d.active
                          ? "grid size-6 place-items-center rounded-full bg-foreground text-[10px] text-background"
                          : "grid size-6 place-items-center rounded-full border border-border text-[10px] text-muted-foreground"
                      }
                    >
                      {d.active ? <Check className="size-3" /> : d.label}
                    </span>
                    <span className={d.today ? "text-[10px] font-medium" : "text-[10px] text-muted-foreground"}>周{d.label}</span>
                  </div>
                ))}
              </div>
            </div>
            <Button
              size="sm"
              onClick={checkin}
              disabled={status.checkedIn || loading || status.mode === "auto"}
              className="h-9 w-full shrink-0 rounded-lg px-4 sm:w-auto"
            >
              {status.checkedIn ? (
                <>
                  <Check className="size-3.5" /> 今日已签到
                </>
              ) : loading ? (
                "签到中…"
              ) : status.mode === "auto" ? (
                "自动签到"
              ) : (
                "签到"
              )}
            </Button>
          </div>

          {pendingTasks.length > 0 && (
            <div className="border-t border-border px-4 py-3">
              <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">进行中的任务</div>
              <div className="space-y-1.5">
                {pendingTasks.map((t) => (
                  <div key={t.id} className="flex items-center gap-3 text-xs">
                    <span className="w-10 shrink-0 text-muted-foreground">{ACTION_LABEL[t.action] || t.action}</span>
                    <span className="min-w-0 flex-1 truncate">{t.title}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {t.progress}/{t.goal}
                    </span>
                    <span className="w-10 shrink-0 text-right font-medium tabular-nums">+{t.reward}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <CaptchaDialog
        open={captchaOpen}
        scene="checkin"
        onOpenChange={(open) => {
          setCaptchaOpen(open)
          if (!open) pendingRef.current = false
        }}
        onPass={(token) => {
          if (pendingRef.current) {
            pendingRef.current = false
            void perform(token)
          }
        }}
      />
    </div>
  )
}