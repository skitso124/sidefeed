import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe
} from 'firebase/firestore'
import { auth, db } from '../../config/firebase'
import { searchUsers } from './usersService'

export type FirestoreFriend = {
  id: string
  userIds: string[]
  createdAt?: unknown
}

export type FirestoreFriendRequest = {
  id: string
  senderId: string
  receiverId: string
  status: 'pending' | 'accepted' | 'rejected'
  createdAt?: unknown
  updatedAt?: unknown
}

const friendRequestsCol = collection(db, 'friendRequests')
const friendsCol = collection(db, 'friends')

function requireUid() {
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('You must be authenticated.')
  return uid
}

function friendDocId(a: string, b: string) {
  return [a, b].sort().join('_')
}

export async function sendFriendRequest(receiverId: string) {
  const senderId = requireUid()
  if (!receiverId || receiverId === senderId) throw new Error('Invalid receiver.')

  const existingPairId = friendDocId(senderId, receiverId)
  const existingFriend = await getDoc(doc(friendsCol, existingPairId))
  if (existingFriend.exists()) throw new Error('Already friends.')

  const duplicateQuery = query(
    friendRequestsCol,
    where('status', '==', 'pending')
  )
  const duplicates = await getDocs(duplicateQuery)
  const hasDuplicate = duplicates.docs.some(docSnap => {
    const data = docSnap.data() as FirestoreFriendRequest
    return (
      (data.senderId === senderId && data.receiverId === receiverId) ||
      (data.senderId === receiverId && data.receiverId === senderId)
    )
  })
  if (hasDuplicate) throw new Error('Pending request already exists.')

  const requestRef = doc(friendRequestsCol)
  await setDoc(requestRef, {
    id: requestRef.id,
    senderId,
    receiverId,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  })

  return requestRef.id
}

export async function acceptFriendRequest(requestId: string) {
  const uid = requireUid()
  const requestRef = doc(db, 'friendRequests', requestId)
  const requestSnap = await getDoc(requestRef)
  if (!requestSnap.exists()) throw new Error('Request not found.')

  const request = requestSnap.data() as FirestoreFriendRequest
  if (request.receiverId !== uid) throw new Error('Only receiver can accept this request.')

  const friendId = friendDocId(request.senderId, request.receiverId)
  await setDoc(doc(friendsCol, friendId), {
    id: friendId,
    userIds: [request.senderId, request.receiverId].sort(),
    createdAt: serverTimestamp()
  }, { merge: true })

  await updateDoc(requestRef, {
    status: 'accepted',
    updatedAt: serverTimestamp()
  })
}

export async function rejectFriendRequest(requestId: string) {
  const uid = requireUid()
  const requestRef = doc(db, 'friendRequests', requestId)
  const requestSnap = await getDoc(requestRef)
  if (!requestSnap.exists()) throw new Error('Request not found.')

  const request = requestSnap.data() as FirestoreFriendRequest
  if (request.receiverId !== uid) throw new Error('Only receiver can reject this request.')

  await updateDoc(requestRef, {
    status: 'rejected',
    updatedAt: serverTimestamp()
  })
}

export async function removeFriend(friendUserId: string) {
  const uid = requireUid()
  await deleteDoc(doc(friendsCol, friendDocId(uid, friendUserId)))
}

export async function searchUsersToAdd(rawQuery: string) {
  return searchUsers(rawQuery)
}

export function listenToFriends(uid: string, onChange: (friends: FirestoreFriend[]) => void): Unsubscribe {
  if (!uid) {
    onChange([])
    return () => undefined
  }

  const q = query(friendsCol, where('userIds', 'array-contains', uid))
  return onSnapshot(q, snapshot => {
    onChange(snapshot.docs.map(docSnap => {
      const data = docSnap.data() as FirestoreFriend
      return {
        id: data.id || docSnap.id,
        userIds: data.userIds || []
      }
    }))
  }, error => {
    console.error('listenToFriends failed', error)
    onChange([])
  })
}

export function listenToFriendRequests(uid: string, onChange: (requests: FirestoreFriendRequest[]) => void): Unsubscribe {
  if (!uid) {
    onChange([])
    return () => undefined
  }

  const incomingQ = query(friendRequestsCol, where('receiverId', '==', uid), orderBy('createdAt', 'desc'))
  const outgoingQ = query(friendRequestsCol, where('senderId', '==', uid), orderBy('createdAt', 'desc'))

  let incoming: FirestoreFriendRequest[] = []
  let outgoing: FirestoreFriendRequest[] = []

  const emit = () => onChange([...incoming, ...outgoing])

  const unsubIncoming = onSnapshot(incomingQ, snapshot => {
    incoming = snapshot.docs.map(docSnap => {
      const data = docSnap.data() as FirestoreFriendRequest
      return { ...data, id: data.id || docSnap.id }
    })
    emit()
  }, error => {
    console.error('listenToFriendRequests incoming failed', error)
    incoming = []
    emit()
  })

  const unsubOutgoing = onSnapshot(outgoingQ, snapshot => {
    outgoing = snapshot.docs.map(docSnap => {
      const data = docSnap.data() as FirestoreFriendRequest
      return { ...data, id: data.id || docSnap.id }
    })
    emit()
  }, error => {
    console.error('listenToFriendRequests outgoing failed', error)
    outgoing = []
    emit()
  })

  return () => {
    unsubIncoming()
    unsubOutgoing()
  }
}
