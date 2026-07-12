import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { listenToGroupReadStates, listenToUnreadNotifications, type AppNotification, type GroupReadState } from '../services/firebase/notificationService'

export function useUnreadCounts() {
  const { user } = useAuth()
  const [unreadNotifications, setUnreadNotifications] = useState<AppNotification[]>([])
  const [states, setStates] = useState<GroupReadState[]>([])

  useEffect(() => {
    if (!user?.uid) {
      setStates([])
      return
    }

    const unsubscribe = listenToGroupReadStates(user.uid, setStates)
    const unsubscribeUnread = listenToUnreadNotifications(user.uid, setUnreadNotifications)
    return () => {
      unsubscribe()
      unsubscribeUnread()
    }
  }, [user?.uid])

  const byGroupId = useMemo(() => {
    const map: Record<string, GroupReadState> = {}
    states.forEach(state => {
      map[state.groupId] = state
    })
    return map
  }, [states])

  const totals = useMemo(() => {
    return unreadNotifications.reduce((acc, notification) => {
      if (notification.category === 'chat') acc.chat += 1
      if (notification.category === 'sidefeed') acc.sidefeed += 1
      if (notification.category === 'sidenote') acc.sidenote += 1
      return acc
    }, { chat: 0, sidefeed: 0, sidenote: 0 })
  }, [unreadNotifications])

  const unreadByGroup = useMemo(() => {
    const map: Record<string, { chat: number; sidefeed: number; sidenote: number; latestChatPreview?: string; latestChatSenderName?: string; latestChatAt?: unknown }> = {}

    unreadNotifications.forEach(notification => {
      const groupId = notification.groupId
      const current = map[groupId] || { chat: 0, sidefeed: 0, sidenote: 0 }
      if (notification.category === 'chat') {
        current.chat += 1
        if (!current.latestChatAt) {
          current.latestChatAt = notification.createdAt
          current.latestChatPreview = notification.preview
          current.latestChatSenderName = notification.actorName
        }
      }
      if (notification.category === 'sidefeed') current.sidefeed += 1
      if (notification.category === 'sidenote') current.sidenote += 1
      map[groupId] = current
    })

    return map
  }, [unreadNotifications])

  return {
    unreadNotifications,
    states,
    byGroupId,
    unreadByGroup,
    totals
  }
}
