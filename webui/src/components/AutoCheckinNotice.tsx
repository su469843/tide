import { useEffect, useState } from "react"
import { useLocation } from "react-router-dom"
import { CalendarCheck, Sparkles, X } from "lucide-react"
import type { AutoCheckinResult } from "@/lib/types"

const KEY = "tide.autoCheckin"
const EVENT = "tide:notice"

function readNotice(): string {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return ""
    sessionStorage.removeItem(KEY)
    return raw
  } catch {
    return ""
  }
}

export function AutoCheckinNotice() {
  const { pathname } = useLocation()
  const [message, setMessage] = useState("")

  useEffect(() => {
    setMessage(readNotice())
  }, [pathname])

  useEffect(() => {
    const onNotice = () => setMessage(readNotice())
    window.addEventListener(EVENT, onNotice)
    return () => window.removeEventListener(EVENT, onNotice)
  }, [])

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(""), 9000)
    return () => window.clearTimeout(timer)
  }, [message])

  if (!message) return null

  return (
    <div className="mx-auto w-full max-w-[820px] px-4 pt-3 sm:px-6">
      <div className="flex items-center gap-2.5 rounded-xl border border-border bg-secondary/60 px-3.5 py-2.5 text-[13px]">
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-background text-foreground">
          {message.includes("已签到") ? <CalendarCheck className="size-4" /> : <Sparkles className="size-4" />}
        </span>
        <p className="min-w-0 flex-1 leading-snug">{message}</p>
        <button
          type="button"
          onClick={() => setMessage("")}
          aria-label="关闭提示"
          className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  )
}

export function notifyAutoCheckin(result: AutoCheckinResult, login = false) {
  if (!result.checkedIn) return
  if (result.duplicate) {
    queueAutoCheckinNotice(`今日已签到，连续 ${result.streak} 天，继续保持。`)
    return
  }
  const extra = result.awarded?.length ? `，任务奖励 ${result.awarded.reduce((n, a) => n + a.reward, 0)} 积分` : ""
  queueAutoCheckinNotice(`${login ? "登录" : "访问"}自动签到成功，+${result.todayPoints} 积分${extra}，连续 ${result.streak} 天。`)
}

export function queueAutoCheckinNotice(message: string) {
  try {
    sessionStorage.setItem(KEY, message)
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(EVENT))
}
