import type { ReactNode } from "react"

const TOKEN = /:@\(([^)\n]{1,64})\)/g

export function EmojiText({ text, map }: { text: string; map: Map<string, string> }) {
  TOKEN.lastIndex = 0
  const parts: ReactNode[] = []
  let last = 0
  let key = 0
  let match: RegExpExecArray | null
  while ((match = TOKEN.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index))
    const code = match[0]
    const src = map.get(code)
    if (src) {
      parts.push(
        <img
          key={`emoji-${key++}`}
          src={src}
          alt={match[1]}
          title={match[1]}
          loading="lazy"
          className="inline-block size-[22px] align-[-4px]"
        />,
      )
    } else {
      parts.push(code)
    }
    last = match.index + code.length
  }
  if (last < text.length) parts.push(text.slice(last))
  return <>{parts}</>
}
