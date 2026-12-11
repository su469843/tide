import { useEffect, useRef, useState } from "react"
import { Search, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

/**
 * 折叠式搜索框：默认只显示一个放大镜按钮，点击后展开输入框并自动聚焦。
 * - 有输入内容时保留展开状态，并显示清除按钮
 * - 无内容且失焦时自动收起，节省空间
 * - 宽度自适应：手机端可撑满，PC 端由 className 控制固定宽度
 */
export function CollapsibleSearch({
  value,
  onChange,
  placeholder = "搜索",
  className,
  buttonLabel,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  buttonLabel?: string
}) {
  const [open, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  // 点击外部且无内容时收起
  useEffect(() => {
    if (!open) return
    function onDown(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node) && !value.trim()) {
        setOpen(false)
      }
    }
    document.addEventListener("mousedown", onDown)
    return () => document.removeEventListener("mousedown", onDown)
  }, [open, value])

  function clear() {
    onChange("")
    inputRef.current?.focus()
  }

  if (!open) {
    // 折叠态显示轻量图标按钮：不套用宽度类（调用方的 className 仅供展开态输入框使用），
    // 无边框、无背景，hover 或已有搜索词时给浅色圆角底作为反馈。
    return (
      <button
        type="button"
        aria-label={buttonLabel || placeholder}
        title={buttonLabel || placeholder}
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          value.trim() && "bg-secondary text-foreground",
        )}
      >
        <Search className="size-4" />
      </button>
    )
  }

  return (
    // 展开态宽度完全由调用方 className 控制，并禁止被 flex 挤压；
    // 不再硬编码 w-full，避免手机端撑满整行挤压同行按钮/文字。
    <div ref={wrapRef} className={cn("relative shrink-0", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && !value.trim()) setOpen(false)
        }}
        placeholder={placeholder}
        className="h-9 pl-9 pr-16 text-[13px]"
      />
      <div className="absolute right-1 top-1/2 flex -translate-y-1/2 items-center">
        {value && (
          <button
            type="button"
            aria-label="清除搜索"
            title="清除"
            onMouseDown={(e) => e.preventDefault()}
            onClick={clear}
            className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        )}
        <button
          type="button"
          aria-label="收起搜索"
          title="收起"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            if (value.trim()) onChange("")
            setOpen(false)
          }}
          className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <Search className="size-3.5" />
        </button>
      </div>
    </div>
  )
}
