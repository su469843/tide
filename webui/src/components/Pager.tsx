import { Button } from "@/components/ui/button"

export function Pager({
  page,
  pages,
  total,
  onChange,
  unit = "条",
}: {
  page: number
  pages: number
  total: number
  onChange: (page: number) => void
  unit?: string
}) {
  if (total <= 0) return null
  return (
    <div className="flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
      <span>
        共 {total} {unit} · 第 {page} / {pages} 页
      </span>
      {pages > 1 && (
        <div className="flex gap-1.5">
          <Button size="sm" variant="outline" className="h-8 rounded-lg px-3" disabled={page <= 1} onClick={() => onChange(page - 1)}>
            上一页
          </Button>
          <Button size="sm" variant="outline" className="h-8 rounded-lg px-3" disabled={page >= pages} onClick={() => onChange(page + 1)}>
            下一页
          </Button>
        </div>
      )}
    </div>
  )
}
