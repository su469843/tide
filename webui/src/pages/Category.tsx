import { useEffect, useState } from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"
import { ArrowLeft, PenLine } from "lucide-react"
import { api } from "@/lib/api"
import type { Category, Paged, Topic } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { TopicCard } from "@/components/TopicCard"
import { Spinner } from "@/components/Spinner"
import { Empty } from "@/components/Empty"
import { Pagination } from "@/components/Pagination"
import { cn } from "@/lib/utils"

const SIZE = 15

export function CategoryPage() {
  const { slug = "" } = useParams()
  const navigate = useNavigate()
  const { user } = useApp()
  const [params, setParams] = useSearchParams()
  const sort = params.get("sort") || "latest"
  const page = Math.max(1, Number(params.get("page") || 1))
  const [cat, setCat] = useState<Category | null>(null)
  const [data, setData] = useState<Paged<Topic>>({ items: [], total: 0 })
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    api<{ items: Category[] }>("/categories")
      .then((d) => {
        const found = (d.items || []).find((c) => c.slug === slug)
        if (!found) setNotFound(true)
        setCat(found || null)
      })
      .catch(() => setNotFound(true))
  }, [slug])

  useEffect(() => {
    let alive = true
    setLoading(true)
    api<Paged<Topic>>(`/topics?category=${encodeURIComponent(slug)}&sort=${sort}&page=${page}&size=${SIZE}`)
      .then((d) => alive && setData(d))
      .catch(() => alive && setData({ items: [], total: 0 }))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [slug, sort, page])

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

  if (notFound && !loading) {
    return (
      <Empty
        title="版块不存在"
        description="这个版块可能已经被移除，去首页看看其他讨论吧。"
        action={
          <Button asChild size="sm">
            <Link to="/">返回首页</Link>
          </Button>
        }
      />
    )
  }

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <button
        onClick={() => navigate(-1)}
        className="mb-4 inline-flex items-center gap-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" /> 返回
      </button>

      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-[26px] font-semibold leading-tight tracking-tight">{cat?.name || slug}</h1>
          <p className="mt-1.5 text-[13px] text-muted-foreground">
            {cat?.description || "该版块下的全部讨论"} · {data.total} 个主题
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

      {user && (
        <div className="mt-5 flex justify-end">
          <Button asChild size="sm" variant="secondary" className="h-8 rounded-lg px-3 text-[13px]">
            <Link to={`/new?category=${encodeURIComponent(slug)}`}>
              <PenLine className="size-3.5" /> 在此发帖
            </Link>
          </Button>
        </div>
      )}

      <div className={cn("border-t border-border", user ? "mt-4" : "mt-6")}>
        {loading ? (
          <Spinner />
        ) : data.items.length === 0 ? (
          <Empty
            title="这个版块还没有主题"
            description="来发布第一个主题，开启讨论。"
            action={
              <Button asChild size="sm" variant={user ? "default" : "outline"}>
                <Link to={user ? `/new?category=${encodeURIComponent(slug)}` : "/login"}>
                  {user ? "发布主题" : "登录后发帖"}
                </Link>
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
