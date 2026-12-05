import { memo, useEffect, useRef } from "react"
import { cn } from "@/lib/utils"
import { enhanceMedia } from "@/lib/media-enhancer"
import { highlightWithin } from "@/lib/highlight"

export const Markdown = memo(function Markdown({ html, className }: { html?: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    enhanceMedia(ref.current)
    void highlightWithin(ref.current)
  }, [html])
  if (!html) return null
  return <div ref={ref} className={cn("markdown-body", className)} dangerouslySetInnerHTML={{ __html: html }} />
})
