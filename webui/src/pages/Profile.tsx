import { useEffect, useMemo, useState } from "react"
import { Link, useLocation, useNavigate, useParams } from "react-router-dom"
import { ArrowLeft, CalendarDays, MessageCircle, Settings, Shield, Wallet } from "lucide-react"
import { api } from "@/lib/api"
import type { PluginPageBlock, Post, Topic, User } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { usePageSEO, siteURL } from "@/components/RouteMetadata"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { UserAvatar } from "@/components/UserAvatar"
import { CheckinCard } from "@/components/CheckinCard"
import { PluginBlocks } from "@/components/PluginBlocks"
import { TopicCard } from "@/components/TopicCard"
import { Spinner } from "@/components/Spinner"
import { Empty } from "@/components/Empty"
import { displayName, numberShort, timeAgo } from "@/lib/format"
import { topicHashPath } from "@/lib/topic-link"

export function ProfilePage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { user: me, site, coinName } = useApp()
  const [user, setUser] = useState<User | null>(null)
  const [topics, setTopics] = useState<Topic[]>([])
  const [replies, setReplies] = useState<Post[]>([])
  const [repliesLocked, setRepliesLocked] = useState(false)
  const [tab, setTab] = useState<"topics" | "replies">("topics")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [panels, setPanels] = useState<{ pluginId: string; blocks: PluginPageBlock[] }[]>([])
  const isMe = !!me && String(me.id) === id
  const showCheckin = isMe && location.hash === "#checkin"

  useEffect(() => {
    const list = site?.profilePanels || []
    if (!isMe || list.length === 0) {
      setPanels([])
      return
    }
    let alive = true
    Promise.all(
      list.map((panel) =>
        api<{ blocks: PluginPageBlock[] }>(`/plugins/${encodeURIComponent(panel.pluginId)}/profile`)
          .then((data) => ({ pluginId: panel.pluginId, blocks: data.blocks || [] }))
          .catch(() => null),
      ),
    ).then((items) => {
      if (alive) setPanels(items.filter((item): item is { pluginId: string; blocks: PluginPageBlock[] } => !!item))
    })
    return () => {
      alive = false
    }
  }, [isMe, site])

  useEffect(() => {
    let alive = true
    setLoading(true)
    api<{ user: User; topics: Topic[]; replies: Post[]; repliesLocked?: boolean }>(`/users/${encodeURIComponent(id)}`)
      .then((d) => {
        if (!alive) return
        setUser(d.user)
        setTopics(d.topics || [])
        setReplies(d.replies || [])
        setRepliesLocked(!!d.repliesLocked)
      })
      .catch((e) => alive && setError(e.message || "加载失败"))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [id])

  const pageSEO = useMemo(() => {
    if (!user) return null
    const name = site?.name || "潮汐 Tide"
    const display = displayName(user)
    const description = user.bio || `${display}在${name}的主页与讨论。`
    const canonicalPath = `/u/${user.id}`
    return {
      title: `${display} · ${name}`,
      description,
      canonicalPath,
      type: "profile",
      jsonLd: {
        "@type": "ProfilePage",
        name: `${display} · ${name}`,
        description,
        url: siteURL(site) + canonicalPath,
        mainEntity: { "@type": "Person", name: display, url: siteURL(site) + canonicalPath },
      },
    }
  }, [user, site])
  usePageSEO(pageSEO)

  if (loading) return <Spinner />
  if (error || !user)
    return (
      <Empty
        title="用户不存在"
        description={error}
        action={
          <Button asChild size="sm">
            <Link to="/">返回首页</Link>
          </Button>
        }
      />
    )

  const joined = new Date(user.createdAt)

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <button
        onClick={() => navigate(-1)}
        className="mb-4 inline-flex items-center gap-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" /> 返回
      </button>

      <div className="flex flex-wrap items-start gap-4">
        <UserAvatar user={user} className="size-16 text-xl" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[24px] font-semibold leading-tight tracking-tight">{displayName(user)}</h1>
            {user.role === "admin" && (
              <Badge variant="secondary" className="gap-1 rounded-md px-1.5 py-0 text-[11px] font-normal">
                <Shield className="size-3" /> 管理员
              </Badge>
            )}
          </div>
          <p className="mt-0.5 text-[13px] text-muted-foreground">UID {user.id}</p>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
            {user.bio || "这个人很神秘，还没有留下签名。"}
          </p>
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <CalendarDays className="size-3.5" /> 加入于 {joined.getFullYear()}-{String(joined.getMonth() + 1).padStart(2, "0")}
          </p>
        </div>
        {isMe ? (
          <Button asChild variant="outline" size="sm" className="hidden h-8 rounded-lg px-3 text-[13px] sm:inline-flex">
            <Link to="/settings">
              <Settings className="size-3.5" /> 编辑资料
            </Link>
          </Button>
        ) : (
          <Button asChild size="sm" className="hidden h-8 rounded-lg px-3 text-[13px] sm:inline-flex">
            <Link to={`/chat?dm=${user.id}`}>
              <MessageCircle className="size-3.5" /> 私信
            </Link>
          </Button>
        )}
      </div>

      {isMe ? (
        <Button asChild variant="outline" size="sm" className="mt-4 w-full rounded-lg text-[13px] sm:hidden">
          <Link to="/settings">
            <Settings className="size-3.5" /> 编辑资料
          </Link>
        </Button>
      ) : (
        <Button asChild size="sm" className="mt-4 w-full rounded-lg text-[13px] sm:hidden">
          <Link to={`/chat?dm=${user.id}`}>
            <MessageCircle className="size-3.5" /> 私信
          </Link>
        </Button>
      )}

      {showCheckin && (
        <div id="checkin" className="scroll-mt-20">
          <CheckinCard />
        </div>
      )}

      {isMe && (
        <Link
          to="/wallet"
          className="mt-4 flex items-center justify-between rounded-xl border border-border px-4 py-3.5 transition-colors hover:bg-secondary/40"
        >
          <span className="flex items-center gap-2.5 text-sm font-medium">
            <Wallet className="size-4 text-muted-foreground" /> 积分钱包
          </span>
          <span className="flex items-center gap-3 text-[13px] text-muted-foreground">
            <span>
              <span className="font-mono text-foreground">{user.points ?? 0}</span> 积分
            </span>
            <span>
              <span className="font-mono text-foreground">{user.coins ?? 0}</span> {coinName}
            </span>
          </span>
        </Link>
      )}

      {isMe && panels.length > 0 && (
        <section className="mt-4 rounded-xl border border-border px-4 pb-4">
          {panels.map((panel) => (
            <PluginBlocks key={panel.pluginId} blocks={panel.blocks} />
          ))}
        </section>
      )}

      <div className="mt-6 flex divide-x divide-border border-y border-border py-4 text-center">
        <div className="flex-1">
          <p className="text-[17px] font-semibold leading-tight">{numberShort(user.topicCount)}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">主题</p>
        </div>
        <div className="flex-1">
          <p className="text-[17px] font-semibold leading-tight">{numberShort(user.postCount)}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">回复</p>
        </div>
        <div className="flex-1">
          <p className="text-[17px] font-semibold leading-tight">{numberShort(user.topicCount + user.postCount)}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">活跃度</p>
        </div>
      </div>

      <div className="mt-8 flex items-center gap-1 border-b border-border">
        {[
          { key: "topics" as const, label: "发帖", count: user.topicCount },
          { key: "replies" as const, label: "回复", count: user.postCount },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            aria-pressed={tab === item.key}
            className={
              tab === item.key
                ? "-mb-px border-b-2 border-foreground px-3 py-2.5 text-[14px] font-medium text-foreground"
                : "-mb-px border-b-2 border-transparent px-3 py-2.5 text-[14px] text-muted-foreground transition-colors hover:text-foreground"
            }
          >
            {item.label}
            <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">{numberShort(item.count)}</span>
          </button>
        ))}
      </div>

      {tab === "topics" ? (
        topics.length === 0 ? (
          <Empty title="还没有发布主题" description={`${displayName(user)} 还没有发布过主题。`} />
        ) : (
          <div className="mt-2 divide-y divide-border border-t border-border">
            {topics.map((t, i) => (
              <TopicCard key={t.id} topic={t} index={i + 1} />
            ))}
          </div>
        )
      ) : repliesLocked ? (
        <Empty
          title="登录后查看回复"
          description={`登录后即可查看${displayName(user)}的回复。`}
          action={
            <Button asChild size="sm">
              <Link to={`/login?next=${encodeURIComponent(`/u/${user.id}`)}`}>登录</Link>
            </Button>
          }
        />
      ) : replies.length === 0 ? (
        <Empty title="还没有回复" description={`${displayName(user)} 还没有参与过讨论。`} />
      ) : (
        <div className="mt-2 divide-y divide-border border-t border-border">
          {replies.map((p) => (
            <Link key={p.id} to={topicHashPath(p.topicId, p.id)} className="block py-4 transition-colors hover:bg-secondary/30">
              <p className="line-clamp-2 text-[14px] leading-relaxed text-foreground">{p.rawBody}</p>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <span className="line-clamp-1 font-medium">回复于「{p.topic?.title || `主题 #${p.topicId}`}」</span>
                <span>·</span>
                <span>{timeAgo(p.createdAt)}</span>
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
