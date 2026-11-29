import { Link } from "react-router-dom"
import { ArrowUpRight, GitBranch, Server, Palette } from "lucide-react"
import { useApp } from "@/context/AppContext"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { TideMark } from "@/components/TideMark"
import { SYSTEM_OFFICIAL_LABEL, SYSTEM_OFFICIAL_URL, SYSTEM_REPO_LABEL, SYSTEM_REPO_URL } from "@/lib/site-meta"

export function AboutPage() {
  const { site } = useApp()
  const rows = [
    {
      icon: Server,
      title: "单二进制部署",
      desc: "后端使用 Go 编写，前端资源内嵌其中。上传一个可执行文件即可运行，支持 MySQL、PostgreSQL 与 SQLite。",
    },
    {
      icon: Palette,
      title: "为讨论而设计",
      desc: "克制的排版、完整的移动端适配与暗色模式，让内容成为主角。",
    },
  ]
  return (
    <div className="mx-auto w-full max-w-[720px]">
      <div>
        <h1 className="text-[26px] font-semibold tracking-tight">关于</h1>
        <p className="mt-1 text-sm text-muted-foreground">了解这个社区与它的技术底座。</p>
      </div>

      <Card className="mt-6 gap-0 rounded-xl p-6 shadow-none sm:p-8">
        <span className="grid size-10 place-items-center rounded-lg bg-primary text-primary-foreground">
          <TideMark className="size-5" />
        </span>
        <h2 className="mt-4 text-2xl font-semibold tracking-tight">{site?.name || "潮汐 Tide"}</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          {site?.tagline || "让每一次讨论都泛起涟漪"}
        </p>
        <Button asChild className="mt-5">
          <Link to="/">进入社区</Link>
        </Button>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        {rows.map((r) => (
          <Card key={r.title} className="gap-0 rounded-xl p-5 shadow-none">
            <span className="grid size-9 place-items-center rounded-md bg-secondary text-secondary-foreground">
              <r.icon className="size-4.5" />
            </span>
            <h3 className="mt-3 text-sm font-medium">{r.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{r.desc}</p>
          </Card>
        ))}
      </div>

      <Card className="rounded-xl border-dashed p-4 text-sm text-muted-foreground shadow-none">
        <div className="flex items-center gap-2">
          <GitBranch className="size-4 shrink-0" />
          <p>Tide 是一个开源社区项目，欢迎参与共建。</p>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 pl-6 text-[13px]">
          <a
            href={SYSTEM_REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-foreground transition-colors hover:underline"
          >
            开源地址 <span className="font-mono">{SYSTEM_REPO_LABEL}</span> <ArrowUpRight className="size-3.5" />
          </a>
          <a
            href={SYSTEM_OFFICIAL_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-foreground transition-colors hover:underline"
          >
            官方地址 <span className="font-mono">{SYSTEM_OFFICIAL_LABEL}</span> <ArrowUpRight className="size-3.5" />
          </a>
        </div>
      </Card>
    </div>
  )
}
