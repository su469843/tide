import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { ArrowLeft, Bell, MessageCircle, Send, Users } from "lucide-react"
import { api } from "@/lib/api"
import type { ChatMessage, DirectMessage, DirectThread, Notification } from "@/lib/types"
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

type Conv =
  | { kind: "notice"; id: number; at: number; unread: number }
  | { kind: "hall"; id: number; at: number; unread: number }
  | { kind: "dm"; id: number; at: number; unread: number; thread: DirectThread }

const NOTICE_ID = 0
const HALL_ID = -1

export function ChatPage() {
  const { user } = useApp()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const dmParam = Number(params.get("dm") || 0)
  const msgParam = Number(params.get("msg") || 0)
  const [selected, setSelected] = useState<string>(dmParam ? `dm:${dmParam}` : "")
  const [hall, setHall] = useState<ChatMessage[]>([])
  const [threads, setThreads] = useState<DirectThread[]>([])
  const [messages, setMessages] = useState<DirectMessage[]>([])
  const [target, setTarget] = useState<DirectThread["user"] | null>(null)
  const [noticeUnread, setNoticeUnread] = useState(0)
  const [noticeLatest, setNoticeLatest] = useState<Notification | null>(null)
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

  const selectedKind = selected.startsWith("dm:") ? "dm" : selected === "hall" ? "hall" : selected === "notice" ? "notice" : ""
  const selectedDM = selected.startsWith("dm:") ? Number(selected.slice(3)) : 0
  const activeUser = useMemo(
    () => threads.find((t) => t.user.id === selectedDM)?.user || target,
    [threads, selectedDM, target],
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

  const fetchNotices = useCallback(async () => {
    if (!user) return
    try {
      const d = await api<{ items: Notification[]; unread: number }>("/notifications?page=1&size=1")
      setNoticeUnread(d.unread || 0)
      setNoticeLatest(d.items && d.items.length > 0 ? d.items[0] : null)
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
    Promise.all([fetchHall(), user ? fetchThreads() : Promise.resolve(), user ? fetchNotices() : Promise.resolve()]).finally(() => {
      if (alive) setLoading(false)
    })
    return () => {
      alive = false
    }
  }, [fetchHall, fetchThreads, fetchNotices, user])

  useEffect(() => {
    if (selectedDM) fetchMessages(selectedDM)
  }, [fetchMessages, selectedDM])

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return
      fetchHall(true)
      if (user) fetchThreads()
      if (user) fetchNotices()
      if (user && selectedDM) fetchMessages(selectedDM, true)
    }, 6000)
    return () => window.clearInterval(timer)
  }, [fetchHall, fetchThreads, fetchNotices, fetchMessages, selectedDM, user])

  const isChat = selectedKind === "hall" || selectedKind === "dm"
  const activeMessages = selectedKind === "hall" ? hall : messages
  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160
    if (nearBottom) bottomRef.current?.scrollIntoView({ block: "end" })
  }, [activeMessages.length, selected])

  useEffect(() => {
    if (!isChat) return
    requestAnimationFrame(() => bottomRef.current?.scrollIntoView({ block: "end" }))
  }, [isChat, selected])

  useEffect(() => {
    if (!msgParam) return
    setSelected("hall")
  }, [msgParam])

  useEffect(() => {
    if (!msgParam || !hall.length) return
    const t = window.setTimeout(() => {
      document.getElementById(`chat-msg-${msgParam}`)?.scrollIntoView({ block: "center" })
    }, 80)
    return () => window.clearTimeout(t)
  }, [msgParam, hall.length])

  function pick(next: string) {
    setSelected(next)
    const p = new URLSearchParams(params)
    p.delete("dm")
    p.delete("tab")
    if (next.startsWith("dm:")) p.set("dm", next.slice(3))
    setParams(p, { replace: true })
  }

  function backToList() {
    setSelected("")
    setMessages([])
    setTarget(null)
    const p = new URLSearchParams(params)
    p.delete("dm")
    setParams(p, { replace: true })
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

  async function send() {
    const body = input.trim()
    if (!body || sending) return
    if (selectedKind === "dm" && !selectedDM) return
    setSending(true)
    try {
      if (selectedKind === "hall") {
        const msg = await api<ChatMessage>("/chat/messages", { json: { body, replyToId: replyTo?.id ?? 0 } })
        hallLastId.current = Math.max(hallLastId.current, msg.id)
        setHall((prev) => [msg, ...prev])
        setReplyTo(null)
      } else {
        const msg = await api<DirectMessage>(`/messages/${selectedDM}`, { json: { body } })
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

  const convs = useMemo<Conv[]>(() => {
    const list: Conv[] = []
    const noticeAt = noticeLatest ? new Date(noticeLatest.createdAt).getTime() : 0
    list.push({ kind: "notice", id: NOTICE_ID, at: noticeAt, unread: noticeUnread })
    const hallAt = hall.length > 0 ? new Date(hall[0].createdAt).getTime() : 0
    list.push({ kind: "hall", id: HALL_ID, at: hallAt, unread: 0 })
    for (const t of threads) {
      list.push({ kind: "dm", id: t.user.id, at: new Date(t.lastMessage.createdAt).getTime(), unread: t.unread, thread: t })
    }
    list.sort((a, b) => b.at - a.at)
    return list
  }, [hall, threads, noticeLatest, noticeUnread])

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

  const showList = !selected
  const showPanel = !!selected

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

      <div className="mt-5 grid overflow-hidden rounded-xl border border-border lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className={cn("border-border lg:border-r", showPanel ? "hidden lg:block" : "block")}>
          <div className="max-h-[calc(100dvh-260px)] min-h-[260px] overflow-y-auto lg:max-h-[600px]">
            {convs.map((c) => {
              const active = selected === convKey(c)
              return (
                <button
                  key={convKey(c)}
                  onClick={() => pick(convKey(c))}
                  className={cn(
                    "flex w-full items-center gap-2.5 border-b border-border/60 px-3 py-3 text-left transition-colors last:border-b-0 hover:bg-secondary/60",
                    active && "bg-secondary",
                  )}
                >
                  <ConvAvatar conv={c} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium">{convTitle(c)}</span>
                      <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">{c.at ? timeAgo(new Date(c.at).toISOString()) : ""}</span>
                    </span>
                    <span className="mt-0.5 flex items-center gap-2">
                      <span className="truncate text-xs text-muted-foreground">{convPreview(c)}</span>
                      {c.unread > 0 && (
                        <span className="ml-auto shrink-0 rounded-full bg-coral px-1.5 font-mono text-[10px] leading-4 text-white">
                          {c.unread}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </aside>

        <section className={cn("flex min-h-[420px] flex-col", showList ? "hidden lg:flex" : "flex")}>
          {selectedKind === "notice" ? (
            <div className="flex-1 overflow-y-auto p-4">
              <div className="mb-3 flex items-center gap-2 text-sm font-medium">
                <button onClick={backToList} className="rounded-lg p-1 text-muted-foreground hover:bg-secondary hover:text-foreground lg:hidden" aria-label="返回">
                  <ArrowLeft className="size-4" />
                </button>
                <Bell className="size-4" /> 通知
              </div>
              <NotificationsPanel compact />
            </div>
          ) : selectedKind === "" ? (
            <div className="flex flex-1 items-center justify-center p-8 text-center text-xs text-muted-foreground">
              选择一个会话查看消息
            </div>
          ) : (
            <>
              <div className="flex h-12 items-center gap-2 border-b border-border px-4">
                <button onClick={backToList} className="rounded-lg p-1 text-muted-foreground hover:bg-secondary hover:text-foreground lg:hidden" aria-label="返回列表">
                  <ArrowLeft className="size-4" />
                </button>
                {selectedKind === "dm" ? (
                  <>
                    <UserAvatar user={activeUser} className="size-6" />
                    <span className="truncate text-sm font-medium">{displayName(activeUser)}</span>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-2 text-sm font-medium">
                    <Users className="size-4" /> 群聊大厅
                  </span>
                )}
              </div>

              <div ref={scrollerRef} className="flex-1 space-y-3 overflow-y-auto p-4 lg:max-h-[540px]">
                {loading ? (
                  <Spinner />
                ) : activeMessages.length === 0 ? (
                  <p className="py-16 text-center text-xs text-muted-foreground">
                    {selectedKind === "hall" ? "还没有人发言，来打个招呼。" : "还没有消息，发送第一条私信。"}
                  </p>
                ) : (
                  activeMessages.map((m, i) => {
                    const mine = m.userId === user.id || m.fromId === user.id
                    const author = selectedKind === "hall" ? (m as ChatMessage).user : (m as DirectMessage).from
                    const stamp = m.createdAt
                    const prev = activeMessages[i - 1]
                    const sameAuthor = prev && (selectedKind === "hall" ? (prev as ChatMessage).userId === m.userId : (prev as DirectMessage).fromId === m.fromId)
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
                            {selectedKind === "hall" && (m as ChatMessage).replyTo && (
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
                              text={selectedKind === "hall" ? (m as ChatMessage).body : (m as DirectMessage).body}
                              map={emojiMap}
                            />
                          </div>
                          {selectedKind === "hall" && (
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
                {selectedKind === "hall" && replyTo && (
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
                    placeholder={selectedKind === "hall" ? "说点什么，Enter 发送" : "发送私信，Enter 发送"}
                    rows={3}
                    maxLength={selectedKind === "hall" ? 500 : 2000}
                    className="min-h-[44px] resize-none"
                  />
                  <Button onClick={send} disabled={sending || !input.trim()} size="icon" className="size-11 shrink-0 rounded-xl" aria-label="发送">
                    <Send className="size-4" />
                  </Button>
                </div>
                <p className="mt-1 text-right text-[10px] text-muted-foreground">Shift + Enter 换行</p>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  )
}

function convKey(c: Conv): string {
  if (c.kind === "notice") return "notice"
  if (c.kind === "hall") return "hall"
  return `dm:${c.id}`
}

function convTitle(c: Conv): string {
  if (c.kind === "notice") return "通知"
  if (c.kind === "hall") return "群聊大厅"
  return displayName(c.thread.user)
}

function convPreview(c: Conv): string {
  if (c.kind === "notice") return "回复、点赞、提及与私信提醒"
  if (c.kind === "hall") return "所有成员都能看到的公共聊天"
  return c.thread.lastMessage.body || "还没有消息"
}

function ConvAvatar({ conv }: { conv: Conv }) {
  if (conv.kind === "dm") return <UserAvatar user={conv.thread.user} className="size-9 shrink-0" />
  const Icon = conv.kind === "notice" ? Bell : Users
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-muted-foreground">
      <Icon className="size-4" />
    </span>
  )
}
