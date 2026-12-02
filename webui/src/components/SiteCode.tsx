import { useEffect } from "react"

function mount(html: string, target: HTMLElement): Node[] {
  if (!html.trim()) return []
  const template = document.createElement("template")
  template.innerHTML = html
  const added: Node[] = []
  for (const node of Array.from(template.content.childNodes)) {
    if (node.nodeName === "SCRIPT") {
      const old = node as HTMLScriptElement
      const script = document.createElement("script")
      for (const attr of Array.from(old.attributes)) script.setAttribute(attr.name, attr.value)
      script.text = old.text
      target.appendChild(script)
      added.push(script)
      continue
    }
    const clone = node.cloneNode(true)
    target.appendChild(clone)
    added.push(clone)
    if (clone.nodeType === Node.ELEMENT_NODE) {
      const el = clone as Element
      el.querySelectorAll("script").forEach((old) => {
        const src = old as HTMLScriptElement
        const script = document.createElement("script")
        for (const attr of Array.from(src.attributes)) script.setAttribute(attr.name, attr.value)
        script.text = src.text
        old.replaceWith(script)
      })
    }
  }
  return added
}

export function SiteCode({ header, footer }: { header?: string; footer?: string }) {
  useEffect(() => {
    const nodes = mount(header || "", document.head)
    return () => nodes.forEach((n) => n.parentNode?.removeChild(n))
  }, [header])

  useEffect(() => {
    const nodes = mount(footer || "", document.body)
    return () => nodes.forEach((n) => n.parentNode?.removeChild(n))
  }, [footer])

  return null
}