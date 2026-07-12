import React from 'react'
import { Bell, CheckCheck } from 'lucide-react'
import type { AppNotification } from '../services/firebase/notificationService'
import UnreadBadge from './UnreadBadge'

function relativeTime(value: unknown) {
  const toDate = (input: unknown) => {
    if (!input) return null
    if (typeof input === 'object' && input !== null && 'toDate' in input && typeof (input as { toDate?: () => Date }).toDate === 'function') {
      return (input as { toDate: () => Date }).toDate()
    }
    if (typeof input === 'string') {
      const parsed = Date.parse(input)
      return Number.isNaN(parsed) ? null : new Date(parsed)
    }
    return null
  }

  const date = toDate(value)
  if (!date) return 'Just now'
  const diffMs = Date.now() - date.getTime()
  const diffMin = Math.floor(diffMs / 60000)
  if (diffMin < 1) return 'Just now'
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHours = Math.floor(diffMin / 60)
  if (diffHours < 24) return `${diffHours}h ago`
  const diffDays = Math.floor(diffHours / 24)
  return `${diffDays}d ago`
}

export default function NotificationPanel({
  open,
  unreadCount,
  notifications,
  loading,
  loadingMore,
  hasMore,
  error,
  onClose,
  onLoadMore,
  onMarkAllRead,
  onOpenNotification
}: {
  open: boolean
  unreadCount: number
  notifications: AppNotification[]
  loading: boolean
  loadingMore: boolean
  hasMore: boolean
  error: string | null
  onClose: () => void
  onLoadMore: () => void
  onMarkAllRead: () => void
  onOpenNotification: (notification: AppNotification) => void
}) {
  if (!open) return null

  return (
    <div className="absolute right-0 top-full z-50 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-700 bg-[#0b111b] shadow-2xl shadow-black/40">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <Bell size={15} className="text-slate-300" />
          <div className="text-sm font-semibold">Notifications</div>
          <UnreadBadge count={unreadCount} />
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onMarkAllRead} className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-xs hover:bg-slate-700">
            <CheckCheck size={13} />
            Mark all as read
          </button>
          <button onClick={onClose} className="text-xs text-slate-400 hover:text-slate-200">Close</button>
        </div>
      </div>

      {error && <div className="border-b border-red-800 bg-red-900/20 px-4 py-2 text-xs text-red-200">{error}</div>}

      <div className="max-h-[28rem] overflow-auto">
        {loading && <div className="px-4 py-4 text-sm text-slate-400">Loading notifications...</div>}
        {!loading && notifications.length === 0 && <div className="px-4 py-6 text-center text-sm text-slate-400">No notifications yet.</div>}

        {notifications.map(notification => {
          const unread = !notification.isRead
          return (
            <button
              key={notification.id}
              onClick={() => onOpenNotification(notification)}
              className={`w-full border-b border-slate-800 px-4 py-3 text-left transition hover:bg-slate-900/60 ${unread ? 'bg-indigo-500/10' : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-slate-100">{notification.actorName}</div>
                  <div className="mt-0.5 line-clamp-2 text-xs text-slate-300">{notification.preview}</div>
                  <div className="mt-1 text-[11px] text-slate-500">{notification.groupName || 'Group'} · {relativeTime(notification.createdAt)}</div>
                </div>
                {unread && <span className="mt-1 h-2.5 w-2.5 rounded-full bg-indigo-400" />}
              </div>
            </button>
          )
        })}
      </div>

      <div className="border-t border-slate-800 px-4 py-2">
        <button
          onClick={onLoadMore}
          disabled={!hasMore || loadingMore}
          className="w-full rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loadingMore ? 'Loading...' : hasMore ? 'Load more' : 'No more notifications'}
        </button>
      </div>
    </div>
  )
}
