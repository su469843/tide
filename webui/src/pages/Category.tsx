import { useEffect, useMemo, useState } from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"
import { ArrowLeft, PenLine } from "lucide-react"
import { api } from "@/lib/api"
import type { Category, Paged, Topic } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { usePageSEO, siteURL } from "@/components/RouteMetadata"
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
  const { user, site } = useApp()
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

  const pageSEO = useMemo(() => {
    if (!cat) return null
    const name = site?.name || "潮汐 Tide"
    const description = cat.description || `${cat.name}版块下的讨论与分享。`
    const url = siteURL(site) + `/c/${cat.slug}`
    return {
      title: `${cat.name} · ${name}`,
      description,
      canonicalPath: `/c/${cat.slug}`,
      type: "website",
      jsonLd: {
        "@type": "CollectionPage",
        name: `${cat.name} · ${name}`,
        description,
        url,
        isPartOf: { "@type": "WebSite", name, url: siteURL(site) + "/" },
      },
    }
  }, [cat, site])
  usePageSEO(pageSEO)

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
          <h1 className="truncate text-[30px] font-semibold leading-[1.05] tracking-[-0.02em]">{cat?.name || slug}</h1>
          <p className="mt-2 text-[13px] text-muted-foreground">
            {cat?.description || "该版块下的全部讨论"} · {data.total} 个主题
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
