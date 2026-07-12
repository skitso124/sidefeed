import React, { useEffect, useRef, useState } from 'react'
import { Bell } from 'lucide-react'
import type { AppNotification } from '../services/firebase/notificationService'
import NotificationPanel from './NotificationPanel'
import UnreadBadge from './UnreadBadge'

export default function NotificationBell({
  unreadCount,
  notifications,
  loading,
  loadingMore,
  hasMore,
  error,
  onLoadMore,
  onMarkAllRead,
  onOpenNotification
}: {
  unreadCount: number
  notifications: AppNotification[]
  loading: boolean
  loadingMore: boolean
  hasMore: boolean
  error: string | null
  onLoadMore: () => void
  onMarkAllRead: () => void
  onOpenNotification: (notification: AppNotification) => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return

    const onMouseDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    const onEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }

    window.addEventListener('mousedown', onMouseDown)
    window.addEventListener('keydown', onEsc)
    return () => {
      window.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('keydown', onEsc)
    }
  }, [open])

  return (
    <div ref={rootRef} className="relative">
      <button
        onClick={() => setOpen(prev => !prev)}
        className="relative inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#0d1724] px-3 py-2 text-sm font-medium text-white transition hover:border-indigo-500 hover:bg-[#132031]"
      >
        <Bell size={16} />
        Alerts
        <UnreadBadge count={unreadCount} className="ml-1" />
      </button>

      <NotificationPanel
        open={open}
        unreadCount={unreadCount}
        notifications={notifications}
        loading={loading}
        loadingMore={loadingMore}
        hasMore={hasMore}
        error={error}
        onClose={() => setOpen(false)}
        onLoadMore={onLoadMore}
        onMarkAllRead={onMarkAllRead}
        onOpenNotification={notification => {
          onOpenNotification(notification)
          setOpen(false)
        }}
      />
    </div>
  )
}
