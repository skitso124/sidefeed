import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { Timestamp } from 'firebase/firestore'
import type { Group, User } from '../types'
import { useProfile } from './ProfileContext'
import { useFriends } from './FriendsContext'
import { useAuth } from './AuthContext'
import {
  addMemberToGroup,
  addMembersToGroup,
  cleanupDuplicateDefaultGroups as cleanupDuplicateDefaultFirestoreGroups,
  createGroup as createFirestoreGroup,
  deleteGroup as deleteFirestoreGroup,
  ensureDefaultGroupForUser,
  joinGroupByInviteCode,
  leaveGroup as leaveFirestoreGroup,
  listenToUserGroups,
  removeMemberFromGroup,
  transferGroupAdmin,
  updateGroup as updateFirestoreGroup,
  type AddMembersResult,
  type FirestoreGroup
} from '../services/firebase/groupsService'

type CreateGroupPayload = {
  name: string
  description: string
  image?: string
  imageUrl?: string
  imagePath?: string
  imageWidth?: number
  imageHeight?: number
  imageMimeType?: string
  inviteFriendIds?: string[]
}

type GroupContextValue = {
  groups: Group[]
  currentGroup: Group | null
  allUsers: User[]
  createGroup: (payload: CreateGroupPayload) => Promise<Group>
  joinGroup: (inviteCodeOrGroupId: string) => Promise<boolean>
  leaveGroup: (groupId: string) => Promise<void>
  deleteGroup: (groupId: string) => Promise<void>
  switchGroup: (groupId: string) => void
  updateGroup: (groupId: string, patch: Partial<Group>) => Promise<void>
  inviteMemberToGroup: (groupId: string, userId: string) => Promise<boolean>
  addPeopleToGroup: (groupId: string, userIds: string[]) => Promise<AddMembersResult>
  removeMember: (groupId: string, userId: string) => Promise<void>
  promoteAdmin: (groupId: string, userId: string) => Promise<void>
  transferAdmin: (groupId: string, userId: string) => Promise<void>
  generateInviteLink: (groupId: string) => Promise<string>
  cleanupDuplicateDefaultGroups: () => Promise<{ keptGroupId: string | null; deletedGroupIds: string[] }>
}

const GroupContext = createContext<GroupContextValue | undefined>(undefined)

function toIso(value: unknown): string {
  if (!value) return new Date().toISOString()
  if (value instanceof Timestamp) return value.toDate().toISOString()
  if (typeof value === 'string') return value
  return new Date().toISOString()
}

function randomInviteCode() {
  return Math.random().toString(36).slice(2, 8).toUpperCase()
}

function dedupeIds(ids: string[]) {
  return Array.from(new Set(ids.map(id => String(id).trim()).filter(Boolean)))
}

