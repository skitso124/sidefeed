import {
  collection,
  deleteDoc,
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
  writeBatch,
  type Unsubscribe,
  documentId
} from 'firebase/firestore'
import { auth, db } from '../../config/firebase'

const DEFAULT_GROUP_NAME = 'My First Group'
const DEFAULT_GROUP_DESCRIPTION = 'Welcome to your first SideFeed group.'

export type FirestoreGroup = {
  id: string
  name: string
  description?: string
  image?: string
  ownerId: string
  inviteCode: string
  createdAt?: unknown
  updatedAt?: unknown
}

export type FirestoreGroupMember = {
  id: string
  groupId: string
  userId: string
  role: 'owner' | 'admin' | 'member'
  joinedAt?: unknown
}

const groupsCol = collection(db, 'groups')
const groupMembersCol = collection(db, 'groupMembers')
const defaultGroupBootstrapLocks = new Map<string, Promise<FirestoreGroup>>()

function requireUid() {
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('You must be authenticated.')
  return uid
}

function randomInviteCode() {
  return Math.random().toString(36).slice(2, 8).toUpperCase()
}

function memberDocId(groupId: string, userId: string) {
  return `${groupId}_${userId}`
}

function getCreatedAtMillis(value: unknown) {
  if (!value) return 0
  if (typeof value === 'string') {
    const parsed = Date.parse(value)
    return Number.isNaN(parsed) ? 0 : parsed
  }
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate?: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().getTime()
  }
  return 0
}

async function getGroupsOwnedByUser(uid: string) {
  const ownedGroups = await getDocs(query(groupsCol, where('ownerId', '==', uid)))
  return ownedGroups.docs
    .map(docSnap => {
      const data = docSnap.data() as FirestoreGroup
      return { ...data, id: data.id || docSnap.id }
    })
    .sort((left, right) => {
      const createdAtDiff = getCreatedAtMillis(left.createdAt) - getCreatedAtMillis(right.createdAt)
      if (createdAtDiff !== 0) return createdAtDiff
      return left.id.localeCompare(right.id)
    })
}

