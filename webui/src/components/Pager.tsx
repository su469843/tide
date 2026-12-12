import { useState } from "react"
import { Button } from "@/components/ui/button"

export function Pager({
  page,
  pages,
  total,
  onChange,
  unit = "条",
  edges = false,
  jump = false,
}: {
  page: number
  pages: number
  total: number
  onChange: (page: number) => void
  unit?: string
  /** 显示首页/末页按钮 */
  edges?: boolean
  /** 显示页码跳转输入框 */
  jump?: boolean
}) {
  const [target, setTarget] = useState("")
  if (total <= 0) return null

  function go(value: number) {
    const next = Math.min(Math.max(1, value), pages)
    if (next !== page) onChange(next)
  }

  function submitJump() {
    const value = Number(target)
    if (!Number.isFinite(value)) return
    go(Math.trunc(value))
    setTarget("")
  }

  return (
    <div className="flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
      <span>
        共 {total} {unit} · 第 {page} / {pages} 页
      </span>
      {pages > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {edges && (
            <Button size="sm" variant="outline" className="h-8 rounded-lg px-2.5" disabled={page <= 1} onClick={() => go(1)}>
              首页
            </Button>
          )}
          <Button size="sm" variant="outline" className="h-8 rounded-lg px-3" disabled={page <= 1} onClick={() => go(page - 1)}>
            上一页
          </Button>
          <Button size="sm" variant="outline" className="h-8 rounded-lg px-3" disabled={page >= pages} onClick={() => go(page + 1)}>
            下一页
          </Button>
          {edges && (
            <Button size="sm" variant="outline" className="h-8 rounded-lg px-2.5" disabled={page >= pages} onClick={() => go(pages)}>
              末页
            </Button>
          )}
          {jump && (
            <span className="ml-1 inline-flex items-center gap-1.5">
              <input
                value={target}
                onChange={(e) => setTarget(e.target.value.replace(/[^0-9]/g, ""))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    submitJump()
                  }
                }}
                inputMode="numeric"
                placeholder="页码"
                aria-label="跳转页码"
                className="h-8 w-14 rounded-lg border border-input bg-background px-2 text-center text-[12px] text-foreground outline-none focus:border-foreground/40"
              />
              <Button size="sm" variant="outline" className="h-8 rounded-lg px-2.5" onClick={submitJump}>
                跳转
              </Button>
            </span>
          )}
        </div>
      )}
    </div>
  )
}
