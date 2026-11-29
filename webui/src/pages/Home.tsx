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

const SIZE = 15

export function HomePage() {
  const { site, user } = useApp()
  const [params, setParams] = useSearchParams()
  const q = params.get("q") || ""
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
    api<Paged<Topic>>(`/topics?${qs.toString()}`)
      .then((d) => alive && setData(d))
      .catch(() => alive && setData({ items: [], total: 0 }))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [q, sort, page])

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

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[26px] font-semibold leading-[1.15] tracking-tight">{q ? `搜索 “${q}”` : "最新讨论"}</h1>
          <p className="mt-1 truncate text-[13px] leading-[1.4] text-muted-foreground">
            {q ? `找到 ${data.total} 个相关主题` : site?.tagline || "分享想法，参与讨论"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3 pb-0.5 text-[13px]">
          {[
            { key: "latest", label: "最新" },
            { key: "hot", label: "热门" },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setSort(t.key)}
              className={cn(
                "transition-colors",
                sort === t.key
                  ? "font-medium text-foreground underline decoration-1 underline-offset-4"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {!q && categories.length > 0 && (
        <div className="-mx-4 mt-5 flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-px-4 px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
          <Link
            to="/"
            className="shrink-0 snap-start rounded-full border border-foreground bg-foreground px-3 py-1 text-[13px] font-medium text-background"
          >
            全部
          </Link>
          {categories.map((c) => (
            <Link
              key={c.id}
              to={`/c/${c.slug}`}
              className="shrink-0 snap-start rounded-full border border-border px-3 py-1 text-[13px] text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
            >
              {c.name}
            </Link>
          ))}
        </div>
      )}

      {!q && (
        <div className="mt-6 flex items-center gap-3 rounded-xl border border-border p-3 transition-colors focus-within:border-foreground/25">
          {user ? (
            <UserAvatar user={user} className="size-8" />
          ) : (
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary text-muted-foreground">
              <PenLine className="size-3.5" />
            </span>
          )}
          <Link to={user ? "/new" : "/login"} className="flex-1 truncate text-sm text-muted-foreground transition-colors hover:text-foreground">
            {user ? "分享你的想法，发起一场讨论…" : "登录后即可发起讨论"}
          </Link>
          <Button asChild size="sm" variant="secondary" className="h-8 rounded-lg px-3 text-[13px]">
            <Link to={user ? "/new" : "/login"}>
              <PenLine className="size-3.5" /> 发帖
            </Link>
          </Button>
        </div>
      )}

      <div className="mt-6 border-t border-border">
        {loading ? (
          <Spinner />
        ) : data.items.length === 0 ? (
          <Empty
            title={q ? "没有找到相关主题" : "这里还很安静"}
            description={q ? "换个关键词试试，或者发布一个新的主题。" : "成为第一个在这里发声的人。"}
            action={
              <Button asChild size="sm" variant={user ? "default" : "outline"}>
                <Link to={user ? "/new" : "/login"}>{user ? "发布主题" : "登录后发帖"}</Link>
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-border">
            {data.items.map((t) => (
              <TopicCard key={t.id} topic={t} />
            ))}
          </div>
        )}
      </div>

      <Pagination page={page} total={data.total} size={SIZE} onChange={setPage} />
    </div>
  )
}
