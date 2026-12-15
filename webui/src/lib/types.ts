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
  emailNotify?: boolean
  topicCount: number
  postCount: number
  points?: number
  coins?: number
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
  payCoins?: number
  unlocked?: boolean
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
  poll?: Poll
}

export interface PollOption {
  id: number
  text: string
  votes: number
}

export interface Poll {
  id: number
  topicId: number
  question: string
  multiple: boolean
  closesAt?: string
  options: PollOption[]
  totalVotes: number
  myVotes?: number[]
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
  feedImages: "none" | "right" | "aura"
  feedDensity: "compact" | "standard" | "relaxed" | "aura"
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
  source?: "builtin" | "external"
  version?: string
  author?: string
  light: Record<string, string>
  dark: Record<string, string>
  css?: string
  clientUrl?: string
  config: Record<string, string | number | boolean | undefined>
}

export interface ThemeSetting {
  key: string
  label: string
  type: "number" | "select" | "switch" | "color" | "text" | "categories"
  default: string | number | boolean
  min?: number
  max?: number
  options?: { value: string; label: string }[]
  help?: string
  group?: string
}

export interface ThemeDefinition extends Omit<ActiveTheme, "config" | "css"> {
  defaults: { radius?: string } & Record<string, string | number | boolean | undefined>
  settings?: ThemeSetting[]
  /** 主题包自带的预览图地址，没有则前端回退到色块缩略图。 */
  previewUrl?: string
}

export interface ThemeCatalogResponse {
  items: ThemeDefinition[]
  activeId: string
  configs: Record<string, Record<string, string | number | boolean | undefined>>
  errors?: string[]
}

export interface PluginNavigation {
  pluginId: string
  label: string
  path: string
  icon?: string
  slot?: "header" | "quick" | "more" | "home" | "none"
}

export interface OfficialApp {
  id: string
  name: string
  version: string
  description: string
  official: boolean
  runtime?: boolean
  system?: boolean
  enabled: boolean
  defaults: Record<string, unknown>
  navigation?: PluginNavigation
}

export interface PluginInspectManifest {
  id: string
  name: string
  version: string
  description?: string
  permissions: string[]
  limits?: {
    timeoutMs?: number
    maxRequestBytes?: number
    maxResponseBytes?: number
    concurrency?: number
  }
}

export interface PluginInspect {
  sha256: string
  manifest: PluginInspectManifest
  warnings: string[]
}

export interface PluginBackup {
  name: string
  version: string
  createdAt: string
}

