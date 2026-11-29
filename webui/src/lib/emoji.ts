import { api } from "@/lib/api"
import type { EmojiPack } from "@/lib/types"

let cache: EmojiPack[] | null = null
let pending: Promise<EmojiPack[]> | null = null

export function loadEmojiPacks(force = false): Promise<EmojiPack[]> {
  if (cache && !force) return Promise.resolve(cache)
  if (pending && !force) return pending
  pending = api<{ packs: EmojiPack[] }>("/emoji")
    .then((d) => {
      cache = (d.packs || []).filter((p) => p.enabled && (p.items || []).length > 0)
      return cache
    })
    .catch(() => {
      cache = []
      return cache
    })
    .finally(() => {
      pending = null
    })
  return pending
}

export function clearEmojiCache() {
  cache = null
}
