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
  username?: string
  email?: string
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
  points?: number
  createdAt: string
  lastSeenAt: string
}

export interface Category {
  id: number
  slug: string
  name: string
  description: string
  color: string
  icon?: string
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
  visibility?: "public" | "login" | "reply"
  gated?: boolean
  gatedReason?: string
  pinned: boolean
  pinScope: "none" | "category" | "global"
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
  parentId?: number
  replyToId?: number
  replyTo?: User
  likeCount: number
  createdAt: string
  user?: User
  topic?: Topic
}

export interface ThemeSettings {
  fabItems: string[]
  fabLayout: "vertical" | "horizontal"
  feedImages: "none" | "right"
  darkTransition: boolean
  externalLink: boolean
  logo: string
  icon: string
  headerCode?: string
  footerCode?: string
}

export interface UploadLimits {
  maxMb: number
  types: string[]
}

export interface UploadSettings {
  global: UploadLimits
  post: UploadLimits
  reply: UploadLimits
  postInherit: boolean
  replyInherit: boolean
}

export interface ActiveTheme {
  id: string
  name: string
  description: string
  light: Record<string, string>
  dark: Record<string, string>
  config: { radius?: string }
}

export interface ThemeDefinition extends Omit<ActiveTheme, "config"> {
  defaults: { radius?: string }
}

export interface ThemeCatalogResponse {
  items: ThemeDefinition[]
  activeId: string
  configs: Record<string, { radius?: string }>
}

export interface PluginNavigation {
  pluginId: string
  label: string
  path: string
  icon?: string
}

export interface OfficialApp {
  id: string
  name: string
  version: string
  description: string
  official: boolean
  enabled: boolean
  defaults: Record<string, unknown>
  navigation?: PluginNavigation
}

export interface UpdateInfo {
  currentVersion: string
  latestVersion: string
  releaseUrl: string
  notes: string
  publishedAt: string
  updateAvailable: boolean
}

export interface SiteSEO {
  title: string
  description: string
  keywords: string
  image: string
  twitter: string
  noindex: boolean
}

export interface AutoCheckinResult {
  checkedIn: boolean
  duplicate?: boolean
  streak: number
  todayPoints: number
  awarded?: { title: string; reward: number }[]
}

export interface SiteInfo {
  installed: boolean
  name: string
  tagline: string
  domain?: string
  avatarMode?: "cartoon" | "custom" | "gravatar" | "qq"
  registrationOpen: boolean
  version: string
  permalink?: string
  theme?: ThemeSettings
  activeTheme?: ActiveTheme
  pluginNav?: PluginNavigation[]
  uploads?: UploadSettings
  security?: { enabled: boolean; login: boolean; register: boolean; topic?: boolean; post?: boolean }
  seo?: SiteSEO
  links?: FriendLink[]
  content?: { visibility: "public" | "login" | "reply" }
  stats: { users: number; topics: number; posts: number; categories: number }
}

export interface FriendLink {
  id: number
  name: string
  url: string
  description: string
  position: number
  enabled: boolean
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
  type: "reply" | "post_reply" | "topic_like" | "post_like" | "mention" | string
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
