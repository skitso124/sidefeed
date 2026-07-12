import {
  Timestamp,
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
  type Unsubscribe
} from 'firebase/firestore'
import { auth, db } from '../../config/firebase'

export type NotificationType =
  | 'chat_message'
  | 'sidefeed_post'
  | 'sidefeed_comment'
  | 'sidefeed_reply'
  | 'sidenote_created'
  | 'sidenote_message'
  | 'sidenote_reply'
  | 'mention'

export type NotificationCategory = 'chat' | 'sidefeed' | 'sidenote'

export type AppNotification = {
  id: string
  recipientId: string
  actorId: string
  actorName: string
  actorAvatarUrl?: string
  type: NotificationType
  category: NotificationCategory
  groupId: string
  groupName?: string
  postId?: string
  commentId?: string
  sidenoteId?: string
  messageId?: string
  preview: string
  sourceKey: string
  isRead: boolean
  createdAt?: unknown
  readAt?: unknown
  updatedAt?: unknown
}

export type NotificationPreferences = {
  chatMessages: boolean
  sidefeedActivity: boolean
  sidenoteActivity: boolean
  mentions: boolean
  repliesToMyActivity: boolean
  browserNotifications: boolean
  notificationSounds: boolean
  showMessagePreviews: boolean
}

export type GroupReadState = {
  groupId: string
  userId: string
  lastReadChatAt?: unknown
  lastReadSidefeedAt?: unknown
  lastReadSidenoteAt?: unknown
  lastReadNotificationAt?: unknown
  unreadChatCount: number
  unreadSidefeedCount: number
  unreadSidenoteCount: number
  latestChatPreview?: string
  latestChatSenderName?: string
  latestChatAt?: unknown
  latestSidefeedPreview?: string
  latestSidefeedActorName?: string
  latestSidefeedAt?: unknown
  latestSidenotePreview?: string
  latestSidenoteActorName?: string
  latestSidenoteAt?: unknown
  updatedAt?: unknown
}

type CreateNotificationsPayload = {
  sourceKey: string
  type: Exclude<NotificationType, 'mention'>
  category: NotificationCategory
  groupId: string
  preview: string
  actorId?: string
  actorName: string
  actorAvatarUrl?: string
  groupName?: string
  messageId?: string
  postId?: string
  commentId?: string
  sidenoteId?: string
  mentionText?: string
}

const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  chatMessages: true,
  sidefeedActivity: true,
  sidenoteActivity: true,
  mentions: true,
  repliesToMyActivity: true,
  browserNotifications: false,
  notificationSounds: false,
  showMessagePreviews: true
}

function requireUid() {
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('You must be authenticated.')
  return uid
}

function chunk<T>(items: T[], size: number) {
  const chunks: T[][] = []
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size))
  return chunks
}

function extractMentions(text?: string) {
  if (!text) return []
  const matches = text.match(/@([a-zA-Z0-9._-]{2,32})/g) || []
  return Array.from(new Set(matches.map(match => match.slice(1).toLowerCase())))
}

async function getGroupSnapshot(groupId: string) {
  const groupSnap = await getDoc(doc(db, 'groups', groupId))
  if (!groupSnap.exists()) throw new Error('Group no longer exists.')
  return groupSnap
}

async function getUsersByIds(userIds: string[]) {
  const ids = Array.from(new Set(userIds.filter(Boolean)))
  if (ids.length === 0) return new Map<string, { uid: string; username?: string }>()

  const byId = new Map<string, { uid: string; username?: string }>()
  const refs = chunk(ids, 10)
  const snapshots = await Promise.all(refs.map(part => getDocs(query(collection(db, 'users'), where(documentId(), 'in', part)))))
  snapshots.forEach(snap => {
    snap.docs.forEach(docSnap => {
      const data = docSnap.data() as { uid?: string; username?: string }
      byId.set(docSnap.id, { uid: docSnap.id, username: (data.username || '').toLowerCase() })
    })
  })
  return byId
}

function getUnreadField(category: NotificationCategory) {
  if (category === 'chat') return 'unreadChatCount'
  if (category === 'sidefeed') return 'unreadSidefeedCount'
  return 'unreadSidenoteCount'
}

function getLatestFieldMap(category: NotificationCategory) {
  if (category === 'chat') {
    return {
      preview: 'latestChatPreview',
      actor: 'latestChatSenderName',
      at: 'latestChatAt'
    }
  }

  if (category === 'sidefeed') {
    return {
      preview: 'latestSidefeedPreview',
      actor: 'latestSidefeedActorName',
      at: 'latestSidefeedAt'
    }
  }

  return {
    preview: 'latestSidenotePreview',
    actor: 'latestSidenoteActorName',
    at: 'latestSidenoteAt'
  }
}

