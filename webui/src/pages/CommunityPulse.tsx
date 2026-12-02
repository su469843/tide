import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { Activity, ArrowRight, FolderTree, MessageSquare, MessagesSquare, Users } from "lucide-react"
import { api } from "@/lib/api"
import { Empty } from "@/components/Empty"
import { Spinner } from "@/components/Spinner"
import { numberShort, timeAgo } from "@/lib/format"
import { topicHashPath } from "@/lib/topic-link"

interface PulseSummary {
  users: number
  topics: number
  posts: number
  categories: number
  activeUsers7d: number
  recentTopics: { id: number; title: string; categoryId: number; createdAt: string }[]
  observedTopics: number
  lastCreatedAt?: string
}

export function CommunityPulsePage() {
  const [data, setData] = useState<PulseSummary | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    api<PulseSummary>("/plugins/community-pulse/summary")
      .then(setData)
      .catch((reason) => setError(reason.message || "社区脉搏暂不可用"))
  }, [])

  if (error) {
    return <Empty title="社区脉搏未开启" description="管理员可在官方应用中心启用此扩展。" />
  }
  if (!data) return <Spinner />

  const stats = [
    { label: "社区成员", value: data.users, icon: Users },
    { label: "近 7 日活跃", value: data.activeUsers7d, icon: Activity },
    { label: "公开主题", value: data.topics, icon: MessageSquare },
    { label: "社区回复", value: data.posts, icon: MessagesSquare },
    { label: "讨论版块", value: data.categories, icon: FolderTree },
  ]

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <header className="border-b border-border pb-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-[11px] text-muted-foreground">
          <Activity className="size-3.5" /> 官方应用
        </span>
        <h1 className="mt-4 text-[28px] font-semibold tracking-tight">社区脉搏</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">查看社区公开讨论规模、近期活跃与最新主题。</p>
      </header>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map((item) => (
          <div key={item.label} className="rounded-xl border border-border p-3.5">
            <item.icon className="size-4 text-muted-foreground" />
            <p className="mt-3 text-xl font-semibold tabular-nums">{numberShort(item.value)}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{item.label}</p>
          </div>
        ))}
      </div>

      <section className="mt-8">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-medium">最新公开主题</h2>
          <span className="text-[11px] text-muted-foreground">实时数据</span>
        </div>
        {data.recentTopics.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border py-8 text-center text-sm text-muted-foreground">还没有公开主题。</p>
        ) : (
          <div className="divide-y divide-border border-y border-border">
            {data.recentTopics.map((topic) => (
              <Link key={topic.id} to={topicHashPath(topic.id)} className="group flex items-center gap-3 py-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium group-hover:underline">{topic.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{timeAgo(topic.createdAt)}</p>
                </div>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
