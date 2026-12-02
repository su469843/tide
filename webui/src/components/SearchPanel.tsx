import { useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { ArrowLeft, ArrowRight, Clock3, Hash, Loader2, Search, X } from "lucide-react"
import { api } from "@/lib/api"
import type { Tag, Topic } from "@/lib/types"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { numberShort, timeAgo } from "@/lib/format"
import { topicPath } from "@/lib/topic-link"
import { cn } from "@/lib/utils"

const RECENT_KEY = "tide_recent_searches"

function readRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string").slice(0, 6) : []
  } catch {
    return []
  }
}

export function SearchPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate()
  const [q, setQ] = useState("")
  const [results, setResults] = useState<Topic[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(-1)
  const [recent, setRecent] = useState<string[]>([])
  const [tags, setTags] = useState<Tag[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) {
      setActive(-1)
      return
    }
    setRecent(readRecent())
    setQ("")
    setResults([])
    setTotal(0)
    api<{ items: Tag[] }>("/tags")
      .then((d) => setTags((d.items || []).slice(0, 8)))
      .catch(() => {})
  }, [open])

  useEffect(() => {
    const term = q.trim()
    if (!term) {
      setResults([])
      setTotal(0)
      setLoading(false)
      return
    }
    setLoading(true)
    let stale = false
    const timer = window.setTimeout(() => {
      api<{ items: Topic[]; total: number }>(`/topics?q=${encodeURIComponent(term)}&size=6`)
        .then((d) => {
          if (stale) return
          setResults(d.items || [])
          setTotal(d.total || 0)
        })
        .catch(() => {
          if (!stale) {
            setResults([])
            setTotal(0)
          }
        })
        .finally(() => {
          if (!stale) setLoading(false)
        })
    }, 220)
    return () => {
      stale = true
      window.clearTimeout(timer)
    }
  }, [q])

  function remember(term: string) {
    const next = [term, ...readRecent().filter((x) => x !== term)].slice(0, 6)
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next))
    } catch {
      /* ignore */
    }
    setRecent(next)
  }

  function clearRecent() {
    try {
      localStorage.removeItem(RECENT_KEY)
    } catch {
      /* ignore */
    }
    setRecent([])
  }

  function submit(term = q) {
    const value = term.trim()
    if (!value) return
    remember(value)
    onOpenChange(false)
    navigate(`/?q=${encodeURIComponent(value)}`)
  }

  function openTopic(topic: Topic) {
    if (q.trim()) remember(q.trim())
    onOpenChange(false)
    navigate(topicPath(topic.id))
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" && results.length > 0) {
      e.preventDefault()
      setActive((i) => (i + 1) % results.length)
    } else if (e.key === "ArrowUp" && results.length > 0) {
      e.preventDefault()
      setActive((i) => (i <= 0 ? results.length - 1 : i - 1))
    } else if (e.key === "Enter" && active >= 0 && results[active]) {
      e.preventDefault()
      openTopic(results[active])
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-0 flex h-dvh max-h-dvh w-full max-w-full translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-0 p-0 sm:top-[12vh] sm:h-auto sm:max-h-[70vh] sm:max-w-[600px] sm:rounded-2xl sm:border [&>button]:hidden">
        <DialogTitle className="sr-only">搜索社区</DialogTitle>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (active >= 0 && results[active]) openTopic(results[active])
            else submit()
          }}
          className="flex items-center gap-2 border-b border-border px-4 py-3 sm:px-5"
        >
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="关闭搜索"
            className="-ml-1 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:hidden"
          >
            <ArrowLeft className="size-[18px]" />
          </button>
          <Search className="hidden size-[18px] shrink-0 text-muted-foreground sm:block" />
          <Input
            ref={inputRef}
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setActive(-1)
            }}
            onKeyDown={onKeyDown}
            placeholder="搜索主题、正文…"
            className="h-9 flex-1 border-0 bg-transparent px-1 text-[16px] shadow-none focus-visible:ring-0"
          />
          {q && (
            <button
              type="button"
              onClick={() => {
                setQ("")
                inputRef.current?.focus()
              }}
              aria-label="清空搜索"
              className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
          <kbd className="hidden rounded border border-border px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-muted-foreground sm:block">
            Esc
          </kbd>
          <Button type="submit" size="sm" className="h-8 rounded-lg px-3 text-[13px] sm:hidden">
            搜索
          </Button>
        </form>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {loading && q.trim() ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" /> 正在检索…
            </div>
          ) : q.trim() ? (
            results.length > 0 ? (
              <div className="p-2 sm:p-3">
                <div className="px-2 pb-1.5 text-[11px] text-muted-foreground">找到 {numberShort(total)} 个相关主题</div>
                {results.map((topic, i) => (
                  <button
                    key={topic.id}
                    type="button"
                    onMouseEnter={() => setActive(i)}
                    onClick={() => openTopic(topic)}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-lg px-2.5 py-2.5 text-left transition-colors",
                      active === i ? "bg-secondary" : "hover:bg-secondary/60",
                    )}
                  >
                    <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded bg-secondary text-[10px] text-muted-foreground">
                      {topic.category?.name?.slice(0, 1) || "帖"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium leading-snug">{topic.title}</span>
                      <span className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                        <span>{topic.category?.name}</span>
                        <span>·</span>
                        <span>{numberShort(topic.replyCount)} 回复</span>
                        <span>·</span>
                        <span>{timeAgo(topic.lastPostAt || topic.createdAt)}</span>
                      </span>
                    </span>
                    <ArrowRight className="mt-1 size-3.5 shrink-0 text-muted-foreground/60" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => submit()}
                  className="mt-1 flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-border py-2 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  查看全部 {numberShort(total)} 条结果 <ArrowRight className="size-3" />
                </button>
              </div>
            ) : (
              <div className="px-4 py-12 text-center">
                <p className="text-sm text-muted-foreground">没有找到与「{q.trim()}」相关的主题</p>
                <button type="button" onClick={() => submit()} className="mt-3 text-xs text-foreground underline underline-offset-4">
                  在首页查看搜索结果
                </button>
              </div>
            )
          ) : (
            <div className="space-y-5 p-4 sm:p-5">
              {recent.length > 0 && (
                <section>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <Clock3 className="size-3" /> 最近搜索
                    </span>
                    <button
                      type="button"
                      onClick={clearRecent}
                      className="rounded px-1 py-0.5 text-[11px] transition-colors hover:bg-secondary hover:text-foreground"
                    >
                      清空
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {recent.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => {
                          setQ(term)
                          inputRef.current?.focus()
                        }}
                        className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </section>
              )}
              {tags.length > 0 && (
                <section>
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <Hash className="size-3" /> 热门标签
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {tags.map((tag) => (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => {
                          remember(tag.name)
                          onOpenChange(false)
                          navigate(`/?tag=${encodeURIComponent(tag.slug)}`)
                        }}
                        className="rounded-full bg-secondary px-2.5 py-1 text-xs text-secondary-foreground transition-colors hover:bg-secondary/70"
                      >
                        #{tag.name}
                      </button>
                    ))}
                  </div>
                </section>
              )}
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                支持标题与正文关键词检索，按 ↑ ↓ 选择结果，回车打开。
              </p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}