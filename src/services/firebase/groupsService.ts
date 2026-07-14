import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe
} from 'firebase/firestore'
import { auth, db } from '../../config/firebase'

const DEFAULT_GROUP_NAME = 'My First Group'
const DEFAULT_GROUP_DESCRIPTION = 'Welcome to your first SideFeed group.'

export type FirestoreGroup = {
  id: string
  name: string
  description?: string
  image?: string
  imageUrl?: string
  imagePath?: string
  imageWidth?: number
  imageHeight?: number
  imageMimeType?: string
  ownerId?: string
  adminId?: string
  memberIds: string[]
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

export type AddMembersResult = {
  addedUserIds: string[]
  alreadyMemberIds: string[]
  missingUserIds: string[]
}

type GroupServiceErrorCode =
  | 'not-authenticated'
  | 'group-not-found'
  | 'not-group-member'
  | 'not-group-admin'
  | 'invalid-selection'
  | 'nothing-to-add'
  | 'cannot-remove-admin'
  | 'target-not-member'

export class GroupServiceError extends Error {
  code: GroupServiceErrorCode

  constructor(code: GroupServiceErrorCode, message: string) {
    super(message)
    this.code = code
  }
}

const groupsCol = collection(db, 'groups')
const usersCol = collection(db, 'users')
const defaultGroupBootstrapLocks = new Map<string, Promise<FirestoreGroup>>()

function requireUid() {
  const uid = auth.currentUser?.uid
  if (!uid) throw new GroupServiceError('not-authenticated', 'You must be authenticated.')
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

function dedupeIds(ids: string[]) {
  return Array.from(new Set(ids.map(id => String(id).trim()).filter(Boolean)))
}

function normalizeGroup(docId: string, raw: Partial<FirestoreGroup>): FirestoreGroup {
  const initialMemberIds = dedupeIds(Array.isArray(raw.memberIds) ? raw.memberIds : [])
  const adminId = String(raw.adminId || raw.ownerId || initialMemberIds[0] || '').trim()
  const memberIds = adminId && !initialMemberIds.includes(adminId)
    ? [...initialMemberIds, adminId]
    : initialMemberIds

  return {
    id: raw.id || docId,
    name: raw.name || 'New Group',
    description: raw.description || '',
    image: raw.image || '',
    imageUrl: raw.imageUrl || '',
    imagePath: raw.imagePath || '',
    imageWidth: typeof raw.imageWidth === 'number' ? raw.imageWidth : undefined,
    imageHeight: typeof raw.imageHeight === 'number' ? raw.imageHeight : undefined,
    imageMimeType: raw.imageMimeType || '',
    ownerId: raw.ownerId || adminId,
    adminId,
    memberIds,
    inviteCode: raw.inviteCode || '',
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt
  }
}

async function getGroupsForUser(uid: string) {
  const [membershipGroups, ownerGroups] = await Promise.all([
    getDocs(query(groupsCol, where('memberIds', 'array-contains', uid))),
    getDocs(query(groupsCol, where('ownerId', '==', uid)))
  ])

  const byId = new Map<string, FirestoreGroup>()
  for (const docSnap of [...membershipGroups.docs, ...ownerGroups.docs]) {
    byId.set(docSnap.id, normalizeGroup(docSnap.id, docSnap.data() as Partial<FirestoreGroup>))
  }

  return Array.from(byId.values()).sort((left, right) => {
    const createdAtDiff = getCreatedAtMillis(left.createdAt) - getCreatedAtMillis(right.createdAt)
    if (createdAtDiff !== 0) return createdAtDiff
    return left.id.localeCompare(right.id)
  })
}

async function getGroupsAdministeredByUser(uid: string) {
  const [adminGroups, ownerGroups] = await Promise.all([
    getDocs(query(groupsCol, where('adminId', '==', uid))),
    getDocs(query(groupsCol, where('ownerId', '==', uid)))
  ])

  const byId = new Map<string, FirestoreGroup>()
  for (const docSnap of [...adminGroups.docs, ...ownerGroups.docs]) {
    byId.set(docSnap.id, normalizeGroup(docSnap.id, docSnap.data() as Partial<FirestoreGroup>))
  }

  return Array.from(byId.values()).sort((left, right) => {
    const createdAtDiff = getCreatedAtMillis(left.createdAt) - getCreatedAtMillis(right.createdAt)
    if (createdAtDiff !== 0) return createdAtDiff
    return left.id.localeCompare(right.id)
  })
}

export async function createGroup(payload: {
  name: string
  description?: string
  image?: string
  imageUrl?: string
  imagePath?: string
  imageWidth?: number
  imageHeight?: number
  imageMimeType?: string
}) {
  const uid = requireUid()
  const groupRef = doc(groupsCol)
  const groupId = groupRef.id

  const groupData: FirestoreGroup = {
    id: groupId,
    name: payload.name.trim() || 'New Group',
    description: payload.description?.trim() || '',
    image: payload.image || '',
    imageUrl: payload.imageUrl || '',
    imagePath: payload.imagePath || '',
    imageWidth: payload.imageWidth,
    imageHeight: payload.imageHeight,
    imageMimeType: payload.imageMimeType || '',
    ownerId: uid,
    adminId: uid,
    memberIds: [uid],
    inviteCode: randomInviteCode(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }

  await setDoc(groupRef, groupData)
  return groupData
}

export async function getOwnedGroupsForCurrentUser() {
  const uid = requireUid()
  return getGroupsAdministeredByUser(uid)
}

export async function updateGroup(groupId: string, patch: Partial<Pick<FirestoreGroup, 'name' | 'description' | 'imageUrl' | 'imagePath' | 'imageWidth' | 'imageHeight' | 'imageMimeType' | 'inviteCode'>>) {
  const uid = requireUid()
  const groupRef = doc(db, 'groups', groupId)
  const snapshot = await getDoc(groupRef)
  if (!snapshot.exists()) throw new GroupServiceError('group-not-found', 'Group does not exist.')

  const group = normalizeGroup(snapshot.id, snapshot.data() as Partial<FirestoreGroup>)
  if (group.adminId !== uid) throw new GroupServiceError('not-group-admin', 'Only the group administrator can update group details.')

  const updatePayload: Partial<Pick<FirestoreGroup, 'name' | 'description' | 'imageUrl' | 'imagePath' | 'imageWidth' | 'imageHeight' | 'imageMimeType' | 'inviteCode'>> = {}
  if (typeof patch.name === 'string') updatePayload.name = patch.name
  if (typeof patch.description === 'string') updatePayload.description = patch.description
  if (typeof patch.imageUrl === 'string') updatePayload.imageUrl = patch.imageUrl
  if (typeof patch.imagePath === 'string') updatePayload.imagePath = patch.imagePath
  if (typeof patch.imageWidth === 'number') updatePayload.imageWidth = patch.imageWidth
  if (typeof patch.imageHeight === 'number') updatePayload.imageHeight = patch.imageHeight
  if (typeof patch.imageMimeType === 'string') updatePayload.imageMimeType = patch.imageMimeType
  if (typeof patch.inviteCode === 'string') updatePayload.inviteCode = patch.inviteCode

  await updateDoc(groupRef, {
    ...updatePayload,
    updatedAt: serverTimestamp()
  })
}

export async function deleteGroup(groupId: string) {
  const uid = requireUid()
  const groupRef = doc(db, 'groups', groupId)
  const snapshot = await getDoc(groupRef)
  if (!snapshot.exists()) return

  const group = normalizeGroup(snapshot.id, snapshot.data() as Partial<FirestoreGroup>)
  if (group.adminId !== uid) throw new GroupServiceError('not-group-admin', 'Only the group administrator can delete this group.')

  await deleteDoc(groupRef)
}

export async function addMembersToGroup(groupId: string, rawUserIds: string[]): Promise<AddMembersResult> {
  const callerUid = requireUid()
  const selectedUserIds = dedupeIds(rawUserIds).filter(userId => userId !== callerUid)
  if (selectedUserIds.length === 0) {
    throw new GroupServiceError('invalid-selection', 'Select at least one person to add.')
  }

  const result = await runTransaction(db, async transaction => {
    const groupRef = doc(db, 'groups', groupId)
    const groupSnap = await transaction.get(groupRef)
    if (!groupSnap.exists()) {
      throw new GroupServiceError('group-not-found', 'This group no longer exists.')
    }

    const group = normalizeGroup(groupSnap.id, groupSnap.data() as Partial<FirestoreGroup>)
    if (!group.memberIds.includes(callerUid)) {
      throw new GroupServiceError('not-group-member', 'You are no longer a member of this group.')
    }

    const validUserIds: string[] = []
    const missingUserIds: string[] = []
    for (const userId of selectedUserIds) {
      const userSnap = await transaction.get(doc(usersCol, userId))
      if (userSnap.exists()) validUserIds.push(userId)
      else missingUserIds.push(userId)
    }

    const alreadyMemberIds = validUserIds.filter(userId => group.memberIds.includes(userId))
    const addedUserIds = validUserIds.filter(userId => !group.memberIds.includes(userId))

    if (addedUserIds.length > 0) {
      transaction.update(groupRef, {
        memberIds: arrayUnion(...addedUserIds),
        updatedAt: serverTimestamp()
      })
    }

    return {
      addedUserIds,
      alreadyMemberIds,
      missingUserIds
    }
  })

  if (result.addedUserIds.length === 0) {
    throw new GroupServiceError('nothing-to-add', 'Everyone selected is already in the group or unavailable.')
  }

  return result
}

export async function addMemberToGroup(groupId: string, userId: string, _role: FirestoreGroupMember['role'] = 'member') {
  const result = await addMembersToGroup(groupId, [userId])
  return result.addedUserIds[0]
}

export async function removeMemberFromGroup(groupId: string, userId: string) {
  const callerUid = requireUid()

  await runTransaction(db, async transaction => {
    const groupRef = doc(db, 'groups', groupId)
    const groupSnap = await transaction.get(groupRef)
    if (!groupSnap.exists()) {
      throw new GroupServiceError('group-not-found', 'This group no longer exists.')
    }

    const group = normalizeGroup(groupSnap.id, groupSnap.data() as Partial<FirestoreGroup>)
    if (!group.memberIds.includes(callerUid)) {
      throw new GroupServiceError('not-group-member', 'You are no longer a member of this group.')
    }

    if (!group.memberIds.includes(userId)) {
      throw new GroupServiceError('target-not-member', 'That user is not currently in the group.')
    }

    if (userId === callerUid) {
      if (group.adminId === callerUid) {
        throw new GroupServiceError('cannot-remove-admin', 'Transfer administrator access before leaving this group.')
      }

      transaction.update(groupRef, {
        memberIds: arrayRemove(userId),
        updatedAt: serverTimestamp()
      })
      return
    }

    if (group.adminId !== callerUid) {
      throw new GroupServiceError('not-group-admin', 'Only the group administrator can remove other members.')
    }

    if (group.adminId === userId) {
      throw new GroupServiceError('cannot-remove-admin', 'The group administrator cannot be removed from this action.')
    }

    transaction.update(groupRef, {
      memberIds: arrayRemove(userId),
      updatedAt: serverTimestamp()
    })
  })
}

export async function transferGroupAdmin(groupId: string, newAdminId: string) {
  const callerUid = requireUid()

  await runTransaction(db, async transaction => {
    const groupRef = doc(db, 'groups', groupId)
    const groupSnap = await transaction.get(groupRef)
    if (!groupSnap.exists()) {
      throw new GroupServiceError('group-not-found', 'This group no longer exists.')
    }

    const group = normalizeGroup(groupSnap.id, groupSnap.data() as Partial<FirestoreGroup>)
    if (group.adminId !== callerUid) {
      throw new GroupServiceError('not-group-admin', 'Only the current group administrator can transfer admin access.')
    }

    if (!group.memberIds.includes(newAdminId)) {
      throw new GroupServiceError('target-not-member', 'Choose an existing group member as the new administrator.')
    }

    if (newAdminId === callerUid) return

    transaction.update(groupRef, {
      adminId: newAdminId,
      ownerId: newAdminId,
      updatedAt: serverTimestamp()
    })
  })
}

export async function setMemberRole(groupId: string, userId: string, role: FirestoreGroupMember['role']) {
  if (role !== 'admin') {
    throw new Error('Only administrator transfer is supported in this version.')
  }
  await transferGroupAdmin(groupId, userId)
}

export async function leaveGroup(groupId: string) {
  const uid = requireUid()
  await removeMemberFromGroup(groupId, uid)
}

export async function joinGroupByInviteCode(inviteCode: string) {
  const uid = requireUid()
  const normalized = inviteCode.trim().toUpperCase()
  if (!normalized) throw new GroupServiceError('invalid-selection', 'Invite code is required.')

  const matches = await getDocs(query(groupsCol, where('inviteCode', '==', normalized), limit(1)))
  if (matches.empty) throw new GroupServiceError('group-not-found', 'Invite code not found.')

  const groupRef = matches.docs[0].ref
  await updateDoc(groupRef, {
    memberIds: arrayUnion(uid),
    updatedAt: serverTimestamp()
  })

  return groupRef.id
}

async function ensureDefaultGroupForUserInternal(uid: string) {
  const groups = await getGroupsForUser(uid)
  if (groups.length > 0) {
    return groups[0]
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
  const administeredGroups = await getGroupsAdministeredByUser(uid)
  const defaultGroups = administeredGroups.filter(group => group.name.trim() === DEFAULT_GROUP_NAME)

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

  let memberGroups: FirestoreGroup[] = []
  let ownerGroups: FirestoreGroup[] = []

  const emit = () => {
    const byId = new Map<string, FirestoreGroup>()
    for (const group of [...memberGroups, ...ownerGroups]) {
      byId.set(group.id, group)
    }

    const merged = Array.from(byId.values()).sort((left, right) => {
      const createdAtDiff = getCreatedAtMillis(left.createdAt) - getCreatedAtMillis(right.createdAt)
      if (createdAtDiff !== 0) return createdAtDiff
      return left.id.localeCompare(right.id)
    })

    onChange(merged)
  }

  const unsubscribeMembers = onSnapshot(query(groupsCol, where('memberIds', 'array-contains', uid)), snapshot => {
    memberGroups = snapshot.docs.map(docSnap => normalizeGroup(docSnap.id, docSnap.data() as Partial<FirestoreGroup>))
    emit()
  }, error => {
    console.error('listenToUserGroups member snapshot failed', error)
    memberGroups = []
    emit()
  })

  const unsubscribeOwners = onSnapshot(query(groupsCol, where('ownerId', '==', uid)), snapshot => {
    ownerGroups = snapshot.docs.map(docSnap => normalizeGroup(docSnap.id, docSnap.data() as Partial<FirestoreGroup>))
    emit()
  }, error => {
    console.error('listenToUserGroups owner snapshot failed', error)
    ownerGroups = []
    emit()
  })

  return () => {
    unsubscribeMembers()
    unsubscribeOwners()
  }
}

export function listenToGroupMembers(groupId: string, onChange: (members: FirestoreGroupMember[]) => void): Unsubscribe {
  if (!groupId) {
    onChange([])
    return () => undefined
  }

  return onSnapshot(doc(db, 'groups', groupId), snapshot => {
    if (!snapshot.exists()) {
      onChange([])
      return
    }

    const group = normalizeGroup(snapshot.id, snapshot.data() as Partial<FirestoreGroup>)
    const members = group.memberIds.map(memberId => ({
      id: memberDocId(group.id, memberId),
      groupId: group.id,
      userId: memberId,
      role: memberId === group.adminId ? 'owner' : 'member',
      joinedAt: group.updatedAt
    } satisfies FirestoreGroupMember))

    onChange(members)
  }, error => {
    console.error('listenToGroupMembers failed', error)
    onChange([])
  })
}
