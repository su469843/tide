import { useEffect, useRef, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { CalendarCheck, Check, Sparkles } from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { CaptchaDialog } from "@/components/CaptchaDialog"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useToast } from "@/components/Toast"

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

const CHECKIN_OPEN_EVENT = "tide:checkin-open"

// 签到是独立功能：任何入口只需调用它，弹层自己负责拉状态与提交。
export function openCheckinDialog() {
  window.dispatchEvent(new CustomEvent(CHECKIN_OPEN_EVENT))
}

export function CheckinDialog() {
  const toast = useToast()
  const location = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState<Status | null>(null)
  const [loading, setLoading] = useState(false)
  const [captchaOpen, setCaptchaOpen] = useState(false)
  const pendingRef = useRef(false)

  const load = () => {
    api<Status>("/checkin")
      .then(setStatus)
      .catch(() => {})
  }

  useEffect(() => {
    const onOpen = () => setOpen(true)
    window.addEventListener(CHECKIN_OPEN_EVENT, onOpen)
    return () => window.removeEventListener(CHECKIN_OPEN_EVENT, onOpen)
  }, [])

  // 兼容旧链接 /u/<id>#checkin：SPA 内改 hash 不会重挂载，所以监听路由的 hash。
  useEffect(() => {
    if (location.hash !== "#checkin") return
    setOpen(true)
    navigate(location.pathname + location.search, { replace: true })
  }, [location.hash, location.pathname, location.search, navigate])

  useEffect(() => {
    if (!open) return
    load()
  }, [open])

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

  const pendingTasks = status ? status.tasks.filter((t) => !t.claimed) : []
  const checkedDays = new Set(((status && status.history) || []).map((h) => h.day))
  if (status && status.checkedIn) checkedDays.add(new Date().toISOString().slice(0, 10))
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
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md p-0">
          <DialogHeader className="border-b border-border px-5 pb-4 pt-5">
            <DialogTitle className="flex items-center gap-2 text-base">
              <CalendarCheck className="size-4" /> 每日签到
            </DialogTitle>
            <DialogDescription className="text-xs">
              {status && status.checkedIn
                ? `今天已签到，获得 ${status.todayPoints} 积分。`
                : status && status.mode === "auto"
                  ? "每天访问社区后自动签到，连续签到有额外加成。"
                  : "每天签到领取积分，连续签到有额外加成。"}
            </DialogDescription>
          </DialogHeader>

          {!status ? (
            <div className="flex items-center justify-center gap-2 px-5 py-10 text-xs text-muted-foreground">
              <span className="size-4 animate-spin rounded-full border-2 border-border border-t-foreground" /> 加载中…
            </div>
          ) : !status.enabled ? (
            <div className="px-5 py-10 text-center text-sm text-muted-foreground">签到功能当前已关闭。</div>
          ) : (
            <div className="px-5 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs text-muted-foreground">
                  <Sparkles className="size-3" /> {status.balance} 积分
                </span>
                {status.streak > 0 && (
                  <span className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground">
                    连续 {status.streak} 天
                  </span>
                )}
              </div>

              <div className="mt-4 flex items-center gap-1.5">
                {week.map((d) => (
                  <div key={d.key} className="flex flex-1 flex-col items-center gap-1">
                    <span
                      className={
                        d.active
                          ? "grid size-7 place-items-center rounded-full bg-foreground text-[10px] text-background"
                          : "grid size-7 place-items-center rounded-full border border-border text-[10px] text-muted-foreground"
                      }
                    >
                      {d.active ? <Check className="size-3" /> : d.label}
                    </span>
                    <span className={d.today ? "text-[10px] font-medium" : "text-[10px] text-muted-foreground"}>周{d.label}</span>
                  </div>
                ))}
              </div>

              <Button
                size="sm"
                onClick={checkin}
                disabled={status.checkedIn || loading || status.mode === "auto"}
                className="mt-4 h-10 w-full rounded-lg"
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
                  "立即签到"
                )}
              </Button>

              {pendingTasks.length > 0 && (
                <div className="mt-4 border-t border-border pt-3">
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
        </DialogContent>
      </Dialog>

      <CaptchaDialog
        open={captchaOpen}
        scene="checkin"
        onOpenChange={(next) => {
          setCaptchaOpen(next)
          if (!next) pendingRef.current = false
        }}
        onPass={(token) => {
          if (pendingRef.current) {
            pendingRef.current = false
            void perform(token)
          }
        }}
      />
    </>
  )
}
