import { useEffect, useState } from "react"
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom"
import { Waves, Search, Moon, Sun, PenLine, LogOut, Settings, User as UserIcon, Shield, Home } from "lucide-react"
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

      <nav
        className={cn(
          "fixed inset-x-0 bottom-0 z-40 flex justify-center pb-[calc(10px+env(safe-area-inset-bottom))] md:hidden",
          (isAuthPage || isAdmin) && "hidden",
        )}
      >
        <div className="glass flex items-center gap-1 rounded-[28px] border border-border p-1.5">
          <DockLink to="/" end icon={Home} label="首页" />
          <button
            onClick={() => setSearchOpen(true)}
            aria-label="搜索"
            className="grid size-[46px] place-items-center rounded-2xl text-foreground/70 transition-colors hover:bg-secondary hover:text-foreground"
          >
            <Search className="size-[21px]" />
          </button>
          <DockLink to="/new" icon={PenLine} label="发帖" />
          <DockLink to={user ? `/u/${user.id}` : "/login"} icon={UserIcon} label="我的" />
        </div>
      </nav>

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

function DockLink({ to, end, icon: Icon, label }: { to: string; end?: boolean; icon: typeof Home; label: string }) {
  return (
    <NavLink
      to={to}
      end={end}
      aria-label={label}
      className={({ isActive }) =>
        cn(
          "grid size-[46px] place-items-center rounded-2xl transition-colors",
          isActive ? "bg-secondary text-foreground" : "text-foreground/70 hover:bg-secondary hover:text-foreground",
        )
      }
    >
      <Icon className="size-[21px]" />
    </NavLink>
  )
}
