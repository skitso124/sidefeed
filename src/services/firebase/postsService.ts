import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe
} from 'firebase/firestore'
import { auth, db } from '../../config/firebase'
import type { MediaAttachment } from '../../types'
import { deleteStorageObjectsByPaths } from './storageService'

export type FirestorePost = {
  id?: string
  groupId: string
  authorId: string
  authorName: string
  authorPhotoURL?: string
  title?: string
  body?: string
  media?: MediaAttachment[]
  likes: string[]
  pinned?: boolean
  createdAt?: unknown
  updatedAt?: unknown
}

export type FirestorePostComment = {
  id?: string
  postId: string
  groupId: string
  authorId: string
  authorName: string
  authorPhotoURL?: string
  text: string
  createdAt?: unknown
}

const postsCol = collection(db, 'posts')
const postCommentsCol = collection(db, 'postComments')

function requireUid() {
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('You must be authenticated.')
  return uid
}

export async function createPost(payload: {
  groupId: string
  authorName: string
  authorPhotoURL?: string
  title?: string
  body?: string
  media?: MediaAttachment[]
}) {
  const uid = requireUid()
  const createdRef = await addDoc(postsCol, {
    groupId: payload.groupId,
    authorId: uid,
    authorName: payload.authorName,
    authorPhotoURL: payload.authorPhotoURL || '',
    title: payload.title || '',
    body: payload.body || '',
    media: payload.media || [],
    likes: [],
    pinned: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  })

  return createdRef.id
}

export async function likePost(postId: string) {
  const uid = requireUid()
  await updateDoc(doc(db, 'posts', postId), {
    likes: arrayUnion(uid),
    updatedAt: serverTimestamp()
  })
}

export async function unlikePost(postId: string) {
  const uid = requireUid()
  await updateDoc(doc(db, 'posts', postId), {
    likes: arrayRemove(uid),
    updatedAt: serverTimestamp()
  })
}

export async function pinPost(postId: string) {
  requireUid()
  await updateDoc(doc(db, 'posts', postId), {
    pinned: true,
    updatedAt: serverTimestamp()
  })
}

export async function unpinPost(postId: string) {
  requireUid()
  await updateDoc(doc(db, 'posts', postId), {
    pinned: false,
    updatedAt: serverTimestamp()
  })
}

export async function deletePost(postId: string) {
  requireUid()
  const postRef = doc(db, 'posts', postId)
  const postSnap = await getDoc(postRef)
  const mediaPaths = postSnap.exists()
    ? ((postSnap.data() as FirestorePost).media || []).map(item => item.imagePath || '').filter(Boolean)
    : []

  const comments = await getDocs(query(postCommentsCol, where('postId', '==', postId)))
  const batch = writeBatch(db)
  batch.delete(postRef)
  comments.docs.forEach(comment => batch.delete(comment.ref))
  await batch.commit()

  await deleteStorageObjectsByPaths(mediaPaths)
}

export async function addPostComment(payload: {
  postId: string
  groupId: string
  authorName: string
  authorPhotoURL?: string
  text: string
}) {
  const uid = requireUid()
  const createdRef = await addDoc(postCommentsCol, {
    postId: payload.postId,
    groupId: payload.groupId,
    authorId: uid,
    authorName: payload.authorName,
    authorPhotoURL: payload.authorPhotoURL || '',
    text: payload.text,
    createdAt: serverTimestamp()
  })

  return createdRef.id
}

export function listenToGroupPosts(groupId: string, onChange: (posts: FirestorePost[]) => void): Unsubscribe {
  if (!groupId) {
    onChange([])
    return () => undefined
  }

  const q = query(postsCol, where('groupId', '==', groupId), orderBy('createdAt', 'desc'))
  return onSnapshot(q, snapshot => {
    onChange(snapshot.docs.map(docSnap => {
      const data = docSnap.data() as FirestorePost
      return { ...data, id: docSnap.id }
    }))
  }, error => {
    console.error('listenToGroupPosts failed', error)
    onChange([])
  })
}

export function listenToGroupPostComments(groupId: string, onChange: (comments: FirestorePostComment[]) => void): Unsubscribe {
  if (!groupId) {
    onChange([])
    return () => undefined
  }

  const q = query(postCommentsCol, where('groupId', '==', groupId), orderBy('createdAt', 'asc'))
  return onSnapshot(q, snapshot => {
    onChange(snapshot.docs.map(docSnap => {
      const data = docSnap.data() as FirestorePostComment
      return { ...data, id: docSnap.id }
    }))
  }, error => {
    console.error('listenToGroupPostComments failed', error)
    onChange([])
  })
}
