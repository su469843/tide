let permalinkMode = "default"

export function setPermalinkMode(mode?: string | null) {
  permalinkMode = mode || "default"
}

export function permalinkModeValue() {
  return permalinkMode
}

export function topicPath(id: number | string) {
  const n = String(id)
  switch (permalinkMode) {
    case "archives":
      return `/archives/${n}.html`
    case "thread":
      return `/thread-${n}.html`
    case "topic":
      return `/topic/${n}`
    default:
      return `/t/${n}`
  }
}

export function topicHashPath(id: number | string, postId?: number | null) {
  return topicPath(id) + (postId ? `#p${postId}` : "")
}
