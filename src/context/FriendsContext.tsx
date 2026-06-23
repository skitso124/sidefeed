import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { Timestamp } from 'firebase/firestore'
import type { FriendRequestStatus, User } from '../types'
import { useAuth } from './AuthContext'
import {
  acceptFriendRequest,
  listenToFriendRequests,
  listenToFriends,
  rejectFriendRequest,
  removeFriend,
  searchUsersToAdd,
  sendFriendRequest,
  type FirestoreFriend,
  type FirestoreFriendRequest
} from '../services/firebase/friendsService'
import { listenToAllUsers, setUserOnlineStatus, type FirestoreUserProfile } from '../services/firebase/usersService'

type FriendRequest = {
  id: string
  senderId: string
  receiverId: string
  status: FriendRequestStatus
  createdAt?: string
  respondedAt?: string
}

type FriendsContextValue = {
  users: User[]
  friends: User[]
  friendIds: string[]
  pendingReceived: FriendRequest[]
  pendingSent: FriendRequest[]
  loading: boolean
  sendFriendRequest: (receiverId: string) => Promise<{ ok: boolean; message: string }>
  respondToRequest: (requestId: string, status: 'accepted' | 'rejected') => Promise<void>
  removeFriend: (friendId: string) => Promise<void>
  searchUsersToAdd: (query: string) => Promise<User[]>
  isFriend: (userId: string) => boolean
  getUserById: (userId: string) => User | undefined
}

const FriendsContext = createContext<FriendsContextValue | undefined>(undefined)

const toIso = (value: unknown): string | undefined => {
  if (!value) return undefined
  if (value instanceof Timestamp) return value.toDate().toISOString()
  if (typeof value === 'string') return value
  return undefined
}

function toUser(userProfile: FirestoreUserProfile): User {
  return {
    id: userProfile.uid,
    name: userProfile.displayName || 'Unknown User',
    username: userProfile.username || '',
    email: userProfile.email || '',
    avatarUrl: userProfile.photoURL || '',
    status: userProfile.onlineStatus === 'offline' ? 'offline' : 'online',
    lastSeen: toIso(userProfile.lastSeen)
  }
}

export function FriendsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const [users, setUsers] = useState<User[]>([])
  const [friendLinks, setFriendLinks] = useState<FirestoreFriend[]>([])
  const [allRequests, setAllRequests] = useState<FriendRequest[]>([])
  const [loading, setLoading] = useState(true)

  const currentUserId = user?.uid || ''

  useEffect(() => {
    if (!user) {
      setUsers([])
      setFriendLinks([])
      setAllRequests([])
      setLoading(false)
      return
    }

    setLoading(true)

    const unsubUsers = listenToAllUsers(next => {
      setUsers(next.map(toUser))
      setLoading(false)
    })

    const unsubFriends = listenToFriends(user.uid, links => {
      setFriendLinks(links)
    })

    const unsubRequests = listenToFriendRequests(user.uid, requests => {
      setAllRequests(requests.map(request => ({
        id: request.id,
        senderId: request.senderId,
        receiverId: request.receiverId,
        status: request.status,
        createdAt: toIso(request.createdAt),
        respondedAt: toIso(request.updatedAt)
      })))
    })

    setUserOnlineStatus('online').catch(() => undefined)

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        setUserOnlineStatus('offline').catch(() => undefined)
      } else {
        setUserOnlineStatus('online').catch(() => undefined)
      }
    }

    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      unsubUsers()
      unsubFriends()
      unsubRequests()
      document.removeEventListener('visibilitychange', onVisibility)
      setUserOnlineStatus('offline').catch(() => undefined)
    }
  }, [user])

  const friendIds = useMemo(() => {
    if (!currentUserId) return []
    return friendLinks.map(link => link.userIds.find(uid => uid !== currentUserId)).filter((id): id is string => Boolean(id))
  }, [friendLinks, currentUserId])

  const friends = useMemo(() => users.filter(candidate => friendIds.includes(String(candidate.id))), [users, friendIds])

  const pendingReceived = useMemo(() => allRequests.filter(request => request.receiverId === currentUserId && request.status === 'pending'), [allRequests, currentUserId])

  const pendingSent = useMemo(() => allRequests.filter(request => request.senderId === currentUserId && request.status === 'pending'), [allRequests, currentUserId])

  const value = useMemo<FriendsContextValue>(() => ({
    users,
    friends,
    friendIds,
    pendingReceived,
    pendingSent,
    loading,
    sendFriendRequest: async (receiverId: string) => {
      try {
        await sendFriendRequest(receiverId)
        return { ok: true, message: 'Friend request sent.' }
      } catch (error) {
        return { ok: false, message: error instanceof Error ? error.message : 'Failed to send request.' }
      }
    },
    respondToRequest: async (requestId: string, status: 'accepted' | 'rejected') => {
      if (status === 'accepted') await acceptFriendRequest(requestId)
      else await rejectFriendRequest(requestId)
    },
    removeFriend: async (friendId: string) => {
      await removeFriend(friendId)
    },
    searchUsersToAdd: async (query: string) => {
      const results = await searchUsersToAdd(query)
      return results.map(toUser)
    },
    isFriend: (userId: string) => friendIds.includes(String(userId)),
    getUserById: (userId: string) => users.find(candidate => String(candidate.id) === String(userId))
  }), [users, friends, friendIds, pendingReceived, pendingSent, loading])

  return <FriendsContext.Provider value={value}>{children}</FriendsContext.Provider>
}

export function useFriends() {
  const context = useContext(FriendsContext)
  if (!context) {
    throw new Error('useFriends must be used within FriendsProvider')
  }
  return context
}

export const presenceLabel = (status?: User['status']) => (status === 'online' || status === 'Online' ? 'online' : 'offline')
