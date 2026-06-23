import React, { useMemo, useState } from 'react'
import { Check, Search, UserPlus, X, UserMinus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { presenceLabel, useFriends } from '../context/FriendsContext'

export default function FriendsView() {
  const { user } = useAuth()
  const {
    users,
    friends,
    friendIds,
    pendingReceived,
    pendingSent,
    loading,
    sendFriendRequest,
    respondToRequest,
    removeFriend,
    getUserById
  } = useFriends()

  const [query, setQuery] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const normalizedQuery = query.trim().toLowerCase().replace(/^@/, '')

  const searchableUsers = useMemo(() => {
    if (!user) return []
    return users.filter(candidate => {
      const id = String(candidate.id)
      if (id === user.uid) return false

      const inRelationship = friendIds.includes(id)
      const hasOutgoing = pendingSent.some(req => req.receiverId === id && req.status === 'pending')
      const hasIncoming = pendingReceived.some(req => req.senderId === id && req.status === 'pending')

      const blockedByExisting = inRelationship || hasOutgoing || hasIncoming
      if (blockedByExisting) return false

      if (!normalizedQuery) return true
      return (
        candidate.name.toLowerCase().includes(normalizedQuery) ||
        (candidate.username || '').toLowerCase().includes(normalizedQuery) ||
        (candidate.email || '').toLowerCase().includes(normalizedQuery)
      )
    })
  }, [users, user, friendIds, pendingSent, pendingReceived, normalizedQuery])

  const filteredFriends = useMemo(() => {
    if (!normalizedQuery) return friends
    return friends.filter(friend => (
      friend.name.toLowerCase().includes(normalizedQuery) ||
      (friend.username || '').toLowerCase().includes(normalizedQuery) ||
      (friend.email || '').toLowerCase().includes(normalizedQuery)
    ))
  }, [friends, normalizedQuery])

  const flashMessage = (next: string) => {
    setMessage(next)
    window.setTimeout(() => setMessage(null), 1800)
  }

  const onSendRequest = async (targetId: string) => {
    setBusyId(targetId)
    try {
      const result = await sendFriendRequest(targetId)
      flashMessage(result.message)
    } catch (error) {
      flashMessage(error instanceof Error ? error.message : 'Failed to send request.')
    } finally {
      setBusyId(null)
    }
  }

  const onRespond = async (requestId: string, status: 'accepted' | 'rejected') => {
    setBusyId(requestId)
    try {
      await respondToRequest(requestId, status)
      flashMessage(status === 'accepted' ? 'Friend request accepted.' : 'Friend request rejected.')
    } catch (error) {
      flashMessage(error instanceof Error ? error.message : 'Failed to update request.')
    } finally {
      setBusyId(null)
    }
  }

  const onRemoveFriend = async (friendId: string) => {
    setBusyId(friendId)
    try {
      await removeFriend(friendId)
      flashMessage('Friend removed.')
    } catch (error) {
      flashMessage(error instanceof Error ? error.message : 'Failed to remove friend.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section>
      <header className="mb-6">
        <h2 className="text-3xl font-bold">Friends</h2>
        <p className="text-sm text-slate-400">Find users, manage requests, and invite your friends to groups.</p>
      </header>

      <div className="card mb-6">
        <label className="mb-2 block text-sm text-slate-400">Search users by username, display name, or email</label>
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search users"
            className="w-full rounded-lg border border-slate-700 bg-[#0a1119] py-2 pl-9 pr-3"
          />
        </div>
        {message && <div className="mt-2 text-sm text-slate-300">{message}</div>}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="card xl:col-span-1">
          <h3 className="mb-3 text-lg font-semibold">Search Users</h3>
          <div className="space-y-2">
            {loading && <div className="text-sm text-slate-400">Loading users...</div>}
            {!loading && searchableUsers.map(candidate => {
              const candidateId = String(candidate.id)
              return (
                <div key={candidateId} className="flex items-center gap-3 rounded-lg bg-[#0d1724] px-3 py-2">
                  <div className="h-10 w-10 overflow-hidden rounded-full bg-slate-700 flex items-center justify-center text-sm font-semibold">
                    {candidate.avatarUrl ? <img src={candidate.avatarUrl} alt={candidate.name} className="h-full w-full object-cover" /> : candidate.name[0]}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{candidate.name}</div>
                    <div className="truncate text-xs text-slate-400">@{candidate.username || 'user'} · {candidate.email}</div>
                  </div>
                  <button
                    onClick={() => onSendRequest(candidateId)}
                    disabled={busyId === candidateId}
                    className="inline-flex items-center gap-1 rounded bg-indigo-600 px-2 py-1 text-xs hover:bg-indigo-500 disabled:opacity-50"
                  >
                    <UserPlus size={12} />
                    Add
                  </button>
                </div>
              )
            })}
            {!loading && searchableUsers.length === 0 && (
              <div className="text-sm text-slate-400">No users available for a new request.</div>
            )}
          </div>
        </div>

        <div className="space-y-4 xl:col-span-1">
          <div className="card">
            <h3 className="mb-3 text-lg font-semibold">Pending Requests</h3>
            <div className="mb-2 text-xs uppercase tracking-[0.18em] text-slate-500">Incoming</div>
            <div className="space-y-2">
              {pendingReceived.map(request => {
                const sender = getUserById(request.senderId)
                return (
                  <div key={request.id} className="rounded-lg bg-[#0d1724] px-3 py-2">
                    <div className="mb-2 text-sm">{sender?.name || 'Unknown user'} sent a request.</div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => onRespond(request.id, 'accepted')}
                        disabled={busyId === request.id}
                        className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 text-xs hover:bg-emerald-600 disabled:opacity-50"
                      >
                        <Check size={12} />
                        Accept
                      </button>
                      <button
                        onClick={() => onRespond(request.id, 'rejected')}
                        disabled={busyId === request.id}
                        className="inline-flex items-center gap-1 rounded bg-red-700 px-2 py-1 text-xs hover:bg-red-600 disabled:opacity-50"
                      >
                        <X size={12} />
                        Reject
                      </button>
                    </div>
                  </div>
                )
              })}
              {pendingReceived.length === 0 && <div className="text-sm text-slate-400">No incoming requests.</div>}
            </div>

            <div className="mb-2 mt-4 text-xs uppercase tracking-[0.18em] text-slate-500">Outgoing</div>
            <div className="space-y-2">
              {pendingSent.map(request => {
                const receiver = getUserById(request.receiverId)
                return (
                  <div key={request.id} className="rounded-lg bg-[#0d1724] px-3 py-2 text-sm">
                    Waiting for {receiver?.name || 'Unknown user'}
                  </div>
                )
              })}
              {pendingSent.length === 0 && <div className="text-sm text-slate-400">No outgoing requests.</div>}
            </div>
          </div>
        </div>

        <div className="card xl:col-span-1">
          <h3 className="mb-3 text-lg font-semibold">Friends List</h3>
          <div className="space-y-2">
            {filteredFriends.map(friend => {
              const friendId = String(friend.id)
              const presence = presenceLabel(friend.status)
              return (
                <div key={friendId} className="flex items-center gap-3 rounded-lg bg-[#0d1724] px-3 py-2">
                  <div className="h-10 w-10 overflow-hidden rounded-full bg-slate-700 flex items-center justify-center text-sm font-semibold">
                    {friend.avatarUrl ? <img src={friend.avatarUrl} alt={friend.name} className="h-full w-full object-cover" /> : friend.name[0]}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{friend.name}</div>
                    <div className="truncate text-xs text-slate-400">@{friend.username || 'user'}</div>
                    <div className={`mt-1 inline-flex items-center gap-1 text-xs ${presence === 'online' ? 'text-emerald-300' : 'text-slate-400'}`}>
                      <span>{presence === 'online' ? '🟢' : '⚫'}</span>
                      <span>{presence === 'online' ? 'Online' : 'Offline'}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => onRemoveFriend(friendId)}
                    disabled={busyId === friendId}
                    className="inline-flex items-center gap-1 rounded bg-red-900/60 px-2 py-1 text-xs text-red-200 hover:bg-red-900/80 disabled:opacity-50"
                  >
                    <UserMinus size={12} />
                    Remove
                  </button>
                </div>
              )
            })}
            {filteredFriends.length === 0 && <div className="text-sm text-slate-400">No friends yet.</div>}
          </div>
        </div>
      </div>
    </section>
  )
}
