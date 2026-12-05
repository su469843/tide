import { useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { BarChart3, Check } from "lucide-react"
import { api } from "@/lib/api"
import type { Poll } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { useToast } from "@/components/Toast"
import { cn } from "@/lib/utils"

interface PollCardProps {
  topicId: number
  poll: Poll
  onChange?: (poll: Poll) => void
}

export function PollCard({ topicId, poll, onChange }: PollCardProps) {
  const { user } = useApp()
  const toast = useToast()
  const [selected, setSelected] = useState<number[]>(poll.myVotes || [])
  const [submitting, setSubmitting] = useState(false)

  const voted = (poll.myVotes?.length || 0) > 0
  const closed = !!poll.closesAt && new Date(poll.closesAt).getTime() < Date.now()
  const showResults = voted || closed

  const total = poll.totalVotes || 0
  const percents = useMemo(() => {
    const map = new Map<number, number>()
    for (const option of poll.options) {
      map.set(option.id, total > 0 ? Math.round((option.votes / total) * 100) : 0)
    }
    return map
  }, [poll.options, total])

  function toggle(optionId: number) {
    if (closed) return
    setSelected((prev) => {
      if (poll.multiple) {
        return prev.includes(optionId) ? prev.filter((id) => id !== optionId) : [...prev, optionId]
      }
      return [optionId]
    })
  }

  async function submit() {
    if (!user || selected.length === 0 || submitting) return
    setSubmitting(true)
    try {
      const updated = await api<Poll>(`/topics/${topicId}/poll/vote`, {
        json: { optionIds: selected },
      })
      setSelected(updated.myVotes || selected)
      onChange?.(updated)
      toast.success(voted ? "投票已更新" : "投票成功")
    } catch (e: any) {
      toast.error(e.message || "投票失败")
    } finally {
      setSubmitting(false)
    }
  }

  const dirty = selected.length > 0 && [...selected].sort().join(",") !== [...(poll.myVotes || [])].sort().join(",")

  return (
    <div className="mt-6 rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <BarChart3 className="size-4" /> 投票
        </div>
        <span className="text-[11px] text-muted-foreground">{total} 人参与{closed ? " · 已结束" : ""}</span>
      </div>
      <p className="mb-3 text-[15px] font-medium text-foreground">{poll.question}</p>

      <div className="space-y-2">
        {poll.options.map((option) => {
          const checked = selected.includes(option.id)
          const mine = (poll.myVotes || []).includes(option.id)
          const percent = percents.get(option.id) || 0
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => toggle(option.id)}
              disabled={closed}
              aria-pressed={checked}
              className={cn(
                "relative flex w-full items-center gap-2.5 overflow-hidden rounded-lg border px-3 py-2.5 text-left text-[13px] transition-colors",
                checked ? "border-foreground/40" : "border-border",
                closed ? "cursor-default" : "hover:border-foreground/30 hover:bg-secondary/40",
              )}
            >
              {showResults && (
                <span
                  className={cn("absolute inset-y-0 left-0 -z-0", mine ? "bg-foreground/10" : "bg-secondary/60")}
                  style={{ width: `${percent}%` }}
                />
              )}
              <span
                className={cn(
                  "relative z-10 grid size-4 shrink-0 place-items-center border",
                  poll.multiple ? "rounded-[4px]" : "rounded-full",
                  checked || mine ? "border-foreground bg-foreground text-background" : "border-muted-foreground/50",
                )}
              >
                {(checked || mine) && <Check className="size-3" strokeWidth={3} />}
              </span>
              <span className="relative z-10 flex-1 break-words">{option.text}</span>
              {showResults && (
                <span className="relative z-10 shrink-0 font-mono text-[12px] tabular-nums text-muted-foreground">
                  {percent}%
                </span>
              )}
            </button>
          )
        })}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">
          {poll.multiple ? "可多选" : "单选"}
          {voted ? " · 点击选项可修改" : ""}
        </span>
        {closed ? (
          <span className="text-[12px] text-muted-foreground">投票已结束</span>
        ) : !user ? (
          <Button asChild size="sm" variant="outline">
            <Link to={`/login?next=${encodeURIComponent(`/topic/${topicId}`)}`}>登录后投票</Link>
          </Button>
        ) : (
          <Button size="sm" onClick={submit} disabled={selected.length === 0 || submitting || (voted && !dirty)}>
            {submitting ? "提交中…" : voted ? "更新投票" : "投票"}
          </Button>
        )}
      </div>
    </div>
  )
}