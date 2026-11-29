import { useEffect, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { PenLine } from "lucide-react"
import { useApp } from "@/context/AppContext"
import { api } from "@/lib/api"
import type { Category, Paged, Topic } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { UserAvatar } from "@/components/UserAvatar"
import { TopicCard } from "@/components/TopicCard"
import { Spinner } from "@/components/Spinner"
import { Empty } from "@/components/Empty"
import { Pagination } from "@/components/Pagination"
import { cn } from "@/lib/utils"
import { numberShort } from "@/lib/format"

const SIZE = 15

export function HomePage() {
  const { site, user } = useApp()
  const [params, setParams] = useSearchParams()
  const q = params.get("q") || ""
  const tag = params.get("tag") || ""
  const sort = params.get("sort") || "latest"
  const page = Math.max(1, Number(params.get("page") || 1))
  const [data, setData] = useState<Paged<Topic>>({ items: [], total: 0 })
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    setLoading(true)
    const qs = new URLSearchParams({ sort, page: String(page), size: String(SIZE) })
    if (q) qs.set("q", q)
    if (tag) qs.set("tag", tag)
    api<Paged<Topic>>(`/topics?${qs.toString()}`)
      .then((d) => alive && setData(d))
      .catch(() => alive && setData({ items: [], total: 0 }))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [q, tag, sort, page])

  useEffect(() => {
    api<{ items: Category[] }>("/categories")
      .then((d) => setCategories(d.items || []))
      .catch(() => setCategories([]))
  }, [])

  function setSort(next: string) {
    const p = new URLSearchParams(params)
    p.set("sort", next)
    p.delete("page")
    setParams(p)
  }
  function setPage(next: number) {
    const p = new URLSearchParams(params)
    p.set("page", String(next))
    setParams(p)
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  const totalTopics = categories.reduce((n, c) => n + (c.topicCount || 0), 0)

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Tide · Discussion</p>
          <h1 className="mt-2 text-[30px] font-semibold leading-[1.05] tracking-[-0.02em]">
            {q ? `搜索 “${q}”` : tag ? `#${tag}` : "最新讨论"}
          </h1>
          <p className="mt-2 truncate text-[13px] leading-[1.4] text-muted-foreground">
            {q || tag ? `找到 ${data.total} 个相关主题` : site?.tagline || "分享想法，参与讨论"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 pb-0.5 font-mono text-[11px] uppercase tracking-[0.12em]">
          {[
            { key: "latest", label: "最新" },
            { key: "hot", label: "热门" },
          ].map((t, i) => (
            <span key={t.key} className="inline-flex items-center gap-1.5">
              {i > 0 && <span className="text-border">/</span>}
              <button
                onClick={() => setSort(t.key)}
                className={cn(
                  "py-1 transition-colors",
                  sort === t.key ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            </span>
          ))}
        </div>
      </div>

      {tag && (
        <div className="mt-4 flex items-center justify-between rounded-lg border border-border px-3 py-2 text-[13px]">
          <span className="text-muted-foreground">
            正在查看标签 <span className="font-mono text-foreground">#{tag}</span>
          </span>
          <Link to="/" className="text-muted-foreground transition-colors hover:text-foreground">
            清除
          </Link>
        </div>
      )}

      {!q && !tag && categories.length > 0 && (
        <div className="-mx-4 mt-5 flex snap-x snap-mandatory items-center gap-5 overflow-x-auto border-b border-border px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
          <Link
            to="/"
            className="relative shrink-0 snap-start pb-2.5 pt-1 text-[13px] font-medium text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-foreground"
          >
            全部
            <span className="ml-1.5 font-mono text-[10px] text-muted-foreground/60">{numberShort(totalTopics)}</span>
          </Link>
          {categories.map((c) => (
            <Link
              key={c.id}
              to={`/c/${c.slug}`}
              className="group relative shrink-0 snap-start pb-2.5 pt-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
            >
              {c.name}
              <span className="ml-1.5 font-mono text-[10px] text-muted-foreground/60 group-hover:text-muted-foreground">{numberShort(c.topicCount || 0)}</span>
            </Link>
          ))}
        </div>
      )}

      {!q && !tag && (
        <div className="mt-5 flex items-center gap-3 border-b border-border pb-4">
          {user ? (
            <UserAvatar user={user} className="size-8" />
          ) : (
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary text-muted-foreground">
              <PenLine className="size-3.5" />
            </span>
          )}
          <Link to={user ? "/new" : "/login"} className="flex-1 truncate text-[15px] text-muted-foreground transition-colors hover:text-foreground">
            {user ? "写下你的想法…" : "登录后即可发起讨论"}
          </Link>
          <Link
            to={user ? "/new" : "/login"}
            aria-label="发帖"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-foreground text-background transition-transform hover:scale-105 active:scale-95"
          >
            <PenLine className="size-4" />
          </Link>
        </div>
      )}

      <div className={cn(q || tag ? "mt-6 border-t border-border" : "mt-2")}>
        {loading ? (
          <Spinner />
        ) : data.items.length === 0 ? (
          <Empty
            title={q || tag ? "没有找到相关主题" : "这里还很安静"}
            description={q || tag ? "换个关键词或标签试试，或者发布一个新的主题。" : "成为第一个在这里发声的人。"}
            action={
              <Button asChild size="sm" variant={user ? "default" : "outline"}>
                <Link to={user ? "/new" : "/login"}>{user ? "发布主题" : "登录后发帖"}</Link>
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-border">
            {data.items.map((t, i) => (
              <TopicCard key={t.id} topic={t} index={(page - 1) * SIZE + i + 1} />
            ))}
          </div>
        )}
      </div>

      <Pagination page={page} total={data.total} size={SIZE} onChange={setPage} />
    </div>
  )
}