export interface PluginLogEntry {
  at: string
  pluginId: string
  kind: "route" | "hook" | string
  name: string
  status: number
  durationMs: number
  error?: string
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

export interface TwoFactorStatus {
  enabled: boolean
}

export interface TwoFactorSetup {
  secret: string
  otpauthUrl: string
  account: string
}

export interface TwoFactorEnableResult {
  enabled: boolean
  recoveryCodes: string[]
}

export interface TwoFactorChallenge {
  twoFactorRequired: true
  challenge: string
  expiresIn: number
}

export interface LoginSession {
  id: string
  current: boolean
  ip: string
  userAgent: string
  createdAt: string
  expiresAt: string
}

export interface PluginPanel {
  pluginId: string
  label: string
}

export interface SiteInfo {
  installed: boolean
  name: string
  tagline: string
  domain?: string
  avatarMode?: "cartoon" | "custom" | "gravatar" | "qq"
  registrationOpen: boolean
  emailAuth?: { registrationVerification: boolean; passwordReset: boolean }
  version: string
  permalink?: string
  theme?: ThemeSettings
  activeTheme?: ActiveTheme
  pluginNav?: PluginNavigation[]
  pluginQuick?: PluginNavigation[]
  pluginMore?: PluginNavigation[]
  pluginHome?: PluginNavigation[]
  profilePanels?: PluginPanel[]
  plugins?: string[]
  uploads?: UploadSettings
  security?: { enabled: boolean; login: boolean; register: boolean; topic?: boolean; post?: boolean }
  seo?: SiteSEO
  links?: FriendLink[]
  content?: { visibility: "public" | "login" | "reply" }
  coinName?: string
  paywall?: { enabled: boolean }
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
  topicId?: number
  postId: number
  title?: string
  body?: string
  target?: string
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
  actorId?: number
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

export interface AppCenterViewer {
  id: number
  nickname: string
  developerStatus?: string
  canManage: boolean
  canReview: boolean
  canPublish: boolean
}

export interface AppCenterRuntime {
  compiled: boolean
  jsPlugins: boolean
  pluginFormat: "zip"
}

export interface AppCenterMeta {
  edition?: "client" | "hub"
  mode: "client" | "hub"
  hubUrl: string
  hub: boolean
  viewer?: AppCenterViewer | null
  categories: string[]
  runtime?: AppCenterRuntime
}

export interface AppCenterCatalogItem {
  slug: string
  kind: "plugin" | "theme"
  name: string
  summary: string
  description?: string
  homepage?: string
  repoUrl?: string
  license?: string
  ownerName: string
  channel?: "stable" | "beta"
  latestVersion: string
  latestBetaVersion?: string
  minTideVersion?: string
  maxTideVersion?: string
  downloadUrl: string
  sha256: string
  downloads: number
  featured: boolean
  publishedAt?: string
  compiled?: boolean
  installed?: boolean
  installable?: boolean
  configurable?: boolean
  runtime?: string
  localVersion?: string
  updateAvailable?: boolean
}

export interface AppCenterVersion {
  version: string
  channel?: "stable" | "beta"
  minTideVersion?: string
  maxTideVersion?: string
  downloadUrl: string
  sha256: string
  changelog: string
  publishedAt?: string
}

export interface AppCenterCatalog {
  items: AppCenterCatalogItem[]
  total: number
  page: number
  size: number
  mode: "client" | "hub"
  hubUrl: string
}

export interface AppCenterAppDetail {
  slug: string
  kind: "plugin" | "theme"
  name: string
  summary: string
  description: string
  descriptionHtml?: string
  homepage?: string
  repoUrl?: string
  license?: string
  ownerName: string
  latestVersion?: string
  latestBetaVersion?: string
  minTideVersion?: string
  maxTideVersion?: string
  latestDownloadUrl?: string
  latestBetaDownloadUrl?: string
  downloads: number
  featured: boolean
  publishedAt?: string
  versions: AppCenterVersion[]
  compiled?: boolean
  installed?: boolean
  installable?: boolean
  configurable?: boolean
  runtime?: string
  localVersion?: string
  updateAvailable?: boolean
}

export interface AppCenterDeveloper {
  id: number
  userId: number
  displayName: string
  realName: string
  contact: string
  experience: string
  portfolio: string
  status: "pending" | "approved" | "rejected" | "revoked"
  reviewNote: string
  reviewedAt?: string
  createdAt: string
  updatedAt: string
  user?: User
}

export interface AppCenterAppVersionRecord {
  id: number
  appId: number
  version: string
  minTideVersion?: string
  maxTideVersion?: string
  downloadUrl: string
  sha256: string
  changelog: string
  status: "pending" | "published" | "rejected" | "archived"
  reviewNote: string
  reviewedAt?: string
  publishedAt?: string
  createdAt: string
}

export interface AppCenterAppRecord {
  id: number
  ownerId: number
  slug: string
  kind: "plugin" | "theme"
  name: string
  summary: string
  description: string
  homepage?: string
  repoUrl?: string
  license: string
  status: "draft" | "pending" | "published" | "rejected" | "archived"
  featured: boolean
  downloads: number
  reviewNote: string
  reviewedAt?: string
  publishedAt?: string
  createdAt: string
  updatedAt: string
  owner?: User
  versions?: AppCenterAppVersionRecord[]
}

export interface AppCenterSettings {
  mode: "client" | "hub"
  hubUrl: string
  cacheMinutes: number
}

export interface AppCenterOverview {
  mode: string
  hubUrl: string
  pendingDevelopers: number
  pendingApps: number
  pendingVersions: number
  publishedApps: number
  downloads: number
}


export interface ChatMessage {
  id: number
  userId: number
  body: string
  replyToId?: number
  createdAt: string
  user?: User
  replyTo?: ChatMessage
}

export interface DirectMessage {
  id: number
  fromId: number
  toId: number
  body: string
  readAt?: string | null
  createdAt: string
  from?: User
  to?: User
}

export interface DirectThread {
  user: User
  lastMessage: DirectMessage
  unread: number
}

export interface CoinLedgerEntry {
  id: number
  userId: number
  delta: number
  balance: number
  reason: string
  createdAt: string
}

export interface WalletData {
  points: number
  coins: number
  rate: number
  ledger: CoinLedgerEntry[]
  stats: { sentPackets: number; receivedPackets: number }
}

export interface RedPacketClaim {
  id: number
  packetId: number
  userId: number
  coins: number
  createdAt: string
  user?: User
}

export interface RedPacket {
  id: number
  topicId: number
  senderId: number
  total: number
  count: number
  remaining: number
  remainingCount: number
  message: string
  replyRequired?: boolean
  expiresAt: string
  createdAt: string
  sender?: User
  claims?: RedPacketClaim[]
  topic?: Topic
}

export interface Tip {
  id: number
  topicId: number
  fromId: number
  toId: number
  coins: number
  message: string
  createdAt: string
  from?: User
  to?: User
}

export interface BackupFileInfo {
  name: string
  size: number
  sha256: string
}

export interface BackupManifest {
  name: string
  version: string
  createdAt: string
  database: BackupFileInfo
  uploads: BackupFileInfo
  uploadsIncluded: boolean
  uploadFiles: number
  tables?: number
}

export interface BackupEntry {
  name: string
  createdAt: string
  size: number
  uploadsIncluded: boolean
  version: string
}

export interface BackupSchedule {
  enabled: boolean
  intervalHours: number
  keep: number
  lastAt?: string | null
  nextAt?: string | null
}

export interface MailLog {
  id: number
  userId?: number
  to: string
  kind: string
  subject: string
  status: "sent" | "failed"
  error?: string
  createdAt: string
}

export interface MailLogStats {
  sent: number
  failed: number
  today: number
}

export type PluginPageBlock =
  | { type: "heading"; text: string }
  | { type: "text"; text: string }
  | { type: "notice"; text: string; tone?: "info" | "warn" }
  | { type: "stats"; items: { label: string; value: string | number; hint?: string }[] }
  | { type: "progress"; label: string; value: number; max: number; caption?: string }
  | { type: "list"; items: { title: string; subtitle?: string; value?: string; href?: string }[] }
  | { type: "table"; columns: string[]; rows: (string | number)[][] }
  | { type: "actions"; items: { label: string; href: string; variant?: "default" | "outline" }[] }
  | { type: "image"; src: string; alt?: string; href?: string; caption?: string }
  | { type: "markdown"; text: string; html?: string }

export interface PluginPage {
  title: string
  description?: string
  blocks: PluginPageBlock[]
}
