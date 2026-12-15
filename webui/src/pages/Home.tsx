import { useEffect, useRef, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { Ellipsis, Hash, Sparkles } from "lucide-react"
import { useApp } from "@/context/AppContext"
import { api, isAbortError } from "@/lib/api"
import type { Category, Paged, Topic } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { TopicCard } from "@/components/TopicCard"
import { ImageFeed } from "@/components/ImageFeed"
import { Empty } from "@/components/Empty"
import { Pagination } from "@/components/Pagination"
import { cn } from "@/lib/utils"

const SIZE = 15

function FeedSkeleton() {
  return (
    <div className="feed-list divide-y divide-border" aria-hidden="true">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 py-5" style={{ contentVisibility: "auto", containIntrinsicSize: "auto 140px" }}>
          <div className="hidden h-3 w-4 shrink-0 rounded bg-muted animate-pulse sm:block" />
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="h-5 w-5 rounded-full bg-muted animate-pulse" />
              <div className="h-2.5 w-24 rounded-full bg-muted animate-pulse" />
              <div className="h-2.5 w-12 rounded-full bg-muted animate-pulse" />
            </div>
            <div className="h-4 w-3/4 rounded bg-muted animate-pulse" />
            <div className="h-3 w-full rounded bg-muted animate-pulse" />
            <div className="h-3 w-2/3 rounded bg-muted animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  )
}


function topicPath(q: string, tag: string, category: string, sort: string, page: number, categories = "") {
  const qs = new URLSearchParams({ sort, page: String(page), size: String(SIZE) })
  if (q) qs.set("q", q)
  if (tag) qs.set("tag", tag)
  if (category) qs.set("category", category)
  else if (categories) qs.set("categories", categories)
  return `/topics?${qs.toString()}`
}

const prefetch =
  typeof window !== "undefined" && window.location.pathname === "/"
    ? (() => {
        const p = new URLSearchParams(window.location.search)
        const path = topicPath(
          p.get("q") || "",
          p.get("tag") || "",
          p.get("category") || "",
          p.get("sort") || "latest",
          Math.max(1, Number(p.get("page") || 1)),
        )
        const topics = api<Paged<Topic>>(path)
        const categories = api<{ items: Category[] }>("/categories").then((d) => d.items || [])
        topics.catch(() => {})
        categories.catch(() => {})
        return { path, topics, categories, topicsUsed: false, categoriesUsed: false }
      })()
    : null

export function HomePage() {
  const { site, user } = useApp()
  const categoryMode = String(site?.activeTheme?.config?.["category-mode"] || "")
  const themeCategories = categoryMode === "single" ? String(site?.activeTheme?.config?.categories || "") : ""
  const showCategoryTabs = categoryMode === "" || categoryMode === "tabs"
  const [params, setParams] = useSearchParams()
  const q = params.get("q") || ""
  const tag = params.get("tag") || ""
  const category = params.get("category") || ""
  const sort = params.get("sort") || "latest"
  const page = Math.max(1, Number(params.get("page") || 1))
  const [data, setData] = useState<Paged<Topic>>({ items: [], total: 0 })
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [moreOpen, setMoreOpen] = useState(false)
  const moreRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let alive = true
    setLoading(true)
    const path = topicPath(q, tag, category, sort, page, themeCategories)
    const usePrefetch = !!prefetch && path === prefetch.path && !prefetch.topicsUsed
    const controller = new AbortController()
    const request = usePrefetch ? prefetch!.topics : api<Paged<Topic>>(path, { signal: controller.signal })
    request
      .then((d) => {
        if (!alive) return
        if (usePrefetch && prefetch) prefetch.topicsUsed = true
        setData(d)
      })
      .catch((error) => {
        if (!alive || isAbortError(error)) return
        setData({ items: [], total: 0 })
      })
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
      controller.abort()
    }
  }, [q, tag, category, sort, page, themeCategories])

  useEffect(() => {
    let alive = true
    const usePrefetch = !!prefetch && !prefetch.categoriesUsed
    const controller = new AbortController()
    const request = usePrefetch
      ? prefetch!.categories
      : api<{ items: Category[] }>("/categories", { signal: controller.signal }).then((d) => d.items || [])
    request
      .then((items) => {
        if (!alive) return
        if (usePrefetch && prefetch) prefetch.categoriesUsed = true
        setCategories(items)
      })
      .catch((error) => {
        if (alive && !isAbortError(error)) setCategories([])
      })
    return () => {
      alive = false
      controller.abort()
    }
  }, [])

  function setSort(next: string) {
    const p = new URLSearchParams(params)
    p.set("sort", next)
    p.delete("page")
    setParams(p)
  }

  function setCategory(next: string) {
    const p = new URLSearchParams(params)
    if (next) p.set("category", next)
    else p.delete("category")
    p.delete("page")
    setParams(p)
  }

  function setPage(next: number) {
    const p = new URLSearchParams(params)
    p.set("page", String(next))
    setParams(p)
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  useEffect(() => {
    if (!moreOpen) return
    const onDown = (event: MouseEvent | TouchEvent) => {
      if (moreRef.current && !moreRef.current.contains(event.target as Node)) setMoreOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMoreOpen(false)
    }
    document.addEventListener("mousedown", onDown)
    document.addEventListener("touchstart", onDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onDown)
      document.removeEventListener("touchstart", onDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [moreOpen])

  const activeCat = categories.find((c) => c.slug === category)
  // 首页入口卡：只做展示，最多 3 个，不写死任何插件 id。
  const homeEntries = (site?.pluginHome || []).slice(0, 3)

  const tabClass = (on: boolean) =>
    cn(
      "relative inline-flex h-9 shrink-0 items-center whitespace-nowrap text-[13px] transition-colors after:absolute after:inset-x-0 after:bottom-0 after:h-px",
      on
        ? "font-medium text-foreground after:bg-foreground"
        : "text-muted-foreground after:bg-transparent hover:text-foreground",
    )

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[21px] font-semibold leading-tight tracking-[-0.02em] sm:text-[25px]">
            {q ? `搜索 “${q}”` : tag ? `#${tag}` : "最新讨论"}
          </h1>
          <p
            className={cn(
              "mt-1 truncate text-[12.5px] leading-[1.4] text-muted-foreground",
              !q && !tag && "hidden sm:block",
            )}
          >
            {q || tag
              ? `找到 ${data.total} 个相关主题`
              : activeCat?.description || site?.tagline || "分享想法，参与讨论"}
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
        <div className="mt-3 flex items-center justify-between rounded-lg border border-border px-3 py-2 text-[13px]">
          <span className="text-muted-foreground">
            正在查看标签 <span className="font-mono text-foreground">#{tag}</span>
          </span>
          <Link to="/" className="text-muted-foreground transition-colors hover:text-foreground">
            清除
          </Link>
        </div>
      )}

      {showCategoryTabs && !q && !tag && categories.length > 0 && (
        <div className="relative mt-2.5 border-b border-border">
          <div className="flex items-center gap-1">
            <div className="-mx-4 flex min-w-0 flex-1 flex-nowrap items-center gap-x-5 overflow-x-auto overflow-y-hidden px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:px-0">
              <button onClick={() => setCategory("")} className={tabClass(!category)}>
                全部
              </button>
              {categories.map((c) => (
                <button key={c.id} onClick={() => setCategory(c.slug)} className={tabClass(category === c.slug)}>
                  {/^https?:\/\//.test(c.icon || "") ? (
                    <img src={c.icon} alt="" className="mr-1 size-3.5 object-contain" />
                  ) : c.icon ? (
                    <span className="mr-1">{c.icon}</span>
                  ) : null}
                  {c.name}
                </button>
              ))}
            </div>
            {homeEntries.length > 0 && (
              <div className="relative shrink-0" ref={moreRef}>
                <button
                  type="button"
                  onClick={() => setMoreOpen((v) => !v)}
                  aria-expanded={moreOpen}
                  aria-haspopup="menu"
                  aria-label="更多插件入口"
                  title="更多"
                  className={cn(
                    "grid h-8 w-8 place-items-center rounded-full transition-colors hover:bg-secondary hover:text-foreground",
                    moreOpen ? "bg-secondary text-foreground" : "text-muted-foreground",
                  )}
                >
                  <Ellipsis className="size-4" />
                </button>
                {moreOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full z-30 mt-1 min-w-[150px] overflow-hidden rounded-xl border border-border bg-card p-1 shadow-lg"
                  >
                    {homeEntries.map((item) => (
                      <Link
                        key={item.pluginId}
                        to={item.path}
                        role="menuitem"
                        onClick={() => setMoreOpen(false)}
                        className="flex items-center gap-2 whitespace-nowrap rounded-lg px-2.5 py-2 text-[13px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                      >
                        <Sparkles className="size-3.5 shrink-0" />
                        {item.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
            <Link
              to="/tags"
              className="ml-auto hidden h-9 items-center gap-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
            >
              <Hash className="size-3.5" /> 标签
            </Link>
          </div>
        </div>
      )}

      <div className={cn("border-t border-border", q || tag ? "mt-4" : "mt-0")}>
        {loading ? (
          <FeedSkeleton />
        ) : data.items.length === 0 ? (
          <Empty
            title={q || tag || category ? "没有找到相关主题" : "这里还很安静"}
            description={q || tag ? "换个关键词或标签试试，或者发布一个新的主题。" : "成为第一个在这里发声的人。"}
            action={
              <Button asChild size="sm" variant={user ? "default" : "outline"}>
                <Link to={user ? "/new" : "/login"}>{user ? "发布主题" : "登录后发帖"}</Link>
              </Button>
            }
          />
        ) : site?.activeTheme?.config?.["feed-layout"] === "image" ? (
          <ImageFeed topics={data.items} />
        ) : (
          <div className="feed-list divide-y divide-border">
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
