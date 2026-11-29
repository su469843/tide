import { useEffect, useRef, useState } from "react"
import { Smile, X } from "lucide-react"
import { loadEmojiPacks } from "@/lib/emoji"
import type { EmojiPack } from "@/lib/types"
import { cn } from "@/lib/utils"

export function EmojiPicker({
  onPick,
  className,
  align = "left",
}: {
  onPick: (code: string) => void
  className?: string
  align?: "left" | "right"
}) {
  const [open, setOpen] = useState(false)
  const [packs, setPacks] = useState<EmojiPack[]>([])
  const [active, setActive] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    loadEmojiPacks().then((list) => {
      setPacks(list)
      setActive((cur) => cur ?? list[0]?.id ?? null)
    })
  }, [open])

  useEffect(() => {
    if (!open) return
    function onDoc(e: MouseEvent) {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", onDoc)
    return () => document.removeEventListener("mousedown", onDoc)
  }, [open])

  const current = packs.find((p) => p.id === active) || packs[0]

  return (
    <div ref={box} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="选择表情"
        aria-expanded={open}
        className={cn(
          "inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground",
          open && "bg-secondary text-foreground",
        )}
      >
        <Smile className="size-4" />
      </button>
      {open && (
        <div
          className={cn(
            "emoji-panel fixed inset-x-3 bottom-4 z-[60] w-auto overflow-hidden rounded-xl border border-border bg-popover shadow-xl sm:absolute sm:inset-x-auto sm:bottom-full sm:mb-2 sm:w-[min(88vw,336px)]",
            align === "right" ? "sm:right-0" : "sm:left-0",
          )}
        >
          <div className="flex items-center gap-1 border-b border-border px-2 py-1.5">
            <span className="px-1 text-xs font-medium sm:hidden">选择表情</span>
            {packs.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setActive(p.id)}
                className={cn(
                  "rounded-md px-2 py-1 text-xs transition-colors",
                  current?.id === p.id
                    ? "bg-secondary font-medium text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {p.name}
              </button>
            ))}
            {packs.length === 0 && <span className="px-1 py-1 text-xs text-muted-foreground">暂无可用表情</span>}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="关闭表情面板"
              className="ml-auto grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground sm:hidden"
            >
              <X className="size-3.5" />
            </button>
          </div>
          <div className="grid max-h-[212px] grid-cols-8 gap-0.5 overflow-y-auto p-2">
            {(current?.items || []).map((it) => (
              <button
                key={it.id}
                type="button"
                title={it.name}
                onClick={() => {
                  onPick(it.code)
                  setOpen(false)
                }}
                className="grid aspect-square place-items-center rounded-md p-1 transition-colors hover:bg-secondary"
              >
                <img src={it.src} alt={it.name} className="size-full object-contain" loading="lazy" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
