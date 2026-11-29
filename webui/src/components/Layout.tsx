import { useEffect, useState } from "react"
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom"
import {
  Waves,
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
} from "lucide-react"
import { useApp } from "@/context/AppContext"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { UserAvatar } from "@/components/UserAvatar"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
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

const navLink = ({ isActive }: { isActive: boolean }) =>
  cn(
    "rounded-lg px-2.5 py-1.5 text-sm transition-colors",
    isActive ? "font-medium text-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground",
  )

export function Layout() {
  const { site, user, dark, toggleDark, setUser } = useApp()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const isAuthPage = pathname === "/login" || pathname === "/register"
  const isAdmin = pathname.startsWith("/admin")
  const [q, setQ] = useState("")
  const [searchOpen, setSearchOpen] = useState(false)
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    if (!user) {
      setUnread(0)
      return
    }
    api<{ unread: number }>("/notifications/unread")
      .then((d) => setUnread(d.unread || 0))
      .catch(() => {})
  }, [user, pathname])

  function bang(e: React.MouseEvent<HTMLElement>) {
    const x = e.clientX
    const y = e.clientY
    const ripple = document.createElement("span")
    ripple.className = "theme-bang"
    ripple.style.left = `${x}px`
    ripple.style.top = `${y}px`
    document.body.appendChild(ripple)
    window.setTimeout(() => ripple.remove(), 620)
    toggleDark()
  }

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

  function doSearch(e: React.FormEvent) {
    e.preventDefault()
    const term = q.trim()
    setSearchOpen(false)
    navigate(term ? `/?q=${encodeURIComponent(term)}` : "/")
  }

  const name = site?.name || "潮汐 Tide"

  if (isAdmin) return <Outlet />

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background">
        <div className="mx-auto flex h-[60px] w-full max-w-[720px] items-center gap-1.5 px-4 sm:px-5">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            <Waves className="size-5 shrink-0" />
            <span className="mark-text truncate">{name}</span>
          </Link>

          <nav className="ml-3 hidden items-center gap-0.5 md:flex">
            <NavLink to="/" end className={navLink}>
              首页
            </NavLink>
            <NavLink to="/about" className={navLink}>
              关于
            </NavLink>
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

          <Button variant="ghost" size="icon" className="rounded-lg" onClick={bang} aria-label="切换主题">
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
              <DropdownMenuContent align="end" className="w-56">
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
                  <Link to="/bookmarks">
                    <Bookmark className="size-4" /> 我的收藏
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/tags">
                    <Hash className="size-4" /> 标签
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/settings">
                    <Settings className="size-4" /> 账号设置
                  </Link>
                </DropdownMenuItem>
                {user.role === "admin" && (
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

      <main
        className={cn(
          "mx-auto w-full max-w-[1120px] flex-1 px-4 py-6 sm:px-5 sm:py-8",
          isAdmin ? "pb-8" : "pb-24 md:pb-8",
        )}
      >
        <Outlet />
      </main>

      <footer className="mt-auto hidden border-t border-border md:block">
        <div className="mx-auto flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-muted-foreground sm:px-5">
          <span>
            © {new Date().getFullYear()} {name}
          </span>
          <div className="flex items-center gap-3">
            <Link to="/about" className="transition-colors hover:text-foreground">
              关于
            </Link>
            <span>Powered by Tide</span>
          </div>
        </div>
      </footer>

      {!isAuthPage && <MobileNav onSearch={() => setSearchOpen(true)} />}

      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="top-[14vh] max-w-[560px] translate-y-0 gap-0 overflow-hidden p-0 [&>button]:hidden">
          <DialogTitle className="sr-only">搜索</DialogTitle>
          <form onSubmit={doSearch} className="flex items-center gap-2 px-4 py-2.5">
            <Search className="size-[18px] shrink-0 text-muted-foreground" />
            <Input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="搜索主题、内容…"
              className="h-9 flex-1 border-0 bg-transparent px-1 text-[15px] shadow-none focus-visible:ring-0"
            />
            <kbd className="hidden rounded border border-border px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-muted-foreground sm:block">
              Esc
            </kbd>
            <Button type="submit" size="sm" className="h-8 rounded-lg px-3 text-[13px]">
              搜索
            </Button>
          </form>
          <div className="flex items-center justify-between border-t border-border bg-secondary/40 px-4 py-2 text-xs text-muted-foreground">
            <span>按标题与正文检索，回车确认</span>
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              className="rounded px-1.5 py-0.5 transition-colors hover:text-foreground"
            >
              关闭
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function MobileNav({ onSearch }: { onSearch: () => void }) {
  const { user, dark, toggleDark } = useApp()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    setOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!user || !open) return
    api<{ unread: number }>("/notifications/unread")
      .then((d) => setUnread(d.unread || 0))
      .catch(() => {})
  }, [user, open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open])

  function bangTheme() {
    const ripple = document.createElement("span")
    ripple.className = "theme-bang"
    ripple.style.left = `${window.innerWidth - 46}px`
    ripple.style.top = `${window.innerHeight - 46}px`
    document.body.appendChild(ripple)
    window.setTimeout(() => ripple.remove(), 620)
    toggleDark()
  }

  const items: { label: string; icon: typeof Home; to?: string; onClick?: () => void; badge?: boolean }[] = [
    { label: "首页", icon: Home, to: "/" },
    { label: "标签", icon: Hash, to: "/tags" },
    { label: "搜索", icon: Search, onClick: onSearch },
    { label: "发帖", icon: PenLine, to: user ? "/new" : "/login" },
    { label: "通知", icon: Bell, to: "/notifications", badge: unread > 0 },
    { label: "收藏", icon: Bookmark, to: "/bookmarks" },
    { label: "我的", icon: UserIcon, to: user ? `/u/${user.id}` : "/login" },
    { label: dark ? "浅色" : "深色", icon: dark ? Sun : Moon, onClick: bangTheme },
  ]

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
          <div className={cn("fab-item w-[236px] rounded-[22px] p-2.5 shadow-[0_28px_70px_-24px_rgba(0,0,0,0.5)]", glass)}>
            <div className="grid grid-cols-4 gap-1">
              {items.map((it) => {
                const Icon = it.icon
                const active = it.to && (it.to === "/" ? pathname === "/" : pathname.startsWith(it.to))
                const cls = cn(
                  "relative grid aspect-square place-items-center rounded-[14px] border border-transparent text-muted-foreground transition-colors",
                  "hover:border-black/5 hover:bg-white/40 hover:text-foreground dark:hover:bg-white/10",
                  "active:border-transparent active:bg-foreground active:text-background",
                  active && "text-foreground",
                )
                const inner = (
                  <>
                    <Icon className="size-[18px]" strokeWidth={1.8} />
                    {it.badge && <span className="absolute right-2 top-2 size-1.5 rounded-full bg-coral" />}
                  </>
                )
                if (it.to) {
                  return (
                    <Link key={it.label} to={it.to} aria-label={it.label} title={it.label} className={cls}>
                      {inner}
                    </Link>
                  )
                }
                return (
                  <button
                    key={it.label}
                    aria-label={it.label}
                    title={it.label}
                    className={cls}
                    onClick={() => {
                      setOpen(false)
                      it.onClick?.()
                    }}
                  >
                    {inner}
                  </button>
                )
              })}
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
