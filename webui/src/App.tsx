import { lazy, Suspense, useEffect, useRef } from "react"
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigationType, useParams } from "react-router-dom"
import { AppProvider, useApp } from "@/context/AppContext"
import { ToastProvider } from "@/components/Toast"
import { RouteMetadataProvider } from "@/components/RouteMetadata"
import { Layout } from "@/components/Layout"
import { ThemeCaptchaBridge } from "@/components/ThemeCaptchaBridge"
import { HomePage } from "@/pages/Home"
import { CategoryPage } from "@/pages/Category"
import { TopicPage } from "@/pages/Topic"
import { LoginPage } from "@/pages/Login"
import { TideMark } from "@/components/TideMark"

const ComposePage = lazy(() => import("@/pages/Compose").then((m) => ({ default: m.ComposePage })))
const RegisterPage = lazy(() => import("@/pages/Register").then((m) => ({ default: m.RegisterPage })))
const VerifyEmailPage = lazy(() => import("@/pages/AccountEmail").then((m) => ({ default: m.VerifyEmailPage })))
const ForgotPasswordPage = lazy(() => import("@/pages/AccountEmail").then((m) => ({ default: m.ForgotPasswordPage })))
const ResetPasswordPage = lazy(() => import("@/pages/AccountEmail").then((m) => ({ default: m.ResetPasswordPage })))
const ProfilePage = lazy(() => import("@/pages/Profile").then((m) => ({ default: m.ProfilePage })))
const SettingsPage = lazy(() => import("@/pages/Settings").then((m) => ({ default: m.SettingsPage })))
const AdminPage = lazy(() => import("@/pages/Admin").then((m) => ({ default: m.AdminPage })))
const BookmarksPage = lazy(() => import("@/pages/Bookmarks").then((m) => ({ default: m.BookmarksPage })))
const NotificationsPage = lazy(() => import("@/pages/Notifications").then((m) => ({ default: m.NotificationsPage })))
const TagsPage = lazy(() => import("@/pages/Tags").then((m) => ({ default: m.TagsPage })))
const AboutPage = lazy(() => import("@/pages/About").then((m) => ({ default: m.AboutPage })))
const GoPage = lazy(() => import("@/pages/Go").then((m) => ({ default: m.GoPage })))
const InstallPage = lazy(() => import("@/pages/Install").then((m) => ({ default: m.InstallPage })))
const NotFoundPage = lazy(() => import("@/pages/NotFound").then((m) => ({ default: m.NotFoundPage })))
const ChatPage = lazy(() => import("@/pages/Chat").then((m) => ({ default: m.ChatPage })))
const WalletPage = lazy(() => import("@/pages/Wallet").then((m) => ({ default: m.WalletPage })))
const RedPacketSquarePage = lazy(() => import("@/pages/RedPacketSquare").then((m) => ({ default: m.RedPacketSquarePage })))
const CommunityPulsePage = lazy(() => import("@/pages/CommunityPulse").then((m) => ({ default: m.CommunityPulsePage })))
const AppCenterPage = lazy(() => import("@/pages/AppCenter").then((m) => ({ default: m.AppCenterPage })))
const AppDetailPage = lazy(() => import("@/pages/AppCenter").then((m) => ({ default: m.AppDetailPage })))
const DeveloperCenterPage = lazy(() => import("@/pages/AppCenter").then((m) => ({ default: m.DeveloperCenterPage })))
const PluginPage = lazy(() => import("@/pages/PluginPage").then((m) => ({ default: m.PluginPage })))
const MorePage = lazy(() => import("@/pages/More").then((m) => ({ default: m.MorePage })))

function ThemePreviewRedirect() {
  const { themeId = "", "*": rest = "" } = useParams()
  const target = `/${rest}${rest ? "" : ""}`
  return <Navigate to={`${target}?theme=${encodeURIComponent(themeId)}`} replace />
}

function ThemePreviewBadge() {
  const location = useLocation()
  const id = new URLSearchParams(location.search).get("theme")
  if (!id || location.pathname.startsWith("/admin")) return null
  const params = new URLSearchParams(location.search)
  params.delete("theme")
  const exit = `${location.pathname}${params.toString() ? `?${params}` : ""}`
  return (
    <a
      href={exit}
      className="fixed right-3 bottom-20 z-50 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground shadow-lg md:bottom-4"
      title="退出主题预览，返回生产主题"
    >
      预览主题 {id} · 退出
    </a>
  )
}

// 前进到新页面回顶；浏览器后退/前进恢复离开时的位置，避免长列表丢失阅读点。
const SCROLL_STORE_KEY = "tide:feed-scroll"

function scrollKeyOf(location: { key: string; pathname: string; search: string }) {
  // BrowserRouter 的首条记录 key 是 "default"，不能直接当键用，会覆盖同一个位置。
  return `${location.pathname}${location.search}`
}

