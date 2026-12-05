const DB_NAME = "tide-music-cache"
const DB_VERSION = 1
const STORE = "tracks"
const KEY_PREFIX = "v1"
const TTL_MS = 7 * 24 * 60 * 60 * 1000
const MAX_ENTRY_BYTES = 32 * 1024 * 1024
const MAX_TOTAL_BYTES = 200 * 1024 * 1024

type MusicRecord = {
  key: string
  blob: Blob
  type: string
  size: number
  createdAt: number
  lastUsedAt: number
}

export type AudioFetchResult = {
  blob: Blob
  cacheable: boolean
}

let dbPromise: Promise<IDBDatabase | null> | null = null
let disabled = false
const liveObjectURLs = new Set<string>()

function cacheKey(platform: string, id: string, quality: string) {
  return `${KEY_PREFIX}:${platform}:${id}:${quality}`
}

function openDB(): Promise<IDBDatabase | null> {
  if (disabled || typeof indexedDB === "undefined") return Promise.resolve(null)
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve) => {
    let request: IDBOpenDBRequest
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION)
    } catch {
      disabled = true
      resolve(null)
      return
    }
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "key" })
        store.createIndex("lastUsedAt", "lastUsedAt")
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => {
      disabled = true
      resolve(null)
    }
    request.onblocked = () => resolve(null)
  })
  return dbPromise
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

async function evict(db: IDBDatabase): Promise<void> {
  const tx = db.transaction(STORE, "readonly")
  const index = tx.objectStore(STORE).index("lastUsedAt")
  const records: { key: string; size: number }[] = []
  let total = 0
  await new Promise<void>((resolve, reject) => {
    const cursor = index.openCursor()
    cursor.onsuccess = () => {
      const result = cursor.result
      if (!result) {
        resolve()
        return
      }
      const record = result.value as MusicRecord
      records.push({ key: record.key, size: record.size })
      total += record.size
      result.continue()
    }
    cursor.onerror = () => reject(cursor.error)
  })
  if (total <= MAX_TOTAL_BYTES) return
  const remove = db.transaction(STORE, "readwrite")
  const store = remove.objectStore(STORE)
  for (const record of records) {
    if (total <= MAX_TOTAL_BYTES) break
    store.delete(record.key)
    total -= record.size
  }
  await transactionDone(remove)
}

export async function getMusicCache(platform: string, id: string, quality: string): Promise<Blob | null> {
  const db = await openDB()
  if (!db) return null
  try {
    const key = cacheKey(platform, id, quality)
    const tx = db.transaction(STORE, "readonly")
    const record = (await requestResult(tx.objectStore(STORE).get(key))) as MusicRecord | undefined
    if (!record || !(record.blob instanceof Blob)) return null
    if (Date.now() - record.createdAt > TTL_MS) return null
    const blob = record.blob
    touch(db, key)
    return blob
  } catch {
    return null
  }
}

function touch(db: IDBDatabase, key: string) {
  try {
    const tx = db.transaction(STORE, "readwrite")
    const store = tx.objectStore(STORE)
    const request = store.get(key)
    request.onsuccess = () => {
      const record = request.result as MusicRecord | undefined
      if (!record) return
      record.lastUsedAt = Date.now()
      store.put(record)
    }
    void transactionDone(tx).catch(() => undefined)
  } catch {
    return
  }
}

export async function putMusicCache(platform: string, id: string, quality: string, blob: Blob): Promise<void> {
  if (blob.size <= 0 || blob.size > MAX_ENTRY_BYTES) return
  const db = await openDB()
  if (!db) return
  try {
    const now = Date.now()
    const record: MusicRecord = {
      key: cacheKey(platform, id, quality),
      blob,
      type: blob.type || "audio/mp4",
      size: blob.size,
      createdAt: now,
      lastUsedAt: now,
    }
    const tx = db.transaction(STORE, "readwrite")
    tx.objectStore(STORE).put(record)
    await transactionDone(tx)
    await evict(db)
  } catch {
    return
  }
}

async function readLimited(response: Response, maxBytes: number): Promise<Blob | null> {
  const length = Number(response.headers.get("content-length") || 0)
  if (length > maxBytes) {
    await response.body?.cancel().catch(() => undefined)
    return null
  }
  const type = response.headers.get("content-type") || "audio/mp4"
  if (!response.body) {
    const blob = await response.blob()
    return blob.size > 0 && blob.size <= maxBytes ? blob : null
  }
  const reader = response.body.getReader()
  const chunks: BlobPart[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined)
        return null
      }
      chunks.push(value)
    }
  } catch {
    return null
  }
  return new Blob(chunks, { type })
}

export async function fetchMusicAudio(url: string, timeoutMs = 15000): Promise<AudioFetchResult | null> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, {
      credentials: "same-origin",
      headers: { Accept: "audio/*,application/octet-stream" },
      signal: controller.signal,
    })
    if (!response.ok || response.status !== 200) return null
    const type = (response.headers.get("content-type") || "").toLowerCase()
    if (type && !type.startsWith("audio/") && !type.includes("mp4") && !type.includes("octet-stream")) {
      return null
    }
    const blob = await readLimited(response, MAX_ENTRY_BYTES)
    if (!blob) return null
    const cacheable = !/\bno-store\b/i.test(response.headers.get("cache-control") || "")
    return { blob, cacheable }
  } catch {
    return null
  } finally {
    window.clearTimeout(timer)
  }
}

export function createAudioObjectURL(blob: Blob): string {
  const url = URL.createObjectURL(blob)
  liveObjectURLs.add(url)
  return url
}

export function releaseAudioObjectURL(url: string) {
  if (!url) return
  if (liveObjectURLs.delete(url)) URL.revokeObjectURL(url)
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    liveObjectURLs.forEach((url) => URL.revokeObjectURL(url))
    liveObjectURLs.clear()
  })
}