export function GroupProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const { asUser } = useProfile()
  const { users } = useFriends()
  const [groupDocs, setGroupDocs] = useState<FirestoreGroup[]>([])
  const [currentGroupId, setCurrentGroupId] = useState<string>('')

  useEffect(() => {
    if (!user) {
      setGroupDocs([])
      setCurrentGroupId('')
      return
    }

    let isActive = true

    ensureDefaultGroupForUser()
      .then(group => {
        if (!isActive) return
        setCurrentGroupId(prev => prev || group.id)
      })
      .catch(error => {
        console.error('Failed to ensure default group', error)
      })

    const unsubscribe = listenToUserGroups(user.uid, groups => {
      setGroupDocs(groups)
    })

    return () => {
      isActive = false
      unsubscribe()
    }
  }, [user])

  useEffect(() => {
    if (groupDocs.length === 0) {
      setCurrentGroupId('')
      return
    }

    if (!groupDocs.some(group => group.id === currentGroupId)) {
      setCurrentGroupId(groupDocs[0].id)
    }
  }, [groupDocs, currentGroupId])

  const groups = useMemo<Group[]>(() => {
    return groupDocs.map(group => {
      const adminId = String(group.adminId || group.ownerId || '')
      const memberIds = dedupeIds(group.memberIds || [])
      const safeMemberIds = adminId && !memberIds.includes(adminId) ? [...memberIds, adminId] : memberIds
      return {
        id: group.id,
        name: group.name,
        description: group.description || '',
        image: group.imageUrl || group.image || '',
        imageUrl: group.imageUrl || '',
        imagePath: group.imagePath || '',
        imageWidth: group.imageWidth,
        imageHeight: group.imageHeight,
        imageMimeType: group.imageMimeType || '',
        ownerId: String(group.ownerId || adminId),
        adminId,
        memberIds: safeMemberIds,
        adminIds: adminId ? [adminId] : [],
        inviteCode: group.inviteCode,
        createdAt: toIso(group.createdAt),
        settings: {
          allowDirectJoin: false,
          requireAdminApproval: true
        }
      }
    })
  }, [groupDocs])

  const currentGroup = useMemo(() => groups.find(group => group.id === currentGroupId) || null, [groups, currentGroupId])

  const allUsers = useMemo<User[]>(() => {
    const others = users.filter(candidate => String(candidate.id) !== String(asUser.id))
    return [asUser, ...others]
  }, [users, asUser])

  const value = useMemo<GroupContextValue>(() => ({
    groups,
    currentGroup,
    allUsers,
    createGroup: async ({ name, description, image, imageUrl, imagePath, imageWidth, imageHeight, imageMimeType, inviteFriendIds }) => {
      const created = await createFirestoreGroup({ name, description, image, imageUrl, imagePath, imageWidth, imageHeight, imageMimeType })
      if (inviteFriendIds && inviteFriendIds.length > 0) {
        await Promise.all(inviteFriendIds.map(friendId => addMemberToGroup(created.id, String(friendId), 'member').catch(() => undefined)))
      }
      setCurrentGroupId(created.id)
      return {
        id: created.id,
        name: created.name,
        description: created.description || '',
        image: created.imageUrl || created.image || '',
        imageUrl: created.imageUrl || '',
        imagePath: created.imagePath || '',
        imageWidth: created.imageWidth,
        imageHeight: created.imageHeight,
        imageMimeType: created.imageMimeType || '',
        ownerId: String(created.ownerId || created.adminId || ''),
        adminId: String(created.adminId || created.ownerId || ''),
        memberIds: dedupeIds(created.memberIds || [String(created.adminId || created.ownerId || '')]),
        adminIds: [String(created.adminId || created.ownerId || '')],
        inviteCode: created.inviteCode,
        createdAt: toIso(created.createdAt),
        settings: {
          allowDirectJoin: false,
          requireAdminApproval: true
        }
      }
    },
    joinGroup: async (inviteCodeOrGroupId: string) => {
      try {
        const groupId = inviteCodeOrGroupId.includes('-')
          ? inviteCodeOrGroupId
          : await joinGroupByInviteCode(inviteCodeOrGroupId)
        setCurrentGroupId(groupId)
        return true
      } catch (error) {
        console.error('joinGroup failed', error)
        return false
      }
    },
    leaveGroup: async (groupId: string) => {
      await leaveFirestoreGroup(groupId)
    },
    deleteGroup: async (groupId: string) => {
      await deleteFirestoreGroup(groupId)
    },
    switchGroup: (groupId: string) => {
      setCurrentGroupId(groupId)
    },
    updateGroup: async (groupId: string, patch: Partial<Group>) => {
      await updateFirestoreGroup(groupId, {
        name: patch.name,
        description: patch.description,
        imageUrl: patch.imageUrl,
        imagePath: patch.imagePath,
        imageWidth: patch.imageWidth,
        imageHeight: patch.imageHeight,
        imageMimeType: patch.imageMimeType,
        inviteCode: patch.inviteCode
      })
    },
    inviteMemberToGroup: async (groupId: string, userId: string) => {
      try {
        const result = await addMembersToGroup(groupId, [userId])
        return result.addedUserIds.length > 0
      } catch (error) {
        console.error('inviteMemberToGroup failed', error)
        return false
      }
    },
    addPeopleToGroup: async (groupId: string, userIds: string[]) => {
      return addMembersToGroup(groupId, userIds)
    },
    removeMember: async (groupId: string, userId: string) => {
      await removeMemberFromGroup(groupId, userId)
    },
    promoteAdmin: async (groupId: string, userId: string) => {
      await transferGroupAdmin(groupId, userId)
    },
    transferAdmin: async (groupId: string, userId: string) => {
      await transferGroupAdmin(groupId, userId)
    },
    generateInviteLink: async (groupId: string) => {
      const inviteCode = randomInviteCode()
      await updateFirestoreGroup(groupId, { inviteCode })
      return `${window.location.origin}/join/${inviteCode}`
    },
    cleanupDuplicateDefaultGroups: async () => {
      const result = await cleanupDuplicateDefaultFirestoreGroups()
      return {
        keptGroupId: result.keptGroup?.id || null,
        deletedGroupIds: result.deletedGroupIds
      }
    }
  }), [groups, currentGroup, allUsers])

  return <GroupContext.Provider value={value}>{children}</GroupContext.Provider>
}

export function useGroups() {
  const context = useContext(GroupContext)
  if (!context) throw new Error('useGroups must be used within GroupProvider')
  return context
}
