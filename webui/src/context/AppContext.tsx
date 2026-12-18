import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { api } from "@/lib/api"
import type { AutoCheckinResult, SiteInfo, User } from "@/lib/types"
import { notifyAutoCheckin } from "@/components/AutoCheckinNotice"
import { setPermalinkMode } from "@/lib/topic-link"

interface AppState {
  site: SiteInfo | null
  user: User | null
  coinName: string
  loading: boolean
  dark: boolean
  toggleDark: (event?: { clientX: number; clientY: number }) => void
  refreshSite: () => Promise<void>
  refreshUser: () => Promise<void>
  setUser: (u: User | null) => void
}

const AppContext = createContext<AppState | null>(null)

type FeedImages = "none" | "right" | "aura"
type FeedDensity = "compact" | "standard" | "relaxed"

const FeedImagesContext = createContext<FeedImages>("none")
const FeedDensityContext = createContext<FeedDensity>("standard")

function applyDark(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark)
}

export function AppProvider({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const isAdmin = pathname.startsWith("/admin")
  const previewId = new URLSearchParams(search).get("theme") || ""
  const [site, setSite] = useState<SiteInfo | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const revealing = useRef(false)
  const appliedThemeTokens = useRef<string[]>([])
  const appliedThemeConfig = useRef<string[]>([])
  const [dark, setDark] = useState<boolean>(() => {
    const saved = localStorage.getItem("tide-theme")
    if (saved) return saved === "dark"
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false
  })

  useEffect(() => {
    applyDark(dark)
    localStorage.setItem("tide-theme", dark ? "dark" : "light")
  }, [dark])

  useEffect(() => {
    const root = document.documentElement
    const theme = isAdmin ? null : site?.activeTheme
    appliedThemeTokens.current.forEach((name) => root.style.removeProperty(`--${name}`))
    const tokens = dark ? theme?.dark : theme?.light
    const names = Object.keys(tokens || {})
    names.forEach((name) => root.style.setProperty(`--${name}`, tokens![name]))
    appliedThemeTokens.current = names
    root.dataset.theme = theme?.id || "tide"
    const radius = theme?.config?.radius
    if (radius) root.style.setProperty("--radius", String(radius))
    else root.style.removeProperty("--radius")
    appliedThemeConfig.current.forEach((name) => root.style.removeProperty(`--${name}`))
    const configVars: string[] = []
    Object.entries(theme?.config || {}).forEach(([key, value]) => {
      if (key === "radius" || value === undefined || value === null || value === "") return
      if (key.length > 32 || !/^[a-z][a-z0-9-]*$/.test(key)) return
      const name = `--theme-${key}`
      root.style.setProperty(name, String(value))
      configVars.push(name)
    })
    appliedThemeConfig.current = configVars
  }, [site?.activeTheme, dark, isAdmin])

  useEffect(() => {
    const id = "tide-theme-css"
    const css = (isAdmin ? "" : site?.activeTheme?.css) || ""
    let style = document.getElementById(id) as HTMLStyleElement | null
    if (!css) {
      style?.remove()
      return
    }
    if (!style) {
      style = document.createElement("style")
      style.id = id
      document.head.appendChild(style)
    }
    style.textContent = css
  }, [site?.activeTheme?.css, isAdmin])

  useEffect(() => {
    const url = isAdmin ? "" : site?.activeTheme?.clientUrl || ""
    const id = "tide-theme-client"
    const existing = document.getElementById(id) as HTMLScriptElement | null
    const themeApi = (window as any).TideTheme

    if (!url) {
      themeApi?.unmount?.()
      existing?.remove()
      return
    }

    const mount = () => {
      ;(window as any).TideTheme?.mount?.({
        themeId: site?.activeTheme?.id,
        config: site?.activeTheme?.config || {},
        pathname,
      })
    }

    if (existing && existing.dataset.url === url) {
      mount()
      return
    }
    themeApi?.unmount?.()
    existing?.remove()
    const script = document.createElement("script")
    script.id = id
    script.dataset.url = url
    script.src = url
    script.async = true
    script.onload = mount
    document.head.appendChild(script)
  }, [site?.activeTheme?.clientUrl, site?.activeTheme?.id, site?.activeTheme?.config, isAdmin, pathname, search])

  useEffect(() => {
    if (!previewId || isAdmin) return
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const anchor = (event.target as Element | null)?.closest("a[href]") as HTMLAnchorElement | null
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return
      const href = anchor.getAttribute("href") || ""
      if (!href.startsWith("/") || href.startsWith("/api") || href.startsWith("/uploads") || href.startsWith("/theme-preview")) return
      const url = new URL(href, window.location.origin)
      if (url.origin !== window.location.origin || url.searchParams.has("theme")) return
      event.preventDefault()
      url.searchParams.set("theme", previewId)
      navigate(`${url.pathname}${url.search}${url.hash}`)
    }
    document.addEventListener("click", onClick, true)
    return () => document.removeEventListener("click", onClick, true)
  }, [previewId, isAdmin, navigate])

  useEffect(() => {
    const href = site?.theme?.icon
    if (!href) return
    let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']")
    if (!link) {
      link = document.createElement("link")
      link.rel = "icon"
      document.head.appendChild(link)
    }
    link.href = href
  }, [site?.theme?.icon])

  const refreshSite = useCallback(async () => {
    try {
      const data = await api<SiteInfo>(previewId ? `/site?theme=${encodeURIComponent(previewId)}` : "/site")
      setPermalinkMode(data?.permalink)
      setSite(data)
    } catch {
      /* ignore */
    }
  }, [previewId])

  const refreshUser = useCallback(async () => {
    try {
      const data = await api<(User & { autoCheckin?: AutoCheckinResult }) | null>("/auth/me")
      if (data?.autoCheckin) notifyAutoCheckin(data.autoCheckin)
      setUser(data)
    } catch {
      setUser(null)
    }
  }, [])

  useEffect(() => {
    Promise.all([refreshSite(), refreshUser()]).finally(() => setLoading(false))
  }, [refreshSite, refreshUser])

  const toggleDark = useCallback(
    (event?: { clientX: number; clientY: number }) => {
      const next = !dark
      const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
      const transitionEnabled = site?.theme?.darkTransition !== false
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => { finished: Promise<void> }
      }

      const commit = () => {
        applyDark(next)
        setDark(next)
        localStorage.setItem("tide-theme", next ? "dark" : "light")
      }

      if (revealing.current) return
      if (reduceMotion || !transitionEnabled || typeof doc.startViewTransition !== "function") {
        commit()
        return
      }

      const x = event?.clientX ?? window.innerWidth - 34
      const y = event?.clientY ?? 36
      const radius = Math.ceil(Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)))
      const root = document.documentElement
      root.style.setProperty("--theme-x", `${x}px`)
      root.style.setProperty("--theme-y", `${y}px`)
      root.style.setProperty("--theme-radius", `${radius}px`)
      revealing.current = true

      try {
        const transition = doc.startViewTransition(() => {
          commit()
        })
        transition.finished.finally(() => {
          revealing.current = false
          root.style.removeProperty("--theme-x")
          root.style.removeProperty("--theme-y")
          root.style.removeProperty("--theme-radius")
        })
      } catch {
        revealing.current = false
        commit()
      }
    },
    [dark, site?.theme?.darkTransition],
  )

  const value = useMemo<AppState>(
    () => ({
      site,
      user,
      coinName: site?.coinName || "金币",
      loading,
      dark,
      toggleDark,
      refreshSite,
      refreshUser,
      setUser,
    }),
    [site, user, loading, dark, toggleDark, refreshSite, refreshUser, setUser],
  )

  const feedImages = site?.theme?.feedImages ?? "none"
  const feedDensity: FeedDensity = (site?.theme?.feedDensity as FeedDensity) ?? "standard"

  return (
    <AppContext.Provider value={value}>
      <FeedImagesContext.Provider value={feedImages}>
        <FeedDensityContext.Provider value={feedDensity}>{children}</FeedDensityContext.Provider>
      </FeedImagesContext.Provider>
    </AppContext.Provider>
  )
}

export function AppContextBridge({ site, user = null, children }: { site: SiteInfo | null; user?: User | null; children: ReactNode }) {
  const value = useMemo<AppState>(
    () => ({
      site,
      user,
      coinName: site?.coinName || "金币",
      loading: false,
      dark: document.documentElement.classList.contains("dark"),
      toggleDark: () => {},
      refreshSite: async () => {},
      refreshUser: async () => {},
      setUser: () => {},
    }),
    [site, user],
  )
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error("useApp must be used within AppProvider")
  return ctx
}

export function useFeedDensity() {
  return useContext(FeedDensityContext)
}

export function useFeedImages() {
  return useContext(FeedImagesContext)
}
