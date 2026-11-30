import { Link } from "react-router-dom"
import { cn } from "@/lib/utils"
import type { Category } from "@/lib/types"

const dots: Record<string, string> = {
  sky: "bg-sky-500",
  violet: "bg-violet-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  cyan: "bg-cyan-500",
}

export function CategoryBadge({ category, linked = true, className }: { category?: Category; linked?: boolean; className?: string }) {
  if (!category) return null
  const cls = cn(
    "inline-flex items-center gap-1.5 rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground",
    className,
  )
  const inner = (
    <>
      {/^https?:\/\//.test(category.icon || "") ? (
        <img src={category.icon} alt="" className="size-3.5 object-contain" />
      ) : category.icon ? (
        <span className="text-[13px] leading-none">{category.icon}</span>
      ) : (
        <span className={cn("size-1.5 rounded-full", dots[category.color || ""] || "bg-muted-foreground")} />
      )}
      <span>{category.name}</span>
    </>
  )
  if (!linked) return <span className={cls}>{inner}</span>
  return (
    <Link to={`/c/${category.slug}`} className={cn(cls, "transition-colors hover:text-foreground")}>
      {inner}
    </Link>
  )
}
