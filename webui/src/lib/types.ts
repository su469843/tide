export interface UserGroup {
  id: number
  slug: string
  name: string
  description: string
  color: string
  isDefault: boolean
  position: number
  userCount: number
  permissions: string[]
  createdAt: string
}

export interface User {
  id: number
  nickname: string
  role: "admin" | "member"
  groupId: number
  group?: UserGroup
  permissions?: string[]
  avatar: string
  bio: string
  status: string
  topicCount: number
  postCount: number
  createdAt: string
  lastSeenAt: string
}

export interface Category {
  id: number
  slug: string
  name: string
  description: string
  color: string
  position: number
  topicCount: number
}

export interface Tag {
  id: number
  name: string
  slug: string
  topicCount?: number
}

export interface Topic {
  id: number
  categoryId: number
  userId: number
  title: string
  rawBody: string
  bodyHtml: string
  cover?: string
  pinned: boolean
  locked: boolean
  views: number
  replyCount: number
  likeCount: number
  lastPostAt: string
  lastPostUserId: number
  createdAt: string
  updatedAt: string
  category?: Category
  user?: User
  tags?: Tag[]
}

export interface Post {
  id: number
  topicId: number
  userId: number
  rawBody: string
  bodyHtml: string
  floor: number
  likeCount: number
  createdAt: string
  user?: User
}

export interface ThemeSettings {
  fabItems: string[]
  fabLayout: "vertical" | "horizontal"
  feedImages: "none" | "right"
  darkTransition: boolean
}

export interface SiteInfo {
  installed: boolean
  name: string
  tagline: string
  domain?: string
  avatarMode?: "cartoon" | "custom" | "gravatar" | "qq"
  registrationOpen: boolean
  version: string
  theme?: ThemeSettings
  stats: { users: number; topics: number; posts: number; categories: number }
}

export interface Paged<T> {
  items: T[]
  total: number
  page?: number
  size?: number
}

export interface Notification {
  id: number
  actorId: number
  type: "reply" | "topic_like" | "post_like" | "mention" | string
  topicId: number
  postId: number
  read: boolean
  createdAt: string
  actor?: User
  topic?: Topic
}

export interface Report {
  id: number
  reporterId: number
  targetType: "topic" | "post"
  targetId: number
  reason: string
  status: "open" | "resolved" | "dismissed"
  createdAt: string
  reporter?: User
}

export interface AuditLog {
  id: number
  actorId: number
  action: string
  targetType: string
  targetId: number
  detail: string
  createdAt: string
  actor?: User
}

export interface EmojiItem {
  id: number
  packId: number
  code: string
  name: string
  src: string
  position: number
  enabled: boolean
  createdAt: string
}

export interface EmojiPack {
  id: number
  slug: string
  name: string
  position: number
  enabled: boolean
  itemCount?: number
  createdAt: string
  items?: EmojiItem[]
}
