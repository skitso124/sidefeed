import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  type Unsubscribe
} from 'firebase/firestore'
import { auth, db } from '../../config/firebase'
import type { MediaAttachment } from '../../types'
import { deleteStorageObjectsByPaths } from './storageService'

export type FirestoreMessage = {
  id?: string
  groupId: string
  senderId: string
  senderName: string
  senderPhotoURL?: string
  text: string
  media?: MediaAttachment[]
  sourceSideNoteId?: string
  feedPostId?: string
  createdAt?: unknown
}

const messagesCol = collection(db, 'messages')

function requireUid() {
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('You must be authenticated.')
  return uid
}

export async function sendMessage(payload: {
  groupId: string
  senderName: string
  senderPhotoURL?: string
  text: string
  sourceSideNoteId?: string
}) {
  const uid = requireUid()
  const createdRef = await addDoc(messagesCol, {
    groupId: payload.groupId,
    senderId: uid,
    senderName: payload.senderName,
    senderPhotoURL: payload.senderPhotoURL || '',
    text: payload.text,
    media: [],
    sourceSideNoteId: payload.sourceSideNoteId || '',
    createdAt: serverTimestamp()
  })

  return createdRef.id
}

export async function sendMessageWithMedia(payload: {
  groupId: string
  senderName: string
  senderPhotoURL?: string
  text: string
  media: MediaAttachment[]
  feedPostId?: string
}) {
  const uid = requireUid()
  const createdRef = await addDoc(messagesCol, {
    groupId: payload.groupId,
    senderId: uid,
    senderName: payload.senderName,
    senderPhotoURL: payload.senderPhotoURL || '',
    text: payload.text,
    media: payload.media,
    feedPostId: payload.feedPostId || '',
    createdAt: serverTimestamp()
  })

  return createdRef.id
}

export async function deleteMessage(messageId: string) {
  requireUid()
  const messageRef = doc(db, 'messages', messageId)
  const messageSnap = await getDoc(messageRef)
  const messageData = messageSnap.exists() ? (messageSnap.data() as FirestoreMessage) : null

  await deleteDoc(messageRef)

  if (!messageData || messageData.feedPostId) return

  const paths = (messageData.media || []).map(item => item.imagePath || '').filter(Boolean)
  await deleteStorageObjectsByPaths(paths)
}

export async function replyToMessageAsSideNote(payload: {
  groupId: string
  title: string
  body: string
  sourceMessageId: string
  sourceMessageText: string
  sourceMessageAuthor: string
  createdByName: string
  createdByPhotoURL?: string
}) {
  const uid = requireUid()
  const sideNoteRef = await addDoc(collection(db, 'sideNotes'), {
    groupId: payload.groupId,
    title: payload.title,
    body: payload.body,
    createdBy: uid,
    createdByName: payload.createdByName,
    createdByPhotoURL: payload.createdByPhotoURL || '',
    sourceMessageId: payload.sourceMessageId,
    sourceMessageText: payload.sourceMessageText,
    sourceMessageAuthor: payload.sourceMessageAuthor,
    status: 'unresolved',
    pinned: false,
    comments: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  })

  return sideNoteRef.id
}

export function listenToGroupMessages(groupId: string, onChange: (messages: FirestoreMessage[]) => void): Unsubscribe {
  if (!groupId) {
    onChange([])
    return () => undefined
  }

  const q = query(messagesCol, where('groupId', '==', groupId), orderBy('createdAt', 'asc'))
  return onSnapshot(q, snapshot => {
    onChange(snapshot.docs.map(docSnap => {
      const data = docSnap.data() as FirestoreMessage
      return { ...data, id: docSnap.id }
    }))
  }, error => {
    console.error('listenToGroupMessages failed', error)
    onChange([])
  })
}
