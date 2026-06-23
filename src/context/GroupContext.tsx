import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { Timestamp } from 'firebase/firestore'
import type { Group, User } from '../types'
import { useProfile } from './ProfileContext'
import { useFriends } from './FriendsContext'
import { useAuth } from './AuthContext'
import {
  addMemberToGroup,
  cleanupDuplicateDefaultGroups as cleanupDuplicateDefaultFirestoreGroups,
  createGroup as createFirestoreGroup,
  deleteGroup as deleteFirestoreGroup,
  ensureDefaultGroupForUser,
  joinGroupByInviteCode,
  leaveGroup as leaveFirestoreGroup,
  listenToGroupMembers,
  listenToUserGroups,
  removeMemberFromGroup,
  setMemberRole,
  updateGroup as updateFirestoreGroup,
  type FirestoreGroup,
  type FirestoreGroupMember
} from '../services/firebase/groupsService'

type CreateGroupPayload = {
  name: string
  description: string
  image?: string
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
  removeMember: (groupId: string, userId: string) => Promise<void>
  promoteAdmin: (groupId: string, userId: string) => Promise<void>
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

export function GroupProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const { asUser } = useProfile()
  const { users } = useFriends()
  const [groupDocs, setGroupDocs] = useState<FirestoreGroup[]>([])
  const [membersByGroup, setMembersByGroup] = useState<Record<string, FirestoreGroupMember[]>>({})
  const [currentGroupId, setCurrentGroupId] = useState<string>('')

  useEffect(() => {
    if (!user) {
      setGroupDocs([])
      setMembersByGroup({})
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
      setMembersByGroup({})
      setCurrentGroupId('')
      return
    }

    if (!groupDocs.some(group => group.id === currentGroupId)) {
      setCurrentGroupId(groupDocs[0].id)
    }

    const unsubscribers = groupDocs.map(group =>
      listenToGroupMembers(group.id, members => {
        setMembersByGroup(prev => ({ ...prev, [group.id]: members }))
      })
    )

    return () => {
      unsubscribers.forEach(unsub => unsub())
    }
  }, [groupDocs, currentGroupId])

  const groups = useMemo<Group[]>(() => {
    return groupDocs.map(group => {
      const memberships = membersByGroup[group.id] || []
      const memberIds = memberships.map(member => member.userId)
      const adminIds = memberships.filter(member => member.role === 'admin' || member.role === 'owner').map(member => member.userId)
      return {
        id: group.id,
        name: group.name,
        description: group.description || '',
        image: group.image || '',
        ownerId: group.ownerId,
        memberIds,
        adminIds,
        inviteCode: group.inviteCode,
        createdAt: toIso(group.createdAt),
        settings: {
          allowDirectJoin: false,
          requireAdminApproval: true
        }
      }
    })
  }, [groupDocs, membersByGroup])

  const currentGroup = useMemo(() => groups.find(group => group.id === currentGroupId) || null, [groups, currentGroupId])

  const allUsers = useMemo<User[]>(() => {
    const others = users.filter(candidate => String(candidate.id) !== String(asUser.id))
    return [asUser, ...others]
  }, [users, asUser])

  const value = useMemo<GroupContextValue>(() => ({
    groups,
    currentGroup,
    allUsers,
    createGroup: async ({ name, description, image, inviteFriendIds }) => {
      const created = await createFirestoreGroup({ name, description, image })
      if (inviteFriendIds && inviteFriendIds.length > 0) {
        await Promise.all(inviteFriendIds.map(friendId => addMemberToGroup(created.id, String(friendId), 'member').catch(() => undefined)))
      }
      setCurrentGroupId(created.id)
      return {
        id: created.id,
        name: created.name,
        description: created.description || '',
        image: created.image || '',
        ownerId: created.ownerId,
        memberIds: [created.ownerId],
        adminIds: [created.ownerId],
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
      try {
        await leaveFirestoreGroup(groupId)
      } catch (error) {
        console.error('leaveGroup failed', error)
      }
    },
    deleteGroup: async (groupId: string) => {
      try {
        await deleteFirestoreGroup(groupId)
      } catch (error) {
        console.error('deleteGroup failed', error)
      }
    },
    switchGroup: (groupId: string) => {
      setCurrentGroupId(groupId)
    },
    updateGroup: async (groupId: string, patch: Partial<Group>) => {
      try {
        await updateFirestoreGroup(groupId, {
          name: patch.name,
          description: patch.description,
          image: patch.image,
          inviteCode: patch.inviteCode
        })
      } catch (error) {
        console.error('updateGroup failed', error)
      }
    },
    inviteMemberToGroup: async (groupId: string, userId: string) => {
      try {
        await addMemberToGroup(groupId, userId, 'member')
        return true
      } catch (error) {
        console.error('inviteMemberToGroup failed', error)
        return false
      }
    },
    removeMember: async (groupId: string, userId: string) => {
      try {
        await removeMemberFromGroup(groupId, userId)
      } catch (error) {
        console.error('removeMember failed', error)
      }
    },
    promoteAdmin: async (groupId: string, userId: string) => {
      try {
        await setMemberRole(groupId, userId, 'admin')
      } catch (error) {
        console.error('promoteAdmin failed', error)
      }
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
