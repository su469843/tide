import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { api } from "@/lib/api"
import type { SiteInfo, User } from "@/lib/types"

interface AppState {
  site: SiteInfo | null
  user: User | null
  loading: boolean
  dark: boolean
  toggleDark: () => void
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

  const value = useMemo<AppState>(
    () => ({
      site,
      user,
      loading,
      dark,
      toggleDark: () => setDark((d) => !d),
      refreshSite,
      refreshUser,
      setUser,
    }),
    [site, user, loading, dark, refreshSite, refreshUser],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error("useApp must be used within AppProvider")
  return ctx
}
