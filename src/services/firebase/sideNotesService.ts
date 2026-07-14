import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Unsubscribe
} from 'firebase/firestore'
import { auth, db } from '../../config/firebase'
import type { MediaAttachment } from '../../types'
import { deleteStorageObjectsByPaths } from './storageService'

export type FirestoreSideNote = {
  id?: string
  groupId: string
  title: string
  body: string
  createdBy: string
  createdByName: string
  createdByPhotoURL?: string
  sourceMessageId?: string
  sourceMessageText?: string
  sourceMessageAuthor?: string
  status: 'unresolved' | 'resolved'
  pinned?: boolean
  comments?: Array<{ id: string | number; author: string; authorId?: string; text: string; time?: string }>
  media?: MediaAttachment[]
  createdAt?: unknown
  updatedAt?: unknown
}

const sideNotesCol = collection(db, 'sideNotes')

function requireUid() {
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('You must be authenticated.')
  return uid
}

export async function createSideNote(payload: {
  groupId: string
  title: string
  body: string
  createdByName: string
  createdByPhotoURL?: string
  media?: MediaAttachment[]
}) {
  const uid = requireUid()
  const createdRef = await addDoc(sideNotesCol, {
    groupId: payload.groupId,
    title: payload.title,
    body: payload.body,
    createdBy: uid,
    createdByName: payload.createdByName,
    createdByPhotoURL: payload.createdByPhotoURL || '',
    status: 'unresolved',
    pinned: false,
    comments: [],
    media: payload.media || [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  })

  return createdRef.id
}

export async function createSideNoteFromMessage(payload: {
  groupId: string
  title: string
  body: string
  sourceMessageId: string
  sourceMessageText: string
  sourceMessageAuthor: string
  createdByName: string
  createdByPhotoURL?: string
  media?: MediaAttachment[]
}) {
  const uid = requireUid()
  const createdRef = await addDoc(sideNotesCol, {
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
    media: payload.media || [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  })

  return createdRef.id
}

export async function resolveSideNote(sideNoteId: string) {
  requireUid()
  await updateDoc(doc(db, 'sideNotes', sideNoteId), {
    status: 'resolved',
    updatedAt: serverTimestamp()
  })
}

export async function reopenSideNote(sideNoteId: string) {
  await updateDoc(doc(db, 'sideNotes', sideNoteId), {
    status: 'unresolved',
    updatedAt: serverTimestamp()
  })
}

export async function deleteSideNote(sideNoteId: string) {
  requireUid()
  const sideNoteRef = doc(db, 'sideNotes', sideNoteId)
  const snap = await getDoc(sideNoteRef)
  const mediaPaths = snap.exists()
    ? ((snap.data() as FirestoreSideNote).media || []).map(item => item.imagePath || '').filter(Boolean)
    : []

  await deleteDoc(sideNoteRef)
  await deleteStorageObjectsByPaths(mediaPaths)
}

export async function setSideNotePinned(sideNoteId: string, pinned: boolean) {
  requireUid()
  await updateDoc(doc(db, 'sideNotes', sideNoteId), {
    pinned,
    updatedAt: serverTimestamp()
  })
}

export async function addSideNoteComment(sideNoteId: string, comment: { id: string | number; author: string; authorId?: string; text: string; time?: string }) {
  requireUid()
  await updateDoc(doc(db, 'sideNotes', sideNoteId), {
    comments: arrayUnion(comment),
    updatedAt: serverTimestamp()
  })
}

export function listenToGroupSideNotes(groupId: string, onChange: (notes: FirestoreSideNote[]) => void): Unsubscribe {
  if (!groupId) {
    onChange([])
    return () => undefined
  }

  const q = query(sideNotesCol, where('groupId', '==', groupId), orderBy('createdAt', 'desc'))
  return onSnapshot(q, snapshot => {
    onChange(snapshot.docs.map(docSnap => {
      const data = docSnap.data() as FirestoreSideNote
      return { ...data, id: docSnap.id }
    }))
  }, error => {
    console.error('listenToGroupSideNotes failed', error)
    onChange([])
  })
}
