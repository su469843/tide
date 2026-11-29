import { useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { ArrowLeft, CalendarDays, Settings, Shield } from "lucide-react"
import { api } from "@/lib/api"
import type { Topic, User } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { UserAvatar } from "@/components/UserAvatar"
import { TopicCard } from "@/components/TopicCard"
import { Spinner } from "@/components/Spinner"
import { Empty } from "@/components/Empty"
import { displayName, numberShort } from "@/lib/format"

export function ProfilePage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const { user: me } = useApp()
  const [user, setUser] = useState<User | null>(null)
  const [topics, setTopics] = useState<Topic[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    let alive = true
    setLoading(true)
    api<{ user: User; topics: Topic[] }>(`/users/${encodeURIComponent(id)}`)
      .then((d) => {
        if (!alive) return
        setUser(d.user)
        setTopics(d.topics || [])
      })
      .catch((e) => alive && setError(e.message || "加载失败"))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [id])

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
  const isMe = me?.id === user.id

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
        {isMe && (
          <Button asChild variant="outline" size="sm" className="hidden h-8 rounded-lg px-3 text-[13px] sm:inline-flex">
            <Link to="/settings">
              <Settings className="size-3.5" /> 编辑资料
            </Link>
          </Button>
        )}
      </div>

      {isMe && (
        <Button asChild variant="outline" size="sm" className="mt-4 w-full rounded-lg text-[13px] sm:hidden">
          <Link to="/settings">
            <Settings className="size-3.5" /> 编辑资料
          </Link>
        </Button>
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

      <h2 className="mt-8 text-[13px] font-medium uppercase tracking-[0.08em] text-muted-foreground">最近主题</h2>
      {topics.length === 0 ? (
        <Empty title="还没有发布主题" description={`${displayName(user)} 还没有发布过主题。`} />
      ) : (
        <div className="mt-2 divide-y divide-border border-t border-border">
          {topics.map((t, i) => (
            <TopicCard key={t.id} topic={t} index={i + 1} />
          ))}
        </div>
      )}
    </div>
  )
}
