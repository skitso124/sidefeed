import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe
} from 'firebase/firestore'
import { auth, db } from '../../config/firebase'

export type FirestoreUserProfile = {
  uid: string
  displayName: string
  username: string
  email: string
  photoURL?: string
  bio?: string
  onlineStatus?: 'online' | 'offline'
  lastSeen?: unknown
  createdAt?: unknown
  updatedAt?: unknown
}

const usersCol = collection(db, 'users')

const normalizeUsername = (value: string) => value.trim().toLowerCase().replace(/^@/, '')

function requireUid() {
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('You must be authenticated.')
  return uid
}

export async function createUserProfile(payload: {
  displayName: string
  username?: string
  email: string
  photoURL?: string
  bio?: string
}) {
  const uid = requireUid()
  const userRef = doc(db, 'users', uid)
  const existing = await getDoc(userRef)
  const next = {
    uid,
    displayName: payload.displayName.trim() || 'SideFeed User',
    username: normalizeUsername(payload.username || payload.email.split('@')[0] || uid),
    email: payload.email,
    photoURL: payload.photoURL || '',
    bio: payload.bio || '',
    onlineStatus: 'online' as const,
    lastSeen: serverTimestamp(),
    updatedAt: serverTimestamp()
  }

  if (existing.exists()) {
    await updateDoc(userRef, next)
    return uid
  }

  await setDoc(userRef, {
    ...next,
    createdAt: serverTimestamp()
  })
  return uid
}

export async function updateUserProfile(patch: Partial<Omit<FirestoreUserProfile, 'uid' | 'createdAt'>>) {
  const uid = requireUid()
  const userRef = doc(db, 'users', uid)
  const updatePayload: Record<string, unknown> = {
    updatedAt: serverTimestamp()
  }

  if (patch.displayName !== undefined) updatePayload.displayName = patch.displayName
  if (patch.username !== undefined) updatePayload.username = normalizeUsername(patch.username)
  if (patch.email !== undefined) updatePayload.email = patch.email
  if (patch.photoURL !== undefined) updatePayload.photoURL = patch.photoURL
  if (patch.bio !== undefined) updatePayload.bio = patch.bio
  if (patch.onlineStatus !== undefined) updatePayload.onlineStatus = patch.onlineStatus
  if (patch.lastSeen !== undefined) updatePayload.lastSeen = patch.lastSeen

  await updateDoc(userRef, {
    ...updatePayload
  })
}

export async function setUserOnlineStatus(status: 'online' | 'offline') {
  const uid = requireUid()
  await updateDoc(doc(db, 'users', uid), {
    onlineStatus: status,
    lastSeen: serverTimestamp(),
    updatedAt: serverTimestamp()
  })
}

export async function searchUsers(rawQuery: string, maxResults = 25): Promise<FirestoreUserProfile[]> {
  const uid = requireUid()
  const q = rawQuery.trim().toLowerCase().replace(/^@/, '')
  if (!q) return []

  const startsAt = q
  const endsAt = `${q}\uf8ff`

  const [byUsername, byName] = await Promise.all([
    getDocs(query(usersCol, where('username', '>=', startsAt), where('username', '<=', endsAt), limit(maxResults))),
    getDocs(query(usersCol, where('displayName', '>=', startsAt), where('displayName', '<=', endsAt), limit(maxResults)))
  ])

  const deduped = new Map<string, FirestoreUserProfile>()
  for (const docSnap of [...byUsername.docs, ...byName.docs]) {
    const data = docSnap.data() as FirestoreUserProfile
    if (!data.uid || data.uid === uid) continue
    deduped.set(data.uid, { ...data, uid: data.uid || docSnap.id })
  }

  return Array.from(deduped.values()).slice(0, maxResults)
}

export function listenToUserProfile(uid: string, onChange: (profile: FirestoreUserProfile | null) => void): Unsubscribe {
  if (!uid) {
    onChange(null)
    return () => undefined
  }

  const ref = doc(db, 'users', uid)
  return onSnapshot(ref, snapshot => {
    if (!snapshot.exists()) {
      onChange(null)
      return
    }
    onChange(snapshot.data() as FirestoreUserProfile)
  }, error => {
    console.error('listenToUserProfile failed', error)
    onChange(null)
  })
}

export function listenToAllUsers(onChange: (users: FirestoreUserProfile[]) => void): Unsubscribe {
  return onSnapshot(usersCol, snapshot => {
    onChange(snapshot.docs.map(docSnap => {
      const data = docSnap.data() as FirestoreUserProfile
      return { ...data, uid: data.uid || docSnap.id }
    }))
  }, error => {
    console.error('listenToAllUsers failed', error)
    onChange([])
  })
}