export async function createNotificationsForActivity(payload: CreateNotificationsPayload) {
  void payload
  throw new Error('Client-side notification fan-out is disabled. Notifications are created by Cloud Functions.')
}

export function listenToGroupReadStates(uid: string, onChange: (states: GroupReadState[]) => void): Unsubscribe {
  if (!uid) {
    onChange([])
    return () => undefined
  }

  const ref = collection(db, 'users', uid, 'groupReadStates')
  return onSnapshot(ref, snapshot => {
    onChange(snapshot.docs.map(docSnap => ({
      ...(docSnap.data() as GroupReadState),
      groupId: docSnap.id,
      userId: uid
    })))
  }, error => {
    console.error('listenToGroupReadStates failed', error)
    onChange([])
  })
}

export async function markChatAsRead(groupId: string) {
  const uid = requireUid()
  await markCategoryNotificationsAsRead(uid, groupId, 'chat')
  await setDoc(doc(db, 'users', uid, 'groupReadStates', groupId), {
    groupId,
    userId: uid,
    lastReadChatAt: serverTimestamp(),
    unreadChatCount: 0,
    updatedAt: serverTimestamp()
  }, { merge: true })
}

export async function markSidefeedAsRead(groupId: string) {
  const uid = requireUid()
  await markCategoryNotificationsAsRead(uid, groupId, 'sidefeed')
  await setDoc(doc(db, 'users', uid, 'groupReadStates', groupId), {
    groupId,
    userId: uid,
    lastReadSidefeedAt: serverTimestamp(),
    unreadSidefeedCount: 0,
    updatedAt: serverTimestamp()
  }, { merge: true })
}

export async function markSidenoteAsRead(groupId: string) {
  const uid = requireUid()
  await markCategoryNotificationsAsRead(uid, groupId, 'sidenote')
  await setDoc(doc(db, 'users', uid, 'groupReadStates', groupId), {
    groupId,
    userId: uid,
    lastReadSidenoteAt: serverTimestamp(),
    unreadSidenoteCount: 0,
    updatedAt: serverTimestamp()
  }, { merge: true })
}

export function listenToUnreadNotificationsCount(uid: string, onChange: (count: number) => void): Unsubscribe {
  if (!uid) {
    onChange(0)
    return () => undefined
  }

  const unreadQuery = query(
    collection(db, 'users', uid, 'notifications'),
    where('isRead', '==', false),
    limit(120)
  )

  return onSnapshot(unreadQuery, snapshot => {
    onChange(snapshot.size)
  }, error => {
    console.error('listenToUnreadNotificationsCount failed', error)
    onChange(0)
  })
}

export function listenToUnreadNotifications(uid: string, onChange: (notifications: AppNotification[]) => void): Unsubscribe {
  if (!uid) {
    onChange([])
    return () => undefined
  }

  const unreadQuery = query(
    collection(db, 'users', uid, 'notifications'),
    where('isRead', '==', false),
    orderBy('createdAt', 'desc'),
    limit(400)
  )

  return onSnapshot(unreadQuery, snapshot => {
    onChange(snapshot.docs.map(docSnap => ({ ...(docSnap.data() as AppNotification), id: docSnap.id })))
  }, error => {
    console.error('listenToUnreadNotifications failed', error)
    onChange([])
  })
}

export function listenToNotificationsPage(
  uid: string,
  pageSize: number,
  onChange: (notifications: AppNotification[], cursor: QueryDocumentSnapshot | null) => void
): Unsubscribe {
  if (!uid) {
    onChange([], null)
    return () => undefined
  }

  const ref = query(
    collection(db, 'users', uid, 'notifications'),
    orderBy('createdAt', 'desc'),
    limit(pageSize)
  )

  return onSnapshot(ref, snapshot => {
    const notifications = snapshot.docs.map(docSnap => ({
      ...(docSnap.data() as AppNotification),
      id: docSnap.id
    }))
    const cursor = snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null
    onChange(notifications, cursor)
  }, error => {
    console.error('listenToNotificationsPage failed', error)
    onChange([], null)
  })
}

export async function loadMoreNotifications(uid: string, pageSize: number, cursor: QueryDocumentSnapshot | null) {
  if (!uid || !cursor) return { notifications: [] as AppNotification[], cursor: null as QueryDocumentSnapshot | null }

  const nextQuery = query(
    collection(db, 'users', uid, 'notifications'),
    orderBy('createdAt', 'desc'),
    startAfter(cursor),
    limit(pageSize)
  )

  const snapshot = await getDocs(nextQuery)
  return {
    notifications: snapshot.docs.map(docSnap => ({ ...(docSnap.data() as AppNotification), id: docSnap.id })),
    cursor: snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null
  }
}

