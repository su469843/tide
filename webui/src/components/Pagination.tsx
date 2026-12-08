import { Button } from "@/components/ui/button"
import { ChevronLeft, ChevronRight } from "lucide-react"

export function Pagination({ page, total, size, onChange }: { page: number; total: number; size: number; onChange: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size))
  if (pages <= 1) return null
  return (
    <div className="flex items-center justify-center gap-3 pt-2">
      <Button
        variant="outline"
        size="icon"
        className="size-9 rounded-full"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        aria-label="上一页"
        title="上一页"
      >
        <ChevronLeft className="size-4" />
      </Button>
      <span className="min-w-14 text-center text-sm tabular-nums text-muted-foreground">
        {page} / {pages}
      </span>
      <Button
        variant="outline"
        size="icon"
        className="size-9 rounded-full"
        disabled={page >= pages}
        onClick={() => onChange(page + 1)}
        aria-label="下一页"
        title="下一页"
      >
        <ChevronRight className="size-4" />
      </Button>
    </div>
  )
}
