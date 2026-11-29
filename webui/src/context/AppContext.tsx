import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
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

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => {
    ready: Promise<void>
    finished: Promise<void>
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [site, setSite] = useState<SiteInfo | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [dark, setDark] = useState<boolean>(() => {
    const saved = localStorage.getItem("tide-theme")
    if (saved) return saved === "dark"
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false
  })

  useEffect(() => {
    applyDark(dark)
    localStorage.setItem("tide-theme", dark ? "dark" : "light")
  }, [dark])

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
      const root = document.documentElement
      const doc = document as ViewTransitionDocument
      const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
      const transitionEnabled = site?.theme?.darkTransition !== false

      if (!doc.startViewTransition || reduceMotion || !transitionEnabled) {
        applyDark(next)
        setDark(next)
        return
      }

      const x = event?.clientX ?? window.innerWidth - 34
      const y = event?.clientY ?? 36
      const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
      root.classList.add("theme-swap")
      let transition
      try {
        transition = doc.startViewTransition(() => {
          applyDark(next)
          setDark(next)
          localStorage.setItem("tide-theme", next ? "dark" : "light")
        })
      } catch {
        root.classList.remove("theme-swap")
        applyDark(next)
        setDark(next)
        return
      }
      transition.ready
        .then(() => {
          root.animate(
            {
              clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`],
            },
            {
              duration: 720,
              easing: "cubic-bezier(.4,0,.2,1)",
              pseudoElement: "::view-transition-new(root)",
              fill: "both",
            },
          )
        })
        .catch(() => {})
      transition.finished.finally(() => root.classList.remove("theme-swap"))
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
