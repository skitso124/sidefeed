export interface ProfileSettings {
  avatarUrl?: string
  displayName: string
  username: string
  bio: string
}

export interface NotificationSettings {
  newComments: boolean
  newLikes: boolean
  newSideNotes: boolean
  newGroupPosts: boolean
  mentions: boolean
  pushNotifications: boolean
  quietHours: string
}

export interface PrivacySettings {
  privateProfile: boolean
  showOnlineStatus: boolean
  readReceipts: boolean
  allowDirectMessages: boolean
  blockedUsers: string[]
}

export type AppearanceMode = 'dark' | 'light' | 'system'

export interface AppearanceSettings {
  mode: AppearanceMode
  compactFeed: boolean
  accentColor: string
}

export type FeedSort = 'recent' | 'popular' | 'pinned'

export interface FeedPreferenceSettings {
  pinnedFirst: boolean
  showSideNotesInFeed: boolean
  autoPlayVideos: boolean
  sortBy: FeedSort
}

export type UploadQuality = 'original' | 'high' | 'medium' | 'low'

export interface MediaStorageSettings {
  uploadQuality: UploadQuality
  autoDownloadMedia: boolean
  storageUsedMb: number
}

export interface SideNoteSettings {
  autoArchiveCompleted: boolean
  enableReminders: boolean
  defaultReminderDuration: string
  showResolvedSideNotes: boolean
}

export interface SecuritySettings {
  twoFactorEnabled: boolean
  activeSessions: string[]
}

export interface AboutSettings {
  appVersion: string
  termsUrl: string
  privacyUrl: string
  supportEmail: string
  feedbackEmail: string
}

export interface AppSettings {
  profile: ProfileSettings
  notifications: NotificationSettings
  privacy: PrivacySettings
  appearance: AppearanceSettings
  feed: FeedPreferenceSettings
  mediaStorage: MediaStorageSettings
  sideNotes: SideNoteSettings
  security: SecuritySettings
  about: AboutSettings
}
