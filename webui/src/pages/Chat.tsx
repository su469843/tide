import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { ArrowLeft, Bell, MessageCircle, Send, Users } from "lucide-react"
import { api } from "@/lib/api"
import type { ChatMessage, DirectMessage, DirectThread } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { UserAvatar } from "@/components/UserAvatar"
import { Empty } from "@/components/Empty"
import { Spinner } from "@/components/Spinner"
import { NotificationsPanel } from "@/components/NotificationsPanel"
import { EmojiPicker } from "@/components/EmojiPicker"
import { EmojiText } from "@/components/EmojiText"
import { loadEmojiPacks } from "@/lib/emoji"
import { useToast } from "@/components/Toast"
import { displayName, timeAgo } from "@/lib/format"
import { cn } from "@/lib/utils"

type Tab = "notice" | "hall" | "dm"

export function ChatPage() {
  const { user } = useApp()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const selectedParam = Number(params.get("dm") || 0)
  const selected = Number.isFinite(selectedParam) && selectedParam > 0 ? selectedParam : 0
  const msgParam = Number(params.get("msg") || 0)
  const tabParam = params.get("tab")
  const [tab, setTab] = useState<Tab>(selected ? "dm" : tabParam === "notice" ? "notice" : "hall")
  const [hall, setHall] = useState<ChatMessage[]>([])
  const [threads, setThreads] = useState<DirectThread[]>([])
  const [messages, setMessages] = useState<DirectMessage[]>([])
  const [target, setTarget] = useState<DirectThread["user"] | null>(null)
  const [input, setInput] = useState("")
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const hallLastId = useRef(0)
  const dmLastId = useRef(0)
  const bottomRef = useRef<HTMLDivElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const [emojiMap, setEmojiMap] = useState<Map<string, string>>(new Map())

  useEffect(() => {
    loadEmojiPacks().then((packs) => {
      const map = new Map<string, string>()
      for (const pack of packs) {
        for (const item of pack.items || []) map.set(item.code, item.src)
      }
      setEmojiMap(map)
    })
  }, [])

  const activeUser = useMemo(
    () => threads.find((t) => t.user.id === selected)?.user || target,
    [threads, selected, target],
  )

  const fetchHall = useCallback(async (incremental = false) => {
    try {
      const after = incremental ? hallLastId.current : 0
      const d = await api<{ items: ChatMessage[] }>(
        after > 0 ? `/chat/messages?after=${after}&limit=100` : "/chat/messages?limit=80",
      )
      const items = d.items || []
      if (after > 0) {
        if (items.length > 0) {
          hallLastId.current = items.reduce((max, item) => Math.max(max, item.id), 0)
          setHall((prev) => [...items.slice().reverse(), ...prev])
        }
      } else {
        hallLastId.current = items.reduce((max, item) => Math.max(max, item.id), 0)
        setHall(items)
      }
    } catch {
      /* ignore polling failures */
    }
  }, [])

  const fetchThreads = useCallback(async () => {
    if (!user) return
    try {
      const d = await api<{ items: DirectThread[] }>("/messages/threads")
      setThreads(d.items || [])
    } catch {
      /* ignore */
    }
  }, [user])

  const fetchMessages = useCallback(
    async (otherId: number, incremental = false) => {
      if (!otherId) return
      try {
        const after = incremental ? dmLastId.current : 0
        const d = await api<{ user: DirectThread["user"]; items: DirectMessage[] }>(
          after > 0 ? `/messages/${otherId}?after=${after}` : `/messages/${otherId}`,
        )
        const items = d.items || []
        if (after > 0) {
          if (items.length > 0) {
            dmLastId.current = items[items.length - 1].id
            setMessages((prev) => [...prev, ...items])
          }
        } else {
          dmLastId.current = items.length > 0 ? items[items.length - 1].id : 0
          setMessages(items)
        }
        setTarget(d.user)
        fetchThreads()
      } catch {
        /* ignore */
      }
    },
    [fetchThreads],
  )

  useEffect(() => {
    let alive = true
    setLoading(true)
    Promise.all([fetchHall(), user ? fetchThreads() : Promise.resolve()]).finally(() => {
      if (alive) setLoading(false)
    })
    return () => {
      alive = false
    }
  }, [fetchHall, fetchThreads, user])

  useEffect(() => {
    if (selected) {
      fetchMessages(selected)
      setTab("dm")
    }
  }, [fetchMessages, selected])

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return
      fetchHall(true)
      if (user) fetchThreads()
      if (user && selected) fetchMessages(selected, true)
    }, 6000)
    return () => window.clearInterval(timer)
  }, [fetchHall, fetchThreads, fetchMessages, selected, user])

  const activeMessages = tab === "hall" ? hall : messages
  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160
    if (nearBottom) bottomRef.current?.scrollIntoView({ block: "end" })
  }, [activeMessages.length, tab, selected])

  useEffect(() => {
    if (tab === "notice") return
    requestAnimationFrame(() => bottomRef.current?.scrollIntoView({ block: "end" }))
  }, [tab, selected])

  useEffect(() => {
    if (!msgParam) return
    setTab("hall")
  }, [msgParam])

  useEffect(() => {
    if (!msgParam || !hall.length) return
    const t = window.setTimeout(() => {
      document.getElementById(`chat-msg-${msgParam}`)?.scrollIntoView({ block: "center" })
    }, 80)
    return () => window.clearTimeout(t)
  }, [msgParam, hall.length])

  function openThread(id: number) {
    const next = new URLSearchParams(params)
    next.set("dm", String(id))
    setParams(next, { replace: true })
    setTab("dm")
  }

  function closeThread() {
    const next = new URLSearchParams(params)
    next.delete("dm")
    setParams(next, { replace: true })
    setMessages([])
    setTarget(null)
  }

  function selectTab(next: Tab) {
    setTab(next)
    const nextParams = new URLSearchParams(params)
    let changed = false
    if (next !== "dm" && nextParams.has("dm")) {
      nextParams.delete("dm")
      changed = true
    }
    if (next !== "notice" && nextParams.has("tab")) {
      nextParams.delete("tab")
      changed = true
    }
    if (next === "notice" && nextParams.get("tab") !== "notice") {
      nextParams.set("tab", "notice")
      changed = true
    }
    if (changed) setParams(nextParams, { replace: true })
  }

  function insertEmoji(code: string) {
    const el = inputRef.current
    if (!el) {
      setInput((value) => value + code)
      return
    }
    const start = el.selectionStart ?? input.length
    const end = el.selectionEnd ?? input.length
    const next = input.slice(0, start) + code + input.slice(end)
    setInput(next)
    requestAnimationFrame(() => {
      el.focus()
      const pos = start + code.length
      el.setSelectionRange(pos, pos)
    })
  }

  async function send() {    const body = input.trim()
    if (!body || sending) return
    if (tab === "dm" && !selected) return
    setSending(true)
    try {
      if (tab === "hall") {
        const msg = await api<ChatMessage>("/chat/messages", { json: { body, replyToId: replyTo?.id ?? 0 } })
        hallLastId.current = Math.max(hallLastId.current, msg.id)
        setHall((prev) => [msg, ...prev])
        setReplyTo(null)
      } else {
        const msg = await api<DirectMessage>(`/messages/${selected}`, { json: { body } })
        dmLastId.current = Math.max(dmLastId.current, msg.id)
        setMessages((prev) => [...prev, msg])
        fetchThreads()
      }
      setInput("")
      requestAnimationFrame(() => bottomRef.current?.scrollIntoView({ block: "end" }))
    } catch (e: any) {
      toast.error(e?.message || "发送失败")
    } finally {
      setSending(false)
    }
  }

  if (!user) {
    return (
      <Empty
        title="登录后查看消息"
        description="通知、群聊与私信都集中在这里，登录后即可查看。"
        action={
          <Button asChild size="sm">
            <Link to={`/login?next=${encodeURIComponent("/chat")}`}>登录</Link>
          </Button>
        }
      />
    )
  }

  return (
    <div className="mx-auto w-full max-w-[980px]">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold tracking-tight">消息</h1>
          <p className="mt-1 text-xs text-muted-foreground">通知、群聊与私信集中在这里</p>
        </div>
        <Button variant="ghost" size="sm" asChild className="-mr-2">
          <Link to="/">
            <ArrowLeft className="size-4" /> 返回
          </Link>
        </Button>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-1 rounded-xl border border-border bg-card p-1.5">
        <button
          onClick={() => selectTab("notice")}
          className={cn(
            "inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-sm transition-colors",
            tab === "notice" ? "bg-secondary font-medium text-foreground" : "text-muted-foreground",
          )}
        >
          <Bell className="size-4" /> 通知
        </button>
        <button
          onClick={() => selectTab("hall")}
          className={cn(
            "inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-sm transition-colors",
            tab === "hall" ? "bg-secondary font-medium text-foreground" : "text-muted-foreground",
          )}
        >
          <Users className="size-4" /> 群聊
        </button>
        <button
          onClick={() => selectTab("dm")}
          className={cn(
            "inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-sm transition-colors",
            tab === "dm" ? "bg-secondary font-medium text-foreground" : "text-muted-foreground",
          )}
        >
          <MessageCircle className="size-4" /> 私信
        </button>
      </div>

      {tab === "notice" ? (
        <NotificationsPanel compact />
      ) : (
        <div className={cn("mt-4 grid overflow-hidden rounded-xl border border-border", tab === "dm" && "lg:grid-cols-[280px_minmax(0,1fr)]")}>
          <aside className={cn("border-border lg:border-r", tab === "dm" ? (selected ? "hidden lg:block" : "block") : "hidden")}>
            {tab === "dm" ? (
            <div className="max-h-[calc(100dvh-260px)] min-h-[260px] overflow-y-auto lg:max-h-[560px]">
              {threads.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-muted-foreground">还没有私信，去个人主页发起对话。</p>
              ) : (
                threads.map((t) => (
                  <button
                    key={t.user.id}
                    onClick={() => openThread(t.user.id)}
                    className={cn(
                      "flex w-full items-center gap-2.5 border-b border-border/60 px-3 py-3 text-left transition-colors last:border-b-0 hover:bg-secondary/60",
                      selected === t.user.id && "bg-secondary",
                    )}
                  >
                    <UserAvatar user={t.user} className="size-9 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">{displayName(t.user)}</span>
                        <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">{timeAgo(t.lastMessage.createdAt)}</span>
                      </span>
                      <span className="mt-0.5 flex items-center gap-2">
                        <span className="truncate text-xs text-muted-foreground">{t.lastMessage.body}</span>
                        {t.unread > 0 && (
                          <span className="ml-auto shrink-0 rounded-full bg-coral px-1.5 font-mono text-[10px] leading-4 text-white">
                            {t.unread}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                ))
              )}
            </div>
          ) : (
            <div className="px-4 py-8 text-center text-xs text-muted-foreground">
              群聊大厅所有登录成员可见，请友善交流。
            </div>
          )}
        </aside>

        <section className={cn("flex min-h-[420px] flex-col", !selected && tab === "dm" ? "hidden lg:flex" : "flex")}>
          <div className="flex h-12 items-center gap-2 border-b border-border px-4">
            {selected ? (
              <>
                <button onClick={closeThread} className="rounded-lg p-1 text-muted-foreground hover:bg-secondary hover:text-foreground lg:hidden" aria-label="返回私信列表">
                  <ArrowLeft className="size-4" />
                </button>
                <UserAvatar user={activeUser} className="size-6" />
                <span className="truncate text-sm font-medium">{displayName(activeUser)}</span>
              </>
            ) : (
              <span className="inline-flex items-center gap-2 text-sm font-medium">
                <Users className="size-4" /> 群聊大厅
              </span>
            )}
          </div>

          <div ref={scrollerRef} className="flex-1 space-y-3 overflow-y-auto p-4 lg:max-h-[510px]">
            {loading ? (
              <Spinner />
            ) : activeMessages.length === 0 ? (
              <p className="py-16 text-center text-xs text-muted-foreground">
                {tab === "hall" ? "还没有人发言，来打个招呼。" : "还没有消息，发送第一条私信。"}
              </p>
            ) : (
              activeMessages.map((m, i) => {
                const mine = m.userId === user.id || m.fromId === user.id
                const author = tab === "hall" ? (m as ChatMessage).user : (m as DirectMessage).from
                const stamp = m.createdAt
                const prev = activeMessages[i - 1]
                const sameAuthor = prev && (tab === "hall" ? (prev as ChatMessage).userId === m.userId : (prev as DirectMessage).fromId === m.fromId)
                return (
                  <div key={m.id} id={`chat-msg-${m.id}`} className={cn("group flex items-start gap-2.5", mine && "flex-row-reverse")}>
                    {!sameAuthor ? (
                      <Link to={`/u/${author?.id || ""}`} className="shrink-0">
                        <UserAvatar user={author} className="size-7" />
                      </Link>
                    ) : (
                      <span className="size-7 shrink-0" />
                    )}
                    <div className={cn("max-w-[78%]", mine && "items-end text-right")}>
                      {!sameAuthor && (
                        <div className={cn("mb-0.5 flex items-center gap-2 text-[11px] text-muted-foreground", mine && "justify-end")}>
                          <span className="font-medium text-foreground/80">{displayName(author)}</span>
                          <span>{timeAgo(stamp)}</span>
                        </div>
                      )}
                      <div
                        className={cn(
                          "inline-block whitespace-pre-wrap break-words rounded-xl px-3 py-2 text-left text-sm leading-relaxed",
                          mine ? "bg-primary text-primary-foreground" : "bg-secondary text-foreground",
                        )}
                      >
                        {tab === "hall" && (m as ChatMessage).replyTo && (
                          <span
                            className={cn(
                              "mb-1 block rounded-md border-l-2 px-2 py-1 text-xs",
                              mine ? "border-primary-foreground/50 bg-black/10" : "border-muted-foreground/40 bg-black/5",
                            )}
                          >
                            {displayName((m as ChatMessage).replyTo?.user)}：{(m as ChatMessage).replyTo?.body}
                          </span>
                        )}
                        <EmojiText
                          text={tab === "hall" ? (m as ChatMessage).body : (m as DirectMessage).body}
                          map={emojiMap}
                        />
                      </div>
                      {tab === "hall" && (
                        <div className={cn("mt-1", mine && "text-right")}>
                          <button
                            onClick={() => setReplyTo(m as ChatMessage)}
                            className="text-[11px] text-muted-foreground opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100"
                          >
                            回复
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })
            )}
            <div ref={bottomRef} />
          </div>

          <div className="border-t border-border p-3">
            {tab === "hall" && replyTo && (
              <div className="mb-2 flex items-center gap-2 rounded-lg bg-secondary/60 px-3 py-1.5 text-xs text-muted-foreground">
                <span className="truncate">
                  回复 {displayName(replyTo.user)}：{replyTo.body}
                </span>
                <button
                  onClick={() => setReplyTo(null)}
                  className="ml-auto shrink-0 text-sm hover:text-foreground"
                  aria-label="取消回复"
                >
                  ×
                </button>
              </div>
            )}
            <div className="flex items-end gap-2">
              <EmojiPicker onPick={insertEmoji} align="left" className="mb-0.5 shrink-0" />
              <Textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault()
                    void send()
                  }
                }}
                placeholder={tab === "hall" ? "说点什么，Enter 发送" : "发送私信，Enter 发送"}
                rows={3}
                maxLength={tab === "hall" ? 500 : 2000}
                className="min-h-[44px] resize-none"
              />
              <Button onClick={send} disabled={sending || !input.trim()} size="icon" className="size-11 shrink-0 rounded-xl" aria-label="发送">
                <Send className="size-4" />
              </Button>
            </div>
            <p className="mt-1 text-right text-[10px] text-muted-foreground">Shift + Enter 换行</p>
          </div>
        </section>
        </div>
      )}
    </div>
  )
}
