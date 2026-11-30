import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { api } from "@/lib/api"
import type { SiteInfo, User } from "@/lib/types"

interface AppState {
  site: SiteInfo | null
  user: User | null
  loading: boolean
  dark: boolean
  toggleDark: (event?: { clientX: number; clientY: number }) => void
  refreshSite: () => Promise<void>
  refreshUser: () => Promise<void>
  setUser: (u: User | null) => void
}

const AppContext = createContext<AppState | null>(null)

function applyDark(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark)
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [site, setSite] = useState<SiteInfo | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const revealing = useRef(false)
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
      const data = await api<SiteInfo>("/site")
      setSite(data)
      if (data?.name) document.title = data.name
    } catch {
      /* ignore */
    }
  }, [])

  const refreshUser = useCallback(async () => {
    try {
      const data = await api<User | null>("/auth/me")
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
      const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
      const root = document.documentElement
      root.style.setProperty("--theme-x", `${x}px`)
      root.style.setProperty("--theme-y", `${y}px`)
      root.style.setProperty("--theme-radius", `${radius}px`)
      revealing.current = true

      try {
        const transition = doc.startViewTransition(() => {
          commit()
          void root.offsetHeight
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
      loading,
      dark,
      toggleDark,
      refreshSite,
      refreshUser,
      setUser,
    }),
    [site, user, loading, dark, toggleDark, refreshSite, refreshUser],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error("useApp must be used within AppProvider")
  return ctx
}