function readScrollStore(): Record<string, number> {
  try {
    return JSON.parse(sessionStorage.getItem(SCROLL_STORE_KEY) || "{}") || {}
  } catch {
    return {}
  }
}

function ScrollToTop() {
  const location = useLocation()
  const navigationType = useNavigationType()
  const lastKey = useRef("")
  const pending = useRef<number | null>(null)

  useEffect(() => {
    const key = scrollKeyOf(location)
    if (lastKey.current === key) return
    lastKey.current = key
    const store = readScrollStore()
    const saved = store[key]
    if (navigationType === "POP" && typeof saved === "number") {
      pending.current = saved
      window.requestAnimationFrame(() => {
        if (pending.current === null) return
        window.scrollTo({ top: saved, behavior: "instant" as ScrollBehavior })
        const timer = window.setTimeout(() => {
          if (pending.current !== null && Math.abs(window.scrollY - saved) > 2) {
            window.scrollTo({ top: saved, behavior: "instant" as ScrollBehavior })
          }
          pending.current = null
        }, 120)
        return () => window.clearTimeout(timer)
      })
      return
    }
    window.scrollTo(0, 0)
  }, [location, navigationType])

  // 记住上一页的位置：离开时 distance 不会再有 scroll 事件，必须在路由变化时落盘。
  useEffect(() => {
    const key = scrollKeyOf(location)
    return () => {
      const store = readScrollStore()
      const y = window.scrollY
      if (y > 0) store[key] = y
      try {
        sessionStorage.setItem(SCROLL_STORE_KEY, JSON.stringify(store))
      } catch {
        // 忽略写入失败
      }
    }
  }, [location])

  useEffect(() => {
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        const key = scrollKeyOf(location)
        if (pending.current !== null && Math.abs(window.scrollY - pending.current) <= 2) return
        pending.current = null
        const store = readScrollStore()
        store[key] = window.scrollY
        const keys = Object.keys(store)
        if (keys.length > 30) store[keys[0]] = undefined as unknown as number
        try {
          sessionStorage.setItem(SCROLL_STORE_KEY, JSON.stringify(store))
        } catch {
          // 隐私模式写入失败时忽略
        }
      })
    }
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      window.removeEventListener("scroll", onScroll)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [location])

  return null
}

function MyProfileRedirect() {
  const { user } = useApp()
  if (!user) return <Navigate to="/login?next=/settings" replace />
  return <Navigate to={`/u/${user.id}`} replace />
}

function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <div className="flex flex-col items-center gap-5 text-muted-foreground">
        <span className="grid size-12 place-items-center rounded-xl bg-primary text-primary-foreground">
          <TideMark className="size-6" />
        </span>
        <span className="size-5 animate-spin rounded-full border-2 border-border border-t-primary" />
      </div>
    </div>
  )
}

function RouteFallback() {
  return (
    <div className="grid min-h-[40vh] place-items-center">
      <span className="size-5 animate-spin rounded-full border-2 border-border border-t-primary" />
    </div>
  )
}

function Shell() {
  const { site, loading } = useApp()
  const location = useLocation()

  if (loading) return <Splash />
  if (site && !site.installed && location.pathname !== "/install") {
    return <Navigate to="/install" replace />
  }

  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/install" element={<InstallPage />} />
        <Route path="/theme-preview/:themeId/*" element={<ThemePreviewRedirect />} />
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="c/:slug" element={<CategoryPage />} />
          <Route path="t/:id" element={<TopicPage />} />
          <Route path="archives/:id" element={<TopicPage />} />
          <Route path="thread-:id" element={<TopicPage />} />
          <Route path="topic/:id" element={<TopicPage />} />
          <Route path="new" element={<ComposePage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="verify-email" element={<VerifyEmailPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="reset-password" element={<ResetPasswordPage />} />
          <Route path="u/:id" element={<ProfilePage />} />
          <Route path="me" element={<MyProfileRedirect />} />
          <Route path="bookmarks" element={<BookmarksPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="chat" element={<ChatPage />} />
          <Route path="wallet" element={<WalletPage />} />
          <Route path="redpackets" element={<RedPacketSquarePage />} />
          <Route path="tags" element={<TagsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="admin" element={<AdminPage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="apps/community-pulse" element={<CommunityPulsePage />} />
          <Route path="apps" element={<AppCenterPage />} />
          <Route path="apps/developer" element={<DeveloperCenterPage />} />
          <Route path="apps/:slug" element={<AppDetailPage />} />
          <Route path="p/:id" element={<PluginPage />} />
          <Route path="more" element={<MorePage />} />
          <Route path="go" element={<GoPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AppProvider>
          <RouteMetadataProvider>
            <ScrollToTop />
            <ThemePreviewBadge />
            <ThemeCaptchaBridge />
            <Shell />
          </RouteMetadataProvider>
        </AppProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