export async function createGroup(payload: { name: string; description?: string; image?: string }) {
  const uid = requireUid()
  const groupRef = doc(groupsCol)
  const groupId = groupRef.id

  const groupData: FirestoreGroup = {
    id: groupId,
    name: payload.name.trim() || 'New Group',
    description: payload.description?.trim() || '',
    image: payload.image || '',
    ownerId: uid,
    inviteCode: randomInviteCode(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }

  const membership: FirestoreGroupMember = {
    id: memberDocId(groupId, uid),
    groupId,
    userId: uid,
    role: 'owner',
    joinedAt: serverTimestamp()
  }

  const batch = writeBatch(db)
  batch.set(groupRef, groupData)
  batch.set(doc(groupMembersCol, membership.id), membership)
  await batch.commit()

  return groupData
}

export async function getOwnedGroupsForCurrentUser() {
  const uid = requireUid()
  return getGroupsOwnedByUser(uid)
}

export async function updateGroup(groupId: string, patch: Partial<Pick<FirestoreGroup, 'name' | 'description' | 'image' | 'inviteCode'>>) {
  const uid = requireUid()
  const groupRef = doc(db, 'groups', groupId)
  const snapshot = await getDoc(groupRef)
  if (!snapshot.exists()) throw new Error('Group does not exist.')

  const group = snapshot.data() as FirestoreGroup
  if (group.ownerId !== uid) throw new Error('Only owner can update group.')

  await updateDoc(groupRef, {
    ...patch,
    updatedAt: serverTimestamp()
  })
}

export async function deleteGroup(groupId: string) {
  const uid = requireUid()
  const groupRef = doc(db, 'groups', groupId)
  const snapshot = await getDoc(groupRef)
  if (!snapshot.exists()) return

  const group = snapshot.data() as FirestoreGroup
  if (group.ownerId !== uid) throw new Error('Only owner can delete group.')

  const memberDocs = await getDocs(query(groupMembersCol, where('groupId', '==', groupId)))

  const batch = writeBatch(db)
  batch.delete(groupRef)
  memberDocs.docs.forEach(member => batch.delete(member.ref))
  await batch.commit()
}

export async function addMemberToGroup(groupId: string, userId: string, role: FirestoreGroupMember['role'] = 'member') {
  const callerUid = requireUid()
  const callerMembership = await getDoc(doc(groupMembersCol, memberDocId(groupId, callerUid)))
  if (!callerMembership.exists()) throw new Error('You are not a member of this group.')

  const callerRole = (callerMembership.data() as FirestoreGroupMember).role
  if (!(callerRole === 'owner' || callerRole === 'admin')) throw new Error('Only owner/admin can add members.')

  const newMember: FirestoreGroupMember = {
    id: memberDocId(groupId, userId),
    groupId,
    userId,
    role,
    joinedAt: serverTimestamp()
  }

  await setDoc(doc(groupMembersCol, newMember.id), newMember, { merge: true })
}

export async function removeMemberFromGroup(groupId: string, userId: string) {
  const callerUid = requireUid()
  const callerMembership = await getDoc(doc(groupMembersCol, memberDocId(groupId, callerUid)))
  if (!callerMembership.exists()) throw new Error('You are not a member of this group.')

  const callerRole = (callerMembership.data() as FirestoreGroupMember).role
  if (!(callerRole === 'owner' || callerRole === 'admin') && callerUid !== userId) {
    throw new Error('No permission to remove this member.')
  }

  await deleteDoc(doc(groupMembersCol, memberDocId(groupId, userId)))
}

export async function setMemberRole(groupId: string, userId: string, role: FirestoreGroupMember['role']) {
  const callerUid = requireUid()
  const callerMembership = await getDoc(doc(groupMembersCol, memberDocId(groupId, callerUid)))
  if (!callerMembership.exists()) throw new Error('You are not a member of this group.')

  const callerRole = (callerMembership.data() as FirestoreGroupMember).role
  if (!(callerRole === 'owner' || callerRole === 'admin')) throw new Error('Only owner/admin can update roles.')

  await setDoc(doc(groupMembersCol, memberDocId(groupId, userId)), {
    id: memberDocId(groupId, userId),
    groupId,
    userId,
    role,
    joinedAt: serverTimestamp()
  }, { merge: true })
}

export async function leaveGroup(groupId: string) {
  const uid = requireUid()
  const memberRef = doc(groupMembersCol, memberDocId(groupId, uid))
  const groupRef = doc(db, 'groups', groupId)
  const groupSnap = await getDoc(groupRef)
  if (!groupSnap.exists()) return

  const group = groupSnap.data() as FirestoreGroup
  if (group.ownerId === uid) throw new Error('Owner cannot leave. Transfer ownership or delete group.')

  await deleteDoc(memberRef)
}

export async function joinGroupByInviteCode(inviteCode: string) {
  const uid = requireUid()
  const normalized = inviteCode.trim().toUpperCase()
  if (!normalized) throw new Error('Invite code is required.')

  const matches = await getDocs(query(groupsCol, where('inviteCode', '==', normalized), limit(1)))
  if (matches.empty) throw new Error('Invite code not found.')

  const group = matches.docs[0].data() as FirestoreGroup
  await setDoc(doc(groupMembersCol, memberDocId(group.id, uid)), {
    id: memberDocId(group.id, uid),
    groupId: group.id,
    userId: uid,
    role: 'member',
    joinedAt: serverTimestamp()
  }, { merge: true })

  return group.id
}

async function ensureDefaultGroupForUserInternal(uid: string) {
  const ownedGroups = await getGroupsOwnedByUser(uid)
  if (ownedGroups.length > 0) {
    const oldestGroup = ownedGroups[0]
    await setDoc(doc(groupMembersCol, memberDocId(oldestGroup.id, uid)), {
      id: memberDocId(oldestGroup.id, uid),
      groupId: oldestGroup.id,
      userId: uid,
      role: 'owner',
      joinedAt: serverTimestamp()
    }, { merge: true })
    return oldestGroup
  }

  return createGroup({
    name: DEFAULT_GROUP_NAME,
    description: DEFAULT_GROUP_DESCRIPTION
  })
}

export async function ensureDefaultGroupForUser() {
  const uid = requireUid()
  const pending = defaultGroupBootstrapLocks.get(uid)
  if (pending) return pending

  const bootstrap = ensureDefaultGroupForUserInternal(uid).finally(() => {
    defaultGroupBootstrapLocks.delete(uid)
  })

  defaultGroupBootstrapLocks.set(uid, bootstrap)
  return bootstrap
}

export async function cleanupDuplicateDefaultGroups() {
  const uid = requireUid()
  const ownedGroups = await getGroupsOwnedByUser(uid)
  const defaultGroups = ownedGroups.filter(group => group.name.trim() === DEFAULT_GROUP_NAME)

  if (defaultGroups.length <= 1) {
    return {
      keptGroup: defaultGroups[0] || null,
      deletedGroupIds: [] as string[]
    }
  }

  const [keptGroup, ...duplicates] = defaultGroups
  for (const duplicate of duplicates) {
    await deleteGroup(duplicate.id)
  }

  return {
    keptGroup,
    deletedGroupIds: duplicates.map(group => group.id)
  }
}

export function listenToUserGroups(uid: string, onChange: (groups: FirestoreGroup[]) => void): Unsubscribe {
  if (!uid) {
    onChange([])
    return () => undefined
  }

  const membershipQuery = query(groupMembersCol, where('userId', '==', uid))

  return onSnapshot(membershipQuery, async membershipSnapshot => {
    try {
      const groupIds = membershipSnapshot.docs.map(docSnap => (docSnap.data() as FirestoreGroupMember).groupId)
      if (groupIds.length === 0) {
        onChange([])
        return
      }

      const chunks: string[][] = []
      for (let i = 0; i < groupIds.length; i += 10) {
        chunks.push(groupIds.slice(i, i + 10))
      }

      const docs = await Promise.all(chunks.map(chunk => getDocs(query(groupsCol, where(documentId(), 'in', chunk)))))
      const groups = docs.flatMap(snap => snap.docs.map(docSnap => {
        const data = docSnap.data() as FirestoreGroup
        return { ...data, id: data.id || docSnap.id }
      }))

      onChange(groups)
    } catch (error) {
      console.error('listenToUserGroups failed', error)
      onChange([])
    }
  }, error => {
    console.error('listenToUserGroups snapshot failed', error)
    onChange([])
  })
}

export function listenToGroupMembers(groupId: string, onChange: (members: FirestoreGroupMember[]) => void): Unsubscribe {
  if (!groupId) {
    onChange([])
    return () => undefined
  }

  const membersQuery = query(groupMembersCol, where('groupId', '==', groupId))
  return onSnapshot(membersQuery, snapshot => {
    onChange(snapshot.docs.map(docSnap => docSnap.data() as FirestoreGroupMember))
  }, error => {
    console.error('listenToGroupMembers failed', error)
    onChange([])
  })
}
