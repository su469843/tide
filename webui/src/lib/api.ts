export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

type Options = RequestInit & { json?: unknown }

export function isAbortError(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { name?: string }).name === "AbortError"
}

export async function api<T = any>(path: string, opts: Options = {}): Promise<T> {
  const { json, headers, signal, ...rest } = opts
  const isJSON = json !== undefined
  const method = rest.method || (isJSON ? "POST" : "GET")
  const res = await fetch("/api" + path, {
    credentials: "same-origin",
    cache: "no-store",
    ...rest,
    method,
    signal,
    headers: {
      ...(isJSON ? { "Content-Type": "application/json" } : {}),
      ...(headers || {}),
    },
    body: isJSON ? JSON.stringify(json) : rest.body,
  })
  let payload: any = null
  try {
    payload = await res.json()
  } catch {
    payload = { ok: false, error: "响应解析失败" }
  }
  if (!res.ok || payload?.ok === false) {
    throw new ApiError(payload?.error || `请求失败 (${res.status})`, res.status)
  }
  return payload.data as T
}
