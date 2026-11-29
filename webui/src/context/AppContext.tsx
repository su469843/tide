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

      if (reduceMotion || !transitionEnabled || typeof document.body.animate !== "function" || revealing.current) {
        if (revealing.current) return
        applyDark(next)
        setDark(next)
        return
      }

      const x = event?.clientX ?? window.innerWidth - 34
      const y = event?.clientY ?? 36
      const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
      const overlay = document.createElement("div")
      overlay.className = "theme-reveal"
      overlay.style.left = `${x - radius}px`
      overlay.style.top = `${y - radius}px`
      overlay.style.width = `${radius * 2}px`
      overlay.style.height = `${radius * 2}px`
      overlay.style.background = next ? "#000000" : "#ffffff"
      document.body.appendChild(overlay)
      revealing.current = true

      const finish = () => {
        applyDark(next)
        setDark(next)
        localStorage.setItem("tide-theme", next ? "dark" : "light")
        overlay.remove()
        revealing.current = false
      }
      const animation = overlay.animate(
        [{ transform: "scale(0)" }, { transform: "scale(1)" }],
        { duration: 520, easing: "cubic-bezier(.22,.8,.22,1)", fill: "forwards" },
      )
      animation.onfinish = finish
      animation.oncancel = finish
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
