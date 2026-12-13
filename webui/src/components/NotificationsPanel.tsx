import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { ArrowLeft, AtSign, Bell, CheckCheck, Coins, Heart, MessageSquare, Package } from "lucide-react"
import { api } from "@/lib/api"
import type { Notification } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { UserAvatar } from "@/components/UserAvatar"
import { Spinner } from "@/components/Spinner"
import { Empty } from "@/components/Empty"
import { displayName, timeAgo } from "@/lib/format"
import { topicHashPath } from "@/lib/topic-link"
import { cn } from "@/lib/utils"
import { useToast } from "@/components/Toast"

const SIZE = 30

const LABEL: Record<string, string> = {
  reply: "回复了你的主题",
  post_reply: "回复了你的评论",
  topic_like: "赞了你的主题",
  post_like: "赞了你的回复",
  mention: "在内容中提到了你",
  message: "给你发来私信",
  chat_reply: "回复了你的群聊消息",
  tip: "打赏了你的主题",
  redpacket: "在你的主题赞助了红包",
  topic_unlock: "付费解锁了你的主题",
}

function notificationTarget(n: Notification) {
  if (n.target) return n.target
  if (n.type === "message") return `/chat?dm=${n.actorId}`
  if (n.type === "chat_reply") return `/chat?msg=${n.postId}`
  return topicHashPath(n.topicId ?? 0, n.postId)
}

function isSystemNotification(n: Notification) {
  return Boolean(n.title) || n.type.startsWith("appcenter")
}

function NotificationIcon({ type }: { type: string }) {
  if (type.startsWith("appcenter")) return <Package className="size-3.5" />
  if (type.includes("like")) return <Heart className="size-3.5" />
  if (type === "tip" || type === "redpacket") return <Coins className="size-3.5" />
  if (type === "mention") return <AtSign className="size-3.5" />
  if (type.includes("reply") || type === "message") return <MessageSquare className="size-3.5" />
  return <Bell className="size-3.5" />
}

export function NotificationsPanel({ compact = false }: { compact?: boolean }) {
  const { user } = useApp()
  const toast = useToast()
  const [items, setItems] = useState<Notification[]>([])
  const [unread, setUnread] = useState(0)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [clearing, setClearing] = useState(false)

  function load(p = page) {
    if (!user) {
      setLoading(false)
      return
    }
    setLoading(true)
    api<{ items: Notification[]; unread: number; total: number }>(`/notifications?page=${p}&size=${SIZE}`)
      .then((d) => {
        setItems(d.items || [])
        setUnread(d.unread || 0)
        setTotal(d.total || 0)
      })
      .catch(() => setItems([]))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load(page)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, page])

  async function clearAll() {
    if (!items.length || clearing) return
    if (!window.confirm("确定清空全部通知吗？此操作不可恢复。")) return
    setClearing(true)
    try {
      await api("/notifications", { method: "DELETE" })
      setItems([])
      setUnread(0)
      setTotal(0)
      setPage(1)
      toast.success("通知已清空")
    } catch (e: any) {
      toast.error(e.message || "清空失败")
    } finally {
      setClearing(false)
    }
  }

  async function markAll() {
    try {
      await api("/notifications/read", { json: { all: true } })
      setItems((prev) => prev.map((n) => ({ ...n, read: true })))
      setUnread(0)
      toast.success("所有通知已标记为已读")
    } catch (e: any) {
      toast.error(e.message || "操作失败")
    }
  }

  if (!user) {
    return (
      <Empty
        title="登录后查看通知"
        description="有人回复或点赞时，会在这里提醒你。"
        action={
          <Button asChild size="sm">
            <Link to={`/login?next=${encodeURIComponent("/chat?tab=notice")}`}>登录</Link>
          </Button>
        }
      />
    )
  }

  const list = loading ? (
    <Spinner />
  ) : items.length === 0 ? (
    <Empty title="暂无通知" description="新的互动会出现在这里。" />
  ) : (
    <div className="divide-y divide-border">
      {items.map((n) => {
        const system = isSystemNotification(n)
        return (
          <Link
            key={n.id}
            to={notificationTarget(n)}
            onClick={() => {
              if (n.read) return
              setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)))
              setUnread((v) => Math.max(0, v - 1))
              api("/notifications/read", { json: { ids: [n.id] } }).catch(() => {})
            }}
            className={cn("flex items-start gap-3 px-1 py-4 transition-colors hover:bg-secondary/40", !n.read && "bg-secondary/25")}
          >
            {system ? (
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <NotificationIcon type={n.type} />
              </span>
            ) : (
              <UserAvatar user={n.actor} className="mt-0.5 size-8" />
            )}
            <div className="min-w-0 flex-1">
              {system ? (
                <>
                  <p className="truncate text-[13px] font-medium leading-relaxed" title={n.title || "应用中心通知"}>
                    {n.title || "应用中心通知"}
                    {!n.read && <span className="ml-2 inline-block size-1.5 rounded-full bg-coral align-middle" />}
                  </p>
                  {n.body && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{n.body}</p>}
                </>
              ) : (
                <p className="text-[13px] leading-relaxed">
                  <span className="font-medium">{displayName(n.actor)}</span>{" "}
                  <span className="text-muted-foreground">{LABEL[n.type] || "与你互动"}</span>
                  {!n.read && <span className="ml-2 inline-block size-1.5 rounded-full bg-coral align-middle" />}
                </p>
              )}
              {n.topic && <p className="mt-1 truncate text-sm font-medium" title={n.topic.title}>{n.topic.title}</p>}
              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                <NotificationIcon type={n.type} /> {timeAgo(n.createdAt)}
              </p>
            </div>
          </Link>
        )
      })}
    </div>
  )

  const pagination =
    total > SIZE ? (
      <div className="mt-6 flex items-center justify-center gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
          上一页
        </Button>
        <span className="font-mono text-xs text-muted-foreground">
          {page} / {Math.ceil(total / SIZE)}
        </span>
        <Button variant="outline" size="sm" disabled={page * SIZE >= total} onClick={() => setPage((p) => p + 1)}>
          下一页
        </Button>
      </div>
    ) : null

  if (compact) {
    return (
      <div className="mt-4">
        {unread > 0 && (
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" className="rounded-lg" onClick={markAll}>
              <CheckCheck className="size-4" /> 全部已读
            </Button>
          </div>
        )}
        <div className="border-t border-border">{list}</div>
        {pagination}
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[26px] font-semibold tracking-tight">
            通知
            {unread > 0 && <span className="ml-2 font-mono text-[13px] font-normal text-coral">{unread} 未读</span>}
          </h1>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1">
          {items.length > 0 && (
            <Button variant="ghost" size="sm" className="rounded-lg whitespace-nowrap text-muted-foreground" disabled={clearing} onClick={clearAll}>
              清空通知
            </Button>
          )}
          {unread > 0 && (
            <Button variant="ghost" size="sm" className="rounded-lg" onClick={markAll}>
              <CheckCheck className="size-4" /> 全部已读
            </Button>
          )}
          <Button variant="ghost" size="sm" asChild className="-mr-2">
            <Link to="/">
              <ArrowLeft className="size-4" /> 返回
            </Link>
          </Button>
        </div>
      </div>
      <div className="mt-6 border-t border-border">{list}</div>
      {pagination}
    </div>
  )
}
