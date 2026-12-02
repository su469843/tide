import { Link } from "react-router-dom"
import {
  ArrowRight,
  ArrowUpRight,
  Database,
  GitBranch,
  Gauge,
  HeartHandshake,
  Layers,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Users,
  Waves,
} from "lucide-react"
import { useApp } from "@/context/AppContext"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { TideMark } from "@/components/TideMark"
import { numberShort } from "@/lib/format"
import { SYSTEM_OFFICIAL_LABEL, SYSTEM_OFFICIAL_URL, SYSTEM_REPO_LABEL, SYSTEM_REPO_URL } from "@/lib/site-meta"

const VALUES = [
  {
    icon: MessageSquare,
    title: "内容优先",
    desc: "克制的排版、稳定的阅读宽度与移动端适配，让讨论本身成为主角。",
  },
  {
    icon: ShieldCheck,
    title: "本地可控",
    desc: "行为验证、内容审核、缓存与上传策略全部在自有服务器完成，数据不依赖第三方面板。",
  },
  {
    icon: Gauge,
    title: "轻量长期",
    desc: "单二进制交付，默认配置即可运行；扩展能力按需开启，避免为少数场景拖慢整站。",
  },
]

const STACK = [
  { icon: Layers, title: "单二进制", desc: "Go 后端与前端资源一起编译，部署只需替换一个文件。" },
  { icon: Database, title: "多数据库", desc: "SQLite、MySQL、PostgreSQL 均可运行，迁移不锁死技术选型。" },
  { icon: Sparkles, title: "自研验证", desc: "旋转滑块与轨迹风险评分，逻辑在本地执行，不依赖外部验证码服务。" },
  { icon: Waves, title: "内容可见性", desc: "公开、登录可见、回复可见三种层级，服务端裁剪正文并同步 SEO 输出。" },
]

export function AboutPage() {
  const { site } = useApp()
  const stats = site?.stats
  const name = site?.name || "潮汐 Tide"
  return (
    <div className="mx-auto w-full max-w-[820px]">
      <Card className="relative gap-0 overflow-hidden rounded-2xl border-border/80 p-6 shadow-none sm:p-9">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-secondary/70 blur-2xl" />
        <div className="relative">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-xl bg-primary text-primary-foreground">
              {site?.theme?.logo ? (
                <img src={site.theme.logo} alt={name} className="size-7 object-contain" />
              ) : (
                <TideMark className="size-5" />
              )}
            </span>
            <span className="rounded-full border border-border bg-background/60 px-2.5 py-1 text-[11px] text-muted-foreground">
              社区介绍
            </span>
          </div>
          <h1 className="mt-5 text-[28px] font-semibold leading-tight tracking-[-0.02em] sm:text-[34px]">{name}</h1>
          <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
            {site?.tagline || "让每一次讨论都泛起涟漪"}
          </p>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-muted-foreground">
            这里是一个以文字讨论为核心的社区。我们保留论坛的耐心与脉络，也把部署、审核、检索和移动端体验重新做了一遍，让长期运营更简单。
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button asChild>
              <Link to="/">
                进入社区 <ArrowRight className="size-4" />
              </Link>
            </Button>
            <span className="text-xs text-muted-foreground">当前版本 v{site?.version || "0.8.0"}</span>
          </div>
        </div>
      </Card>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "成员", value: stats?.users, icon: Users },
          { label: "主题", value: stats?.topics, icon: MessageSquare },
          { label: "回复", value: stats?.posts, icon: HeartHandshake },
          { label: "版块", value: stats?.categories, icon: Layers },
        ].map((row) => (
          <div key={row.label} className="rounded-xl border border-border bg-card px-4 py-3.5">
            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <row.icon className="size-3" /> {row.label}
            </div>
            <p className="mt-1 text-xl font-semibold tabular-nums">{numberShort(row.value || 0)}</p>
          </div>
        ))}
      </div>

      <section className="mt-10">
        <h2 className="text-[17px] font-semibold tracking-tight">我们在意的事</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {VALUES.map((item) => (
            <Card key={item.title} className="gap-0 rounded-xl p-4 shadow-none">
              <span className="grid size-8 place-items-center rounded-lg bg-secondary text-secondary-foreground">
                <item.icon className="size-4" />
              </span>
              <h3 className="mt-3 text-sm font-medium">{item.title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{item.desc}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="mt-10">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-semibold tracking-tight">技术底座</h2>
            <p className="mt-1 text-xs text-muted-foreground">为长期运行准备，也为小团队维护减负。</p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {STACK.map((item) => (
            <div key={item.title} className="flex gap-3 rounded-xl border border-border bg-card p-4">
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
                <item.icon className="size-4" />
              </span>
              <div>
                <h3 className="text-sm font-medium">{item.title}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <Card className="mt-10 gap-0 rounded-xl border-dashed p-5 shadow-none">
        <div className="flex items-center gap-2 text-sm">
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
