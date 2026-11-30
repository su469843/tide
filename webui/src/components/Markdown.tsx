import { memo } from "react"
import { cn } from "@/lib/utils"

export const Markdown = memo(function Markdown({ html, className }: { html?: string; className?: string }) {
  if (!html) return null
  return <div className={cn("markdown-body", className)} dangerouslySetInnerHTML={{ __html: html }} />
})
