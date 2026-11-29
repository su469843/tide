import { ArrowRight, Check, Layers, MonitorSmartphone, Palette, ShieldCheck, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import { TideMark } from "@/components/TideMark"

export function ThemeLibrary({ onOpen }: { onOpen: () => void }) {
  const features = [
    { icon: Palette, title: "克制的阅读界面", desc: "黑白主色、清晰层级与留白，让内容成为主角。" },
    { icon: MonitorSmartphone, title: "移动端优先", desc: "悬浮菜单、竖版缩略图与响应式排版针对手机优化。" },
    { icon: Sparkles, title: "细节动效", desc: "暗色圆形扩散、悬浮菜单展开与缩略图悬停反馈。" },
    { icon: ShieldCheck, title: "稳定与安全", desc: "管理能力按角色隔离，上传文件经过类型与路径校验。" },
  ]

  return (
    <div className="max-w-3xl space-y-6">
      <section className="overflow-hidden rounded-xl border border-border">
        <div className="relative aspect-[16/7] overflow-hidden border-b border-border bg-secondary/50 p-4 sm:p-7">
          <div className="mx-auto flex h-full max-w-[460px] flex-col overflow-hidden rounded-xl border border-border bg-background p-3 shadow-sm sm:p-4">
            <div className="flex items-center gap-2 border-b border-border pb-2.5">
              <TideMark className="size-4" />
              <span className="text-[10px] font-semibold tracking-[0.08em]">潮汐 Tide</span>
              <span className="ml-auto h-1.5 w-16 rounded-full bg-secondary" />
              <span className="size-4 rounded-full bg-secondary" />
            </div>
            <div className="mt-3 space-y-2.5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-start gap-2.5 rounded-lg border border-border/70 p-2.5">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="h-1.5 w-4/5 rounded-full bg-foreground/75" />
                    <div className="h-1.5 w-full rounded-full bg-secondary" />
                    <div className="h-1.5 w-2/3 rounded-full bg-secondary" />
                  </div>
                  <div className="h-10 w-14 shrink-0 rounded-md bg-secondary" />
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 p-4 sm:p-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] font-semibold">Tide 默认主题</h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-foreground/20 bg-secondary px-2 py-0.5 text-[10px] font-medium">
                <Check className="size-3" /> 当前启用
              </span>
              <span className="rounded-full border border-border px-2 py-0.5 font-mono text-[10px] text-muted-foreground">v1.0</span>
            </div>
            <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
              当前前台界面作为独立默认主题维护，配置品牌、悬浮菜单、信息流配图与暗色动画。
            </p>
          </div>
          <Button onClick={onOpen} className="h-9 rounded-lg px-4 text-[13px]">
            主题设置 <ArrowRight className="size-3.5" />
          </Button>
        </div>
      </section>

      <section>
        <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-muted-foreground">主题能力</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {features.map((f) => (
            <div key={f.title} className="rounded-xl border border-border p-4">
              <f.icon className="size-4 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium">{f.title}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="flex items-start gap-3 rounded-xl border border-dashed border-border p-4 text-[13px] text-muted-foreground">
        <Layers className="mt-0.5 size-4 shrink-0" />
        <p className="leading-relaxed">
          多主题与插件能力已纳入开发计划。后续每个主题将以独立配置和预览卡片出现在这里，启用后不影响已有内容与数据。
        </p>
      </section>
    </div>
  )
}
