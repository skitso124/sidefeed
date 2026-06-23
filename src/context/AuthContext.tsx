import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { auth } from '../config/firebase'
import { ensureDefaultGroupForUser } from '../services/firebase/groupsService'
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User as FirebaseUser,
  updateProfile
} from 'firebase/auth'

type AuthUser = {
  uid: string
  email: string | null
  displayName: string | null
  photoURL: string | null
}

type AuthContextValue = {
  user: AuthUser | null
  loading: boolean
  error: string | null
  signup: (email: string, password: string, displayName: string) => Promise<void>
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  updateUserProfile: (updates: { displayName?: string; photoURL?: string }) => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Listen for auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser: FirebaseUser | null) => {
      if (firebaseUser) {
        setUser({
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          displayName: firebaseUser.displayName,
          photoURL: firebaseUser.photoURL
        })
      } else {
        setUser(null)
      }
      setLoading(false)
    }, (err) => {
      setError(err.message)
      setLoading(false)
    })

    return () => unsubscribe()
  }, [])

  const signup = async (email: string, password: string, displayName: string) => {
    try {
      setError(null)
      const result = await createUserWithEmailAndPassword(auth, email, password)
      await updateProfile(result.user, { displayName })
      await ensureDefaultGroupForUser().catch(error => {
        console.error('Failed to bootstrap default group during signup', error)
      })
      setUser({
        uid: result.user.uid,
        email: result.user.email,
        displayName,
        photoURL: result.user.photoURL
      })
    } catch (err: any) {
      const message = err.message || 'Signup failed'
      setError(message)
      throw new Error(message)
    }
  }

  const login = async (email: string, password: string) => {
    try {
      setError(null)
      const result = await signInWithEmailAndPassword(auth, email, password)
      setUser({
        uid: result.user.uid,
        email: result.user.email,
        displayName: result.user.displayName,
        photoURL: result.user.photoURL
      })
    } catch (err: any) {
      const message = err.message || 'Login failed'
      setError(message)
      throw new Error(message)
    }
  }

  const logout = async () => {
    try {
      setError(null)
      await signOut(auth)
      setUser(null)
    } catch (err: any) {
      const message = err.message || 'Logout failed'
      setError(message)
      throw new Error(message)
    }
  }

  const updateUserProfile = async (updates: { displayName?: string; photoURL?: string }) => {
    try {
      setError(null)
      if (!auth.currentUser) throw new Error('No user logged in')
      await updateProfile(auth.currentUser, updates)
      setUser(prev => prev ? { ...prev, ...updates } : null)
    } catch (err: any) {
      const message = err.message || 'Profile update failed'
      setError(message)
      throw new Error(message)
    }
  }

  const value = useMemo<AuthContextValue>(() => ({
    user,
    loading,
    error,
    signup,
    login,
    logout,
    updateUserProfile
  }), [user, loading, error])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
