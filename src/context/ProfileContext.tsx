import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { User } from '../types'
import { useAuth } from './AuthContext'
import {
  createUserProfile,
  listenToUserProfile,
  setUserOnlineStatus,
  updateUserProfile,
  type FirestoreUserProfile
} from '../services/firebase/usersService'

export type UserProfile = {
  id: string
  displayName: string
  username: string
  bio: string
  avatarUrl: string
  role?: User['role']
  status?: User['status']
}

type ProfileContextValue = {
  profile: UserProfile
  setProfile: (updater: (prev: UserProfile) => UserProfile) => void
  asUser: User
}

const defaultProfile: UserProfile = {
  id: '',
  displayName: 'SideFeed User',
  username: '',
  bio: '',
  avatarUrl: '',
  status: 'online'
}

const ProfileContext = createContext<ProfileContextValue | undefined>(undefined)

function toProfile(uid: string, profile: FirestoreUserProfile | null, fallbackDisplayName?: string | null, fallbackEmail?: string | null): UserProfile {
  return {
    id: uid,
    displayName: profile?.displayName || fallbackDisplayName || 'SideFeed User',
    username: profile?.username || fallbackEmail?.split('@')[0] || uid,
    bio: profile?.bio || '',
    avatarUrl: profile?.photoURL || '',
    status: profile?.onlineStatus === 'offline' ? 'offline' : 'online'
  }
}

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const [profile, setProfileState] = useState<UserProfile>(defaultProfile)

  useEffect(() => {
    if (!user) {
      setProfileState(defaultProfile)
      return
    }

    let isMounted = true

    createUserProfile({
      displayName: user.displayName || user.email || 'SideFeed User',
      username: user.email?.split('@')[0],
      email: user.email || '',
      photoURL: user.photoURL || ''
    }).catch(error => {
      console.error('Failed to bootstrap profile', error)
    })

    const unsubscribe = listenToUserProfile(user.uid, firestoreProfile => {
      if (!isMounted) return
      setProfileState(toProfile(user.uid, firestoreProfile, user.displayName, user.email))
    })

    setUserOnlineStatus('online').catch(() => undefined)

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        setUserOnlineStatus('offline').catch(() => undefined)
      } else {
        setUserOnlineStatus('online').catch(() => undefined)
      }
    }

    const onBeforeUnload = () => {
      setUserOnlineStatus('offline').catch(() => undefined)
    }

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('beforeunload', onBeforeUnload)

    return () => {
      isMounted = false
      unsubscribe()
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('beforeunload', onBeforeUnload)
      setUserOnlineStatus('offline').catch(() => undefined)
    }
  }, [user])

  const setProfile = (updater: (prev: UserProfile) => UserProfile) => {
    setProfileState(prev => {
      const next = updater(prev)
      if (user) {
        updateUserProfile({
          displayName: next.displayName,
          username: next.username,
          bio: next.bio,
          photoURL: next.avatarUrl,
          onlineStatus: next.status === 'offline' ? 'offline' : 'online'
        }).catch(error => {
          console.error('Failed to update profile', error)
        })
      }
      return next
    })
  }

  const asUser = useMemo<User>(() => ({
    id: profile.id,
    name: profile.displayName,
    username: profile.username,
    avatarUrl: profile.avatarUrl,
    role: profile.role,
    status: profile.status,
    email: user?.email || undefined
  }), [profile.id, profile.displayName, profile.username, profile.avatarUrl, profile.role, profile.status, user?.email])

  const value = useMemo<ProfileContextValue>(() => ({ profile, setProfile, asUser }), [profile, asUser])

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>
}

export function useProfile() {
  const context = useContext(ProfileContext)
  if (!context) {
    throw new Error('useProfile must be used within ProfileProvider')
  }
  return context
}
