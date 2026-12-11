import { useEffect, useRef, useState } from "react"
import { AtSign, Search, X } from "lucide-react"
import { api } from "@/lib/api"
import { UserAvatar } from "@/components/UserAvatar"
import { Spinner } from "@/components/Spinner"
import { cn } from "@/lib/utils"

export type MentionUser = { id: number; username: string; nickname: string; avatar: string }

export function MentionPicker({
  onPick,
  className,
  disabled = false,
}: {
  onPick: (text: string) => void
  className?: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState("")
  const [items, setItems] = useState<MentionUser[]>([])
  const [loading, setLoading] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => inputRef.current?.focus(), 60)
    return () => clearTimeout(t)
  }, [open])

  useEffect(() => {
    if (!open) return
    function onDoc(e: MouseEvent) {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", onDoc)
    return () => document.removeEventListener("mousedown", onDoc)
  }, [open])

  useEffect(() => {
    if (!open) return
    const term = q.trim()
    if (!term) {
      setItems([])
      setLoading(false)
      return
    }
    let alive = true
    setLoading(true)
    const timer = setTimeout(() => {
      api<{ items: MentionUser[] }>(`/users/search?q=${encodeURIComponent(term)}`)
        .then((d) => {
          if (alive) setItems(d.items || [])
        })
        .catch(() => {
          if (alive) setItems([])
        })
        .finally(() => {
          if (alive) setLoading(false)
        })
    }, 200)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [q, open])

  function pick(user: MentionUser) {
    onPick(`@${user.username} `)
    setOpen(false)
    setQ("")
  }

  return (
    <div ref={box} className={cn("relative", className)}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        aria-label="提及用户"
        aria-expanded={open}
        className={cn(
          "grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:opacity-35",
          open && "bg-background text-foreground",
        )}
      >
        <AtSign className="size-3.5" />
      </button>
      {open && (
        <div className="fixed inset-x-3 bottom-4 z-[60] w-auto overflow-hidden rounded-xl border border-border bg-popover shadow-xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:top-full sm:left-0 sm:mt-2 sm:w-64">
          <div className="flex items-center gap-2 border-b border-border px-2.5 py-2">
            <Search className="size-3.5 shrink-0 text-muted-foreground" />
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && items.length > 0) {
                  e.preventDefault()
                  pick(items[0])
                }
                if (e.key === "Escape") setOpen(false)
              }}
              placeholder="搜索用户名或昵称"
              className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="关闭提及面板"
              className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground sm:hidden"
            >
              <X className="size-3.5" />
            </button>
          </div>
          <div className="max-h-64 overflow-y-auto p-1">
            {loading ? (
              <div className="py-4">
                <Spinner />
              </div>
            ) : items.length === 0 ? (
              <p className="px-3 py-4 text-xs text-muted-foreground">{q.trim() ? "没有匹配的用户" : "输入用户名或昵称"}</p>
            ) : (
              items.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => pick(u)}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-secondary"
                >
                  <UserAvatar user={u} className="size-6" />
                  <span className="truncate text-sm">{u.nickname || u.username}</span>
                  <span className="ml-auto truncate text-xs text-muted-foreground">@{u.username}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
