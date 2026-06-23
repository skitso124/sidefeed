import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { AppSettings } from '../types/settings'

const SETTINGS_STORAGE_KEY = 'sidefeed-settings'

const defaultSettings: AppSettings = {
  profile: {
    displayName: 'Shi',
    username: 'shi',
    bio: 'Building memories with my circle.',
    avatarUrl: ''
  },
  notifications: {
    newComments: true,
    newLikes: true,
    newSideNotes: true,
    newGroupPosts: true,
    mentions: true,
    pushNotifications: false,
    quietHours: '22:00 - 07:00'
  },
  privacy: {
    privateProfile: true,
    showOnlineStatus: true,
    readReceipts: true,
    allowDirectMessages: true,
    blockedUsers: ['spam_account_1', 'bot_guy']
  },
  appearance: {
    mode: 'dark',
    compactFeed: false,
    accentColor: '#7c3aed'
  },
  feed: {
    pinnedFirst: true,
    showSideNotesInFeed: false,
    autoPlayVideos: true,
    sortBy: 'recent'
  },
  mediaStorage: {
    uploadQuality: 'high',
    autoDownloadMedia: true,
    storageUsedMb: 284
  },
  sideNotes: {
    autoArchiveCompleted: false,
    enableReminders: true,
    defaultReminderDuration: '24h',
    showResolvedSideNotes: true
  },
  security: {
    twoFactorEnabled: false,
    activeSessions: ['Chrome on Windows · Now', 'iPhone Safari · 2h ago']
  },
  about: {
    appVersion: 'v1.4.2',
    termsUrl: '#terms',
    privacyUrl: '#privacy',
    supportEmail: 'support@sidefeed.app',
    feedbackEmail: 'feedback@sidefeed.app'
  }
}

type SettingsContextValue = {
  settings: AppSettings
  updateSettings: (updater: (prev: AppSettings) => AppSettings) => void
  resetAllSettings: () => void
}

const SettingsContext = createContext<SettingsContextValue | undefined>(undefined)

function loadSettings(): AppSettings {
  if (typeof window === 'undefined') return defaultSettings
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (!raw) return defaultSettings
    return { ...defaultSettings, ...JSON.parse(raw) } as AppSettings
  } catch {
    return defaultSettings
  }
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings())

  useEffect(() => {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
  }, [settings])

  useEffect(() => {
    document.documentElement.style.setProperty('--accent', settings.appearance.accentColor)
    document.documentElement.dataset.themeMode = settings.appearance.mode
  }, [settings.appearance.accentColor, settings.appearance.mode])

  const value = useMemo(() => ({
    settings,
    updateSettings: (updater: (prev: AppSettings) => AppSettings) => setSettings(prev => updater(prev)),
    resetAllSettings: () => setSettings(defaultSettings)
  }), [settings])

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings() {
  const context = useContext(SettingsContext)
  if (!context) {
    throw new Error('useSettings must be used within SettingsProvider')
  }
  return context
}