export async function markNotificationAsRead(notificationId: string) {
  const uid = requireUid()
  const notificationRef = doc(db, 'users', uid, 'notifications', notificationId)
  const notificationSnap = await getDoc(notificationRef)
  if (!notificationSnap.exists()) return

  const notification = notificationSnap.data() as AppNotification
  if (notification.isRead) return

  await updateDoc(notificationRef, {
    isRead: true,
    readAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  })
}

export async function markAllNotificationsAsRead() {
  const uid = requireUid()
  const notificationCol = collection(db, 'users', uid, 'notifications')
  let cursor: QueryDocumentSnapshot | null = null

  while (true) {
    let snapshot: any
    if (cursor) {
      snapshot = await getDocs(query(notificationCol, where('isRead', '==', false), orderBy('createdAt', 'desc'), startAfter(cursor), limit(100)))
    } else {
      snapshot = await getDocs(query(notificationCol, where('isRead', '==', false), orderBy('createdAt', 'desc'), limit(100)))
    }

    if (snapshot.empty) break

    const batch = writeBatch(db)
    snapshot.docs.forEach((docSnap: QueryDocumentSnapshot) => {
      batch.update(docSnap.ref, {
        isRead: true,
        readAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      })
    })
    await batch.commit()

    cursor = snapshot.docs[snapshot.docs.length - 1]
    if (snapshot.docs.length < 100) break
  }
}

async function markCategoryNotificationsAsRead(uid: string, groupId: string, category: NotificationCategory) {
  let cursor: QueryDocumentSnapshot | null = null

  while (true) {
    const notificationCol = collection(db, 'users', uid, 'notifications')
    let snapshot: any
    if (cursor) {
      snapshot = await getDocs(query(
        notificationCol,
        where('groupId', '==', groupId),
        where('category', '==', category),
        where('isRead', '==', false),
        orderBy('createdAt', 'desc'),
        startAfter(cursor),
        limit(100)
      ))
    } else {
      snapshot = await getDocs(query(
        notificationCol,
        where('groupId', '==', groupId),
        where('category', '==', category),
        where('isRead', '==', false),
        orderBy('createdAt', 'desc'),
        limit(100)
      ))
    }

    if (snapshot.empty) break

    const batch = writeBatch(db)
    snapshot.docs.forEach((docSnap: QueryDocumentSnapshot) => {
      batch.update(docSnap.ref, {
        isRead: true,
        readAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      })
    })
    await batch.commit()

    cursor = snapshot.docs[snapshot.docs.length - 1]
    if (snapshot.docs.length < 100) break
  }
}

export function getDefaultNotificationPreferences() {
  return DEFAULT_NOTIFICATION_PREFERENCES
}

export function listenToNotificationPreferences(uid: string, onChange: (prefs: NotificationPreferences) => void): Unsubscribe {
  if (!uid) {
    onChange(DEFAULT_NOTIFICATION_PREFERENCES)
    return () => undefined
  }

  const prefRef = doc(db, 'users', uid, 'notificationPrefs', 'default')
  return onSnapshot(prefRef, snapshot => {
    if (!snapshot.exists()) {
      onChange(DEFAULT_NOTIFICATION_PREFERENCES)
      return
    }

    onChange({
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      ...(snapshot.data() as Partial<NotificationPreferences>)
    })
  }, error => {
    console.error('listenToNotificationPreferences failed', error)
    onChange(DEFAULT_NOTIFICATION_PREFERENCES)
  })
}

export async function saveNotificationPreferences(prefs: Partial<NotificationPreferences>) {
  const uid = requireUid()
  const prefRef = doc(db, 'users', uid, 'notificationPrefs', 'default')
  await setDoc(prefRef, {
    ...prefs,
    updatedAt: serverTimestamp()
  }, { merge: true })
}

export function isTimestampAfter(value: unknown, threshold: unknown) {
  const toMillis = (input: unknown) => {
    if (!input) return 0
    if (input instanceof Timestamp) return input.toMillis()
    if (typeof input === 'object' && input !== null && 'toDate' in input && typeof (input as { toDate?: () => Date }).toDate === 'function') {
      return (input as { toDate: () => Date }).toDate().getTime()
    }
    if (typeof input === 'string') {
      const parsed = Date.parse(input)
      return Number.isNaN(parsed) ? 0 : parsed
    }
    return 0
  }

  return toMillis(value) > toMillis(threshold)
}
