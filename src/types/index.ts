export type ID = string | number

export type MediaAttachment = {
  type: 'image' | 'video'
  url: string
  thumbUrl?: string
  imagePath?: string
  imageWidth?: number
  imageHeight?: number
  imageMimeType?: string
}

export type User = {
  id: ID
  name: string
  username?: string
  email?: string
  avatarUrl?: string
  role?: 'owner' | 'admin' | 'member'
  status?: 'online' | 'offline' | 'Online' | 'Away'
  lastSeen?: string
}

export type FriendRequestStatus = 'pending' | 'accepted' | 'rejected'

export type GroupRole = 'owner' | 'admin' | 'member'

export type ChatMessage = {
  id: ID
  groupId: string
  author: string
  text: string
  time?: string
  sideNoteId?: ID
  media?: MediaAttachment[]
  feedPostId?: ID
}

export type FeedComment = {
  id: ID
  author: string
  text: string
  time?: string
}

export type FeedPost = {
  id: ID
  groupId: string
  author: string
  time?: string
  title: string
  body: string
  image?: string
  video?: string
  media?: MediaAttachment[]
  likes: number
  pinned?: boolean
  pinnedBy?: string
  comments: FeedComment[]
}

export type SideNoteComment = {
  id: ID
  author: string
  authorId?: string
  text: string
  time?: string
}

export type SideNote = {
  id: ID
  groupId: string
  title: string
  body?: string
  createdBy: string
  originalMessage?: string
  sourceMessageText?: string
  sourceMessageAuthor?: string
  sourceMessageId?: ID
  status: 'Open' | 'Resolved' | 'Pinned'
  pinned?: boolean
  resolved?: boolean
  isResolved?: boolean
  comments: SideNoteComment[]
  time?: string
  media?: MediaAttachment[]
}

export type Group = {
  id: string
  name: string
  description: string
  image?: string
  imageUrl?: string
  imagePath?: string
  imageWidth?: number
  imageHeight?: number
  imageMimeType?: string
  ownerId: string
  adminId?: string
  memberIds: string[]
  adminIds?: string[]
  inviteCode?: string
  createdAt: string
  settings?: {
    allowDirectJoin?: boolean
    requireAdminApproval?: boolean
  }
}
