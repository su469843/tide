import { Link } from "react-router-dom"
import type { PluginPageBlock } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Markdown } from "@/components/Markdown"

const MAX_BLOCKS = 30
const MAX_ITEMS = 100

function safeText(value: unknown, max = 2000): string {
  if (typeof value === "string") return value.slice(0, max)
  if (typeof value === "number") return String(value)
  return ""
}

function ActionLink({ href, label, variant = "outline" }: { href: string; label: string; variant?: "default" | "outline" }) {
  const internal = href.startsWith("/") && !href.startsWith("//")
  if (internal) {
    return (
      <Button asChild size="sm" variant={variant}>
        <Link to={href}>{label}</Link>
      </Button>
    )
  }
  return (
    <Button asChild size="sm" variant={variant}>
      <a href={href} target="_blank" rel="noopener noreferrer nofollow">
        {label}
      </a>
    </Button>
  )
}

// 只允许站内上传、插件自身前缀与 https 公网地址，防止插件塞进内网或脚本地址。
function safeImageSrc(src: string): boolean {
  if (!src) return false
  if (src.startsWith("/uploads/") || src.startsWith("/api/plugins/")) return true
  try {
    const parsed = new URL(src)
    return parsed.protocol === "https:" && Boolean(parsed.hostname) && !parsed.hostname.endsWith(".local")
  } catch {
    return false
  }
}

function isSafeViewerHref(href: string): boolean {
  if (href.startsWith("/") && !href.startsWith("//")) return true
  try {
    return new URL(href).protocol === "https:"
  } catch {
    return false
  }
}

function Block({ block }: { block: PluginPageBlock }) {
  switch (block.type) {
    case "heading":
      return <h2 className="mt-8 text-lg font-semibold tracking-tight">{safeText(block.text, 120)}</h2>
    case "text":
      return <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">{safeText(block.text)}</p>
    case "notice":
      return (
        <p
          className={`mt-4 rounded-lg border p-3 text-xs leading-6 ${
            block.tone === "warn"
              ? "border-amber-500/40 bg-amber-500/5 text-amber-700 dark:text-amber-300"
              : "border-border bg-secondary/40 text-muted-foreground"
          }`}
        >
          {safeText(block.text)}
        </p>
      )
    case "stats":
      return (
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(block.items || []).slice(0, 12).map((item, index) => (
            <div key={index} className="rounded-xl border border-border p-3.5">
              <dd className="text-xl font-semibold tabular-nums">{safeText(item.value, 40)}</dd>
              <dt className="mt-1 text-[11px] text-muted-foreground">{safeText(item.label, 40)}</dt>
              {item.hint ? <p className="mt-1 text-[11px] text-muted-foreground/70">{safeText(item.hint, 80)}</p> : null}
            </div>
          ))}
        </dl>
      )
    case "progress": {
      const max = Number(block.max) > 0 ? Number(block.max) : 100
      const value = Math.max(0, Math.min(Number(block.value) || 0, max))
      const percent = Math.round((value / max) * 100)
      return (
        <div className="mt-5">
          <div className="flex items-baseline justify-between text-xs">
            <span className="text-muted-foreground">{safeText(block.label, 80)}</span>
            <span className="tabular-nums text-muted-foreground">{percent}%</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
            <div className="h-full rounded-full bg-foreground transition-[width]" style={{ width: `${percent}%` }} />
          </div>
          {block.caption ? <p className="mt-2 text-[11px] text-muted-foreground">{safeText(block.caption, 160)}</p> : null}
        </div>
      )
    }
    case "list":
      return (
        <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
          {(block.items || []).slice(0, MAX_ITEMS).map((item, index) => {
            const body = (
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{safeText(item.title, 80)}</p>
                  {item.subtitle ? (
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">{safeText(item.subtitle, 120)}</p>
                  ) : null}
                </div>
                {item.value ? (
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">{safeText(item.value, 40)}</span>
                ) : null}
              </div>
            )
            const href = safeText(item.href, 500)
            const internal = href.startsWith("/") && !href.startsWith("//")
            return (
              <li key={index}>
                {internal ? (
                  <Link to={href} className="block transition-colors hover:bg-secondary/50">
                    {body}
                  </Link>
                ) : href ? (
                  <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="block transition-colors hover:bg-secondary/50">
                    {body}
                  </a>
                ) : (
                  body
                )}
              </li>
            )
          })}
        </ul>
      )
    case "table": {
      const columns = (block.columns || []).slice(0, 8).map((column) => safeText(column, 40))
      if (columns.length === 0) return null
      return (
        <div className="mt-4 overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left text-xs">
            <thead className="bg-secondary/40 text-muted-foreground">
              <tr>
                {columns.map((column) => (
                  <th key={column} className="px-3 py-2 font-medium">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(block.rows || []).slice(0, MAX_ITEMS).map((row, index) => (
                <tr key={index} className="border-t border-border">
                  {(row || []).slice(0, columns.length).map((cell, cellIndex) => (
                    <td key={cellIndex} className="px-3 py-2 tabular-nums">
                      {safeText(cell, 120)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    }
    case "actions":
      return (
        <div className="mt-5 flex flex-wrap gap-2">
          {(block.items || []).slice(0, 6).map((item, index) => (
            <ActionLink key={index} href={safeText(item.href, 500)} label={safeText(item.label, 40)} variant={item.variant} />
          ))}
        </div>
      )
    case "markdown": {
      const html = safeText((block as { html?: string }).html, 200000)
      if (!html) {
        return <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">{safeText(block.text, 50000)}</p>
      }
      return <Markdown html={html} className="mt-3 text-sm" />
    }
    case "image": {
      const src = safeText(block.src, 500)
      if (!safeImageSrc(src)) return null
      const caption = safeText(block.caption, 160)
      const href = safeText(block.href, 500)
      const image = (
        <img
          src={src}
          alt={safeText(block.alt, 120)}
          loading="lazy"
          decoding="async"
          className="block w-full rounded-xl border border-border object-cover"
        />
      )
      return (
        <figure className="mt-5">
          {href && isSafeViewerHref(href) ? (
            <a href={href} target="_blank" rel="noopener noreferrer nofollow">
              {image}
            </a>
          ) : (
            image
          )}
          {caption ? <figcaption className="mt-2 text-[11px] text-muted-foreground">{caption}</figcaption> : null}
        </figure>
      )
    }
    default:
      return null
  }
}


export function PluginBlocks({ blocks }: { blocks: PluginPageBlock[] }) {
  return (
    <>
      {(Array.isArray(blocks) ? blocks : []).slice(0, MAX_BLOCKS).map((block, index) => (
        <Block key={index} block={block} />
      ))}
    </>
  )
}
