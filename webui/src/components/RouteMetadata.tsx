import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react"
import { useLocation } from "react-router-dom"
import { useApp } from "@/context/AppContext"
import type { SiteInfo } from "@/lib/types"

export interface PageSEO {
  title?: string
  description?: string
  canonicalPath?: string
  type?: string
  image?: string
  keywords?: string
  robots?: string
  jsonLd?: Record<string, unknown>
}

const MANAGED = "data-tide-seo"

export function siteURL(site: SiteInfo | null): string {
  const domain = site?.domain?.trim()
  if (domain) {
    if (domain.startsWith("http://") || domain.startsWith("https://")) return domain.replace(/\/+$/, "")
    return "https://" + domain.replace(/\/+$/, "")
  }
  return window.location.origin
}

function siteBase(site: SiteInfo | null): string {
  return siteURL(site)
}

function absoluteURL(site: SiteInfo | null, value?: string): string {
  const raw = value?.trim()
  if (!raw) return ""
  if (/^https?:\/\//i.test(raw)) return raw
  return siteBase(site) + (raw.startsWith("/") ? raw : "/" + raw)
}

function ensureMeta(attribute: "name" | "property", key: string, content?: string) {
  const selector = `meta[${attribute}="${key}"]`
  const nodes = Array.from(document.head.querySelectorAll<HTMLMetaElement>(selector))
  if (!content) {
    nodes.forEach((node) => node.remove())
    return
  }
  let node = nodes[0]
  if (!node) {
    node = document.createElement("meta")
    node.setAttribute(attribute, key)
    document.head.appendChild(node)
  }
  nodes.slice(1).forEach((extra) => extra.remove())
  node.setAttribute("content", content)
  node.setAttribute(MANAGED, "")
}

function ensureCanonical(href: string) {
  const nodes = Array.from(document.head.querySelectorAll<HTMLLinkElement>('link[rel="canonical"]'))
  let node = nodes[0]
  if (!node) {
    node = document.createElement("link")
    node.rel = "canonical"
    document.head.appendChild(node)
  }
  nodes.slice(1).forEach((extra) => extra.remove())
  node.href = href
  node.setAttribute(MANAGED, "")
}

function setJSONLD(value?: Record<string, unknown>) {
  document.head.querySelectorAll('script[type="application/ld+json"][data-tide-seo-server], script[type="application/ld+json"][data-tide-seo]').forEach((node) => node.remove())
  if (!value) return
  const script = document.createElement("script")
  script.type = "application/ld+json"
  script.setAttribute(MANAGED, "")
  script.textContent = JSON.stringify({ "@context": "https://schema.org", "@graph": [value] })
  document.head.appendChild(script)
}

function defaultSEO(site: SiteInfo | null, path: string): Required<Pick<PageSEO, "title" | "description" | "type" | "robots">> & PageSEO {
  const name = site?.name || "潮汐 Tide"
  const tagline = site?.tagline || "让每一次讨论都泛起涟漪"
  const configured = site?.seo
  const noindexPath = /^\/(admin|settings|login|register|new|notifications|bookmarks|install)(\/|$)/.test(path)
  const noindex = configured?.noindex || noindexPath
  const baseDescription = configured?.description || tagline
  let title = name
  let description = baseDescription
  let type = "website"
  let jsonLd: Record<string, unknown> | undefined

  if (noindexPath) {
    title = (path.startsWith("/admin") || path.startsWith("/settings") ? "管理" : path.startsWith("/login") ? "登录" : "页面") + " · " + name
    description = name + "的账户与站点管理页面。"
  } else {
    switch (true) {
      case path === "/" || path === "":
        title = configured?.title || `${name} · ${tagline}`
        description = configured?.description || `${tagline}。${name}是一个轻量、克制的社区，专注于高质量的讨论与阅读体验。`
        jsonLd = {
          "@type": "WebSite",
          name,
          url: siteBase(site) + "/",
          potentialAction: {
            "@type": "SearchAction",
            target: siteBase(site) + "/?q={search_term_string}",
            "query-input": "required name=search_term_string",
          },
        }
        break
      case path.startsWith("/c/"):
        title = "版块讨论 · " + name
        description = "浏览" + name + "中的版块讨论与分享。"
        break
      case /^\/(t\/|topic\/|archives\/|thread-)/.test(path):
        title = "主题讨论 · " + name
        description = "阅读" + name + "中的主题与回复。"
        type = "article"
        break
      case path.startsWith("/u/"):
        title = "用户主页 · " + name
        description = "查看" + name + "社区成员的主页与讨论。"
        type = "profile"
        break
      case path === "/about":
        title = "关于 · " + name
        description = "了解" + name + "的理念、技术栈、开源地址与联系方式。"
        break
      case path === "/tags":
        title = "标签 · " + name
        description = "按主题聚合的讨论索引。"
        break
      case path === "/apps":
        title = "应用中心 · " + name
        description = "发现并下载 Tide 社区主题与插件。"
        break
      case path === "/apps/developer":
        title = "开发者中心 · " + name
        description = "申请 Tide 开发者认证并发布主题或插件。"
        break
      case path.startsWith("/apps/"):
        title = "应用详情 · " + name
        description = "查看 Tide 扩展的版本、校验值与下载地址。"
        break
    }
  }

  return {
    title,
    description,
    type,
    robots: noindex ? "noindex,nofollow" : "index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1",
    keywords: configured?.keywords || "",
    image: configured?.image || "",
    jsonLd,
  }
}

function applySEO(site: SiteInfo | null, pathname: string, page: PageSEO | null) {
  const fallback = defaultSEO(site, pathname)
  const meta = { ...fallback, ...(page || {}) }
  const canonicalURL = siteBase(site) + (meta.canonicalPath || pathname || "/")
  const image = absoluteURL(site, meta.image)
  const title = (meta.title || fallback.title).slice(0, 70)
  const description = (meta.description || fallback.description).slice(0, 200)

  document.title = title
  ensureMeta("name", "description", description)
  ensureMeta("name", "keywords", meta.keywords)
  ensureMeta("name", "robots", meta.robots)
  ensureCanonical(canonicalURL)
  ensureMeta("property", "og:type", meta.type || "website")
  ensureMeta("property", "og:title", title)
  ensureMeta("property", "og:description", description)
  ensureMeta("property", "og:url", canonicalURL)
  ensureMeta("property", "og:image", image)
  ensureMeta("property", "og:site_name", site?.name)
  ensureMeta("property", "og:locale", "zh_CN")
  ensureMeta("name", "twitter:card", image ? "summary_large_image" : "summary")
  ensureMeta("name", "twitter:title", title)
  ensureMeta("name", "twitter:description", description)
  ensureMeta("name", "twitter:image", image)
  ensureMeta("name", "twitter:site", site?.seo?.twitter ? "@" + site.seo.twitter.replace(/^@/, "") : "")
  setJSONLD(meta.jsonLd)
}

const RouteSEOMetaContext = createContext<((meta: PageSEO) => void) | null>(null)

export function RouteMetadataProvider({ children }: { children: ReactNode }) {
  const { site } = useApp()
  const location = useLocation()
  const [registered, setRegistered] = useState<{ path: string; meta: PageSEO } | null>(null)
  const path = location.pathname

  const register = useCallback(
    (meta: PageSEO) => {
      setRegistered({ path, meta })
    },
    [path],
  )

  const page = registered?.path === path ? registered.meta : null

  useEffect(() => {
    applySEO(site, path, page)
  }, [site, path, page])

  return <RouteSEOMetaContext.Provider value={register}>{children}</RouteSEOMetaContext.Provider>
}

export function usePageSEO(meta: PageSEO | null) {
  const register = useContext(RouteSEOMetaContext)
  const location = useLocation()
  const key = meta ? JSON.stringify(meta) : ""

  useEffect(() => {
    if (!meta || !register) return
    register(meta)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, location.pathname, register])
}
