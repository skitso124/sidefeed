import { useEffect, useMemo, useRef, useState } from 'react'
import type { QueryDocumentSnapshot } from 'firebase/firestore'
import { useAuth } from '../context/AuthContext'
import {
  getDefaultNotificationPreferences,
  listenToNotificationPreferences,
  listenToNotificationsPage,
  listenToUnreadNotificationsCount,
  loadMoreNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  saveNotificationPreferences,
  type AppNotification,
  type NotificationPreferences
} from '../services/firebase/notificationService'

const PAGE_SIZE = 25

export function useNotifications() {
  const { user } = useAuth()
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [prefs, setPrefs] = useState<NotificationPreferences>(getDefaultNotificationPreferences())
  const [hasMore, setHasMore] = useState(true)
  const cursorRef = useRef<QueryDocumentSnapshot | null>(null)

  useEffect(() => {
    if (!user?.uid) {
      setNotifications([])
      setUnreadCount(0)
      setLoading(false)
      setHasMore(true)
      cursorRef.current = null
      return
    }

    setLoading(true)
    const unsubUnread = listenToUnreadNotificationsCount(user.uid, count => {
      setUnreadCount(count)
    })

    const unsubPage = listenToNotificationsPage(user.uid, PAGE_SIZE, (page, cursor) => {
      setNotifications(page)
      cursorRef.current = cursor
      setHasMore(Boolean(cursor) && page.length >= PAGE_SIZE)
      setLoading(false)
      setError(null)
    })

    const unsubPrefs = listenToNotificationPreferences(user.uid, setPrefs)

    return () => {
      unsubUnread()
      unsubPage()
      unsubPrefs()
    }
  }, [user?.uid])

  const groupedUnreadByCategory = useMemo(() => {
    return notifications.reduce((acc, item) => {
      if (item.isRead) return acc
      acc[item.category] = (acc[item.category] || 0) + 1
      return acc
    }, { chat: 0, sidefeed: 0, sidenote: 0 } as Record<'chat' | 'sidefeed' | 'sidenote', number>)
  }, [notifications])

  const markOneAsRead = async (notificationId: string) => {
    try {
      await markNotificationAsRead(notificationId)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark notification as read.')
    }
  }

  const markEverythingAsRead = async () => {
    try {
      await markAllNotificationsAsRead()
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark notifications as read.')
    }
  }

  const loadMore = async () => {
    if (!user?.uid || !hasMore || loadingMore) return
    if (!cursorRef.current) {
      setHasMore(false)
      return
    }

    setLoadingMore(true)
    try {
      const next = await loadMoreNotifications(user.uid, PAGE_SIZE, cursorRef.current)
      if (next.notifications.length === 0) {
        setHasMore(false)
      } else {
        setNotifications(prev => {
          const seen = new Set(prev.map(item => item.id))
          const merged = [...prev]
          next.notifications.forEach(item => {
            if (!seen.has(item.id)) merged.push(item)
          })
          return merged
        })
        cursorRef.current = next.cursor
        setHasMore(Boolean(next.cursor) && next.notifications.length >= PAGE_SIZE)
      }
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load more notifications.')
    } finally {
      setLoadingMore(false)
    }
  }

  const updatePreferences = async (patch: Partial<NotificationPreferences>) => {
    try {
      await saveNotificationPreferences(patch)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save notification preferences.')
    }
  }

  return {
    notifications,
    unreadCount,
    groupedUnreadByCategory,
    prefs,
    loading,
    loadingMore,
    hasMore,
    error,
    markOneAsRead,
    markEverythingAsRead,
    loadMore,
    updatePreferences
  }
}
