import { useEffect, useRef, useState } from "react"
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom"
import {
  Search,
  Moon,
  Sun,
  PenLine,
  LogOut,
  Settings,
  User as UserIcon,
  Shield,
  Home,
  X,
  Bell,
  Bookmark,
  Hash,
  LayoutGrid,
  CalendarCheck,
  Activity,
} from "lucide-react"
import { useApp } from "@/context/AppContext"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { UserAvatar } from "@/components/UserAvatar"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { displayName } from "@/lib/format"
import { SearchPanel } from "@/components/SearchPanel"
import { SiteCode } from "@/components/SiteCode"
import { WhoisSupport } from "@/components/WhoisSupport"
import { TideMark } from "@/components/TideMark"
import { ImageLightbox } from "@/components/ImageLightbox"
import { AutoCheckinNotice } from "@/components/AutoCheckinNotice"

const navLink = ({ isActive }: { isActive: boolean }) =>
  cn(
    "rounded-lg px-2.5 py-1.5 text-sm transition-colors",
    isActive ? "font-medium text-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground",
  )

export function Layout() {
  const { site, user, dark, toggleDark, setUser } = useApp()
  const navigate = useNavigate()
  const { pathname } = useLocation()
	const isAuthPage = ["/login", "/register", "/verify-email", "/forgot-password", "/reset-password"].includes(pathname)
  const isAdmin = pathname.startsWith("/admin")
  const [searchOpen, setSearchOpen] = useState(false)
  const [unread, setUnread] = useState(0)
  const unreadFetchedFor = useRef<number | null>(null)

  useEffect(() => {
    if (!user || isAuthPage) {
      setUnread(0)
      unreadFetchedFor.current = null
      return
    }
    const onNotifications = pathname === "/notifications"
    if (unreadFetchedFor.current === user.id && !onNotifications) return

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      api<{ unread: number }>("/notifications/unread", { signal: controller.signal })
        .then((d) => {
          unreadFetchedFor.current = user.id
          setUnread(d.unread || 0)
        })
        .catch(() => {})
    }, 300)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [user, pathname, isAuthPage])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  async function logout() {
    try {
      await api("/auth/logout", { method: "POST" })
    } catch {
      /* ignore */
    }
    setUser(null)
    navigate("/")
  }

  const name = site?.name || "潮汐 Tide"

  if (isAdmin) return <Outlet />

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <SiteCode header={site?.theme?.headerCode} footer={site?.theme?.footerCode} />
      <WhoisSupport />
      <header className="sticky top-0 z-40 border-b border-border bg-background">
        <div className="mx-auto flex h-[60px] w-full max-w-[720px] items-center gap-1.5 px-4 sm:px-5">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            {site?.theme?.logo ? (
              <img src={site.theme.logo} alt={name} className="h-5 w-auto max-w-[132px] shrink-0 object-contain" />
            ) : (
              <TideMark className="size-5 shrink-0" />
            )}
            <span className="mark-text truncate">{name}</span>
          </Link>

          <nav className="ml-3 hidden items-center gap-0.5 md:flex">
            <NavLink to="/" end className={navLink}>
              首页
            </NavLink>
            <NavLink to="/about" className={navLink}>
              关于
            </NavLink>
            {site?.pluginNav?.map((item) => (
              <NavLink key={item.pluginId} to={item.path} className={navLink}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          <button
            onClick={() => setSearchOpen(true)}
            className="ml-auto hidden h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:flex"
          >
            <Search className="size-4" />
            <span>搜索</span>
            <kbd className="ml-6 rounded border border-border bg-secondary px-1.5 py-0.5 text-[10px] font-medium tracking-wide">
              Ctrl K
            </kbd>
          </button>

          <Button variant="ghost" size="icon" className="ml-auto rounded-lg sm:hidden" onClick={() => setSearchOpen(true)} aria-label="搜索">
            <Search className="size-[18px]" />
          </Button>

          <Button variant="ghost" size="icon" className="rounded-lg" onClick={toggleDark} aria-label="切换主题">
            {dark ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
          </Button>

          {!isAuthPage && (
            <Button asChild size="sm" className="ml-0.5 hidden h-8 rounded-lg px-3 sm:inline-flex">
              <Link to="/new">
                <PenLine className="size-3.5" /> 发帖
              </Link>
            </Button>
          )}

          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="ml-1 rounded-full ring-offset-background outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                  <UserAvatar user={user} className="size-8" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={6} className="max-h-[70dvh] w-56 overflow-y-auto">
                <DropdownMenuLabel className="font-normal">
                  <p className="text-sm font-medium">{displayName(user)}</p>
                  <p className="truncate text-xs text-muted-foreground">UID {user.id}</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to={`/u/${user.id}`}>
                    <UserIcon className="size-4" /> 个人主页
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/notifications" className="flex items-center">
                    <Bell className="size-4" /> 通知
                    {unread > 0 && (
                      <span className="ml-auto rounded-full bg-coral px-1.5 font-mono text-[10px] leading-4 text-white">
                        {unread}
                      </span>
                    )}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to={`/u/${user.id}#checkin`}>
                    <CalendarCheck className="size-4" /> 每日签到
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/bookmarks">
                    <Bookmark className="size-4" /> 我的收藏
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/tags">
                    <Hash className="size-4" /> 标签
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="hidden sm:flex">
                  <Link to="/settings">
                    <Settings className="size-4" /> 账号设置
                  </Link>
                </DropdownMenuItem>
                {(user.role === "admin" || user.permissions?.includes("*") || user.permissions?.includes("admin.access")) && (
                  <DropdownMenuItem asChild>
                    <Link to="/admin">
                      <Shield className="size-4" /> 管理后台
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={logout} className="text-destructive focus:text-destructive">
                  <LogOut className="size-4" /> 退出登录
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : isAuthPage ? null : (
            <div className="ml-1 flex items-center gap-2">
              <Link to="/login" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                登录
              </Link>
              <Button asChild size="sm" variant="outline" className="hidden h-8 rounded-lg px-3 sm:inline-flex">
                <Link to="/register">注册</Link>
              </Button>
            </div>
          )}
        </div>
      </header>
      <AutoCheckinNotice />

      <main
        className={cn(
          "mx-auto w-full max-w-[1120px] flex-1 px-4 py-6 sm:px-5 sm:py-8",
          isAdmin ? "pb-8" : "pb-24 md:pb-8",
        )}
      >
        <Outlet />
        <ImageLightbox />
      </main>

      <footer className="mt-auto hidden border-t border-border md:block">
        {site?.links && site.links.length > 0 && (
          <div className="mx-auto flex w-full max-w-[1120px] flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-5 text-xs text-muted-foreground sm:px-5">
            <span className="text-muted-foreground/60">友情链接</span>
            {site.links.map((link) => (
              <a
                key={link.id}
                href={link.url}
                target="_blank"
                rel="noreferrer"
                title={link.description || link.name}
                className="transition-colors hover:text-foreground"
              >
                {link.name}
              </a>
            ))}
          </div>
        )}
        <div className="mx-auto flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-muted-foreground sm:px-5">
          <span>
            © {new Date().getFullYear()} {name}
          </span>
          <div className="flex items-center gap-3">
            <Link to="/about" className="transition-colors hover:text-foreground">
              关于
            </Link>
            <span>由 Tide 驱动</span>
          </div>
        </div>
      </footer>

      {!isAuthPage && <MobileNav />}

      <SearchPanel open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  )
}

function MobileNav() {
  const { user, site } = useApp()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    setOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open])

  const allItems: { key: string; label: string; icon: typeof Home; to: string }[] = [
    { key: "home", label: "首页", icon: Home, to: "/" },
    { key: "compose", label: "发帖", icon: PenLine, to: user ? "/new" : "/login?next=/new" },
    { key: "tags", label: "标签", icon: Hash, to: "/tags" },
    { key: "bookmarks", label: "收藏", icon: Bookmark, to: user ? "/bookmarks" : "/login?next=/bookmarks" },
    { key: "me", label: "我的", icon: UserIcon, to: user ? `/u/${user.id}` : "/login" },
  ]
  const enabled = site?.theme?.fabItems
  const items = enabled && enabled.length > 0 ? allItems.filter((it) => enabled.includes(it.key)) : allItems
  const horizontalFab = site?.theme?.fabLayout === "horizontal"

  const glass =
    "border border-white/25 bg-white/55 backdrop-blur-2xl backdrop-saturate-150 dark:border-white/12 dark:bg-white/[0.08]"

  return (
    <>
      {open && (
        <button
          aria-label="关闭导航"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 border-0 bg-background/60 backdrop-blur-[3px] md:hidden"
        />
      )}
      <div className="fixed bottom-[calc(18px+env(safe-area-inset-bottom))] right-4 z-50 flex flex-col items-end gap-2.5 md:hidden">
        {open && (
          <div
            className={cn(
              "fab-item max-h-[calc(100dvh-120px)] overflow-x-auto overflow-y-auto rounded-[20px] p-1.5 shadow-[0_28px_70px_-24px_rgba(0,0,0,0.5)]",
              horizontalFab ? "max-w-[calc(100vw-32px)]" : "w-[156px]",
              glass,
            )}
          >
            <div className={cn(horizontalFab ? "flex flex-row gap-0.5" : "flex flex-col gap-0.5")}>
              {items.map((it) => {
                const Icon = it.icon
                const active = it.to === "/" ? pathname === "/" : pathname.startsWith(it.to.split("?")[0])
                return (
                  <Link
                    key={it.key}
                    to={it.to}
                    aria-label={it.label}
                    title={it.label}
                    className={cn(
                      "rounded-[14px] border border-transparent text-muted-foreground transition-colors",
                      horizontalFab
                        ? "flex min-w-[58px] flex-col items-center gap-1 px-2 py-2 text-center"
                        : "flex items-center gap-2.5 px-3 py-2.5",
                      "hover:border-black/5 hover:bg-white/40 hover:text-foreground dark:hover:bg-white/10",
                      "active:border-transparent active:bg-foreground active:text-background",
                      active && "bg-white/35 text-foreground dark:bg-white/10",
                    )}
                  >
                    <Icon className="size-[18px] shrink-0" strokeWidth={1.8} />
                    <span className={cn("leading-none tracking-wide", horizontalFab ? "text-[11px]" : "text-[13px]")}>{it.label}</span>
                  </Link>
                )
              })}
              {site?.pluginNav?.map((item) => (
                <Link
                  key={item.pluginId}
                  to={item.path}
                  aria-label={item.label}
                  title={item.label}
                  className={cn(
                    "rounded-[14px] border border-transparent text-muted-foreground transition-colors",
                    horizontalFab
                      ? "flex min-w-[58px] flex-col items-center gap-1 px-2 py-2 text-center"
                      : "flex items-center gap-2.5 px-3 py-2.5",
                    "hover:border-black/5 hover:bg-white/40 hover:text-foreground dark:hover:bg-white/10",
                    pathname === item.path && "bg-white/35 text-foreground dark:bg-white/10",
                  )}
                >
                  <Activity className="size-[18px] shrink-0" strokeWidth={1.8} />
                  <span className={cn("leading-none tracking-wide", horizontalFab ? "text-[11px]" : "text-[13px]")}>{item.label}</span>
                </Link>
              ))}
            </div>
          </div>
        )}
        <button
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? "收起导航" : "展开导航"}
          aria-expanded={open}
          className={cn(
            "grid size-14 place-items-center rounded-full text-foreground shadow-[0_16px_40px_-14px_rgba(0,0,0,0.45)] ring-1 ring-white/30 transition-transform duration-200 active:scale-95 dark:ring-white/10",
            glass,
            open && "scale-95",
          )}
        >
          {open ? <X className="size-5" /> : <LayoutGrid className="size-[19px]" strokeWidth={1.7} />}
        </button>
      </div>
    </>
  )
}
