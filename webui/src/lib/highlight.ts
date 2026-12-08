type Highlighter = typeof import("highlight.js/lib/core").default

const LANGUAGES = [
  "go",
  "javascript",
  "typescript",
  "python",
  "bash",
  "json",
  "xml",
  "css",
  "sql",
  "rust",
  "java",
  "c",
  "cpp",
  "yaml",
  "markdown",
  "ini",
  "dockerfile",
] as const

const ALIASES: Record<string, string> = {
  js: "javascript",
  jsx: "javascript",
  ts: "typescript",
  tsx: "typescript",
  py: "python",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  html: "xml",
  svg: "xml",
  yml: "yaml",
  md: "markdown",
  cxx: "cpp",
  "c++": "cpp",
  golang: "go",
}

let loader: Promise<Highlighter> | null = null

function loadHighlighter() {
  if (!loader) {
    loader = (async () => {
      const core = (await import("highlight.js/lib/core")).default
      const loaded = await Promise.all([
        import("highlight.js/lib/languages/go"),
        import("highlight.js/lib/languages/javascript"),
        import("highlight.js/lib/languages/typescript"),
        import("highlight.js/lib/languages/python"),
        import("highlight.js/lib/languages/bash"),
        import("highlight.js/lib/languages/json"),
        import("highlight.js/lib/languages/xml"),
        import("highlight.js/lib/languages/css"),
        import("highlight.js/lib/languages/sql"),
        import("highlight.js/lib/languages/rust"),
        import("highlight.js/lib/languages/java"),
        import("highlight.js/lib/languages/c"),
        import("highlight.js/lib/languages/cpp"),
        import("highlight.js/lib/languages/yaml"),
        import("highlight.js/lib/languages/markdown"),
        import("highlight.js/lib/languages/ini"),
        import("highlight.js/lib/languages/dockerfile"),
      ])
      LANGUAGES.forEach((name, index) => core.registerLanguage(name, loaded[index].default))
      for (const [alias, target] of Object.entries(ALIASES)) core.registerAliases(alias, { languageName: target })
      return core
    })()
  }
  return loader
}

function languageOf(block: HTMLElement): string | null {
  const match = /(?:^|\s)language-([a-zA-Z0-9_+.#-]+)/.exec(block.className)
  if (!match) return null
  const raw = match[1].toLowerCase()
  return ALIASES[raw] || raw
}

const COPY_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 15V6a2 2 0 0 1 2-2h9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`
const CHECK_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = document.createElement("textarea")
    area.value = text
    area.style.position = "fixed"
    area.style.opacity = "0"
    document.body.appendChild(area)
    area.select()
    let ok = false
    try {
      ok = document.execCommand("copy")
    } catch {
      ok = false
    }
    area.remove()
    return ok
  }
}

function ensureCopyButton(pre: HTMLElement) {
  if (pre.dataset.tideCopy === "1") return
  pre.dataset.tideCopy = "1"
  const button = document.createElement("button")
  button.type = "button"
  button.className = "tide-code-copy"
  button.setAttribute("aria-label", "复制代码")
  button.title = "复制代码"
  button.innerHTML = COPY_ICON
  button.addEventListener("click", async () => {
    const code = pre.querySelector("code") || pre
    const ok = await copyText(code.textContent || "")
    if (!ok) return
    button.classList.add("is-copied")
    button.setAttribute("aria-label", "已复制")
    button.title = "已复制"
    button.innerHTML = CHECK_ICON
    window.setTimeout(() => {
      button.classList.remove("is-copied")
      button.setAttribute("aria-label", "复制代码")
      button.title = "复制代码"
      button.innerHTML = COPY_ICON
    }, 1600)
  })
  pre.appendChild(button)
}

export async function highlightWithin(root: HTMLElement | null) {
  if (!root) return
  const blocks = Array.from(root.querySelectorAll<HTMLElement>("pre > code"))
  if (blocks.length === 0) return
  blocks.forEach((block) => {
    const pre = block.parentElement
    if (pre) ensureCopyButton(pre)
  })
  let highlighter: Highlighter
  try {
    highlighter = await loadHighlighter()
  } catch {
    return
  }
  for (const block of blocks) {
    if (block.dataset.highlighted === "yes") continue
    const language = languageOf(block)
    try {
      if (language && highlighter.getLanguage(language)) {
        highlighter.highlightElement(block)
      } else {
        block.dataset.highlighted = "yes"
      }
    } catch {
      /* ignore individual block failures */
    }
  }
}
