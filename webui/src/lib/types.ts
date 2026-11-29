export interface User {
  id: number
  nickname: string
  role: "admin" | "member"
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

export interface Topic {
  id: number
  categoryId: number
  userId: number
  title: string
  rawBody: string
  bodyHtml: string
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

export interface SiteInfo {
  installed: boolean
  name: string
  tagline: string
  registrationOpen: boolean
  version: string
  stats: { users: number; topics: number; posts: number; categories: number }
}

export interface Paged<T> {
  items: T[]
  total: number
  page?: number
  size?: number
}
