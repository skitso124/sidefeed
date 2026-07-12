import React, { useMemo, useState } from 'react'
import { MoreHorizontal, UserPlus, X } from 'lucide-react'
import type { Group, User } from '../types'

type MemberWithRole = User & { groupRole: 'owner' | 'admin' | 'member' }

type AddPeopleResult = {
  addedUserIds: string[]
  alreadyMemberIds: string[]
  missingUserIds: string[]
}

type Props = {
  group: Group
  members: MemberWithRole[]
  searchableUsers: User[]
  currentUserId: string
  onAddPeople: (userIds: string[]) => Promise<AddPeopleResult>
  onRemoveMember: (userId: string) => Promise<void>
  onLeaveGroup: () => Promise<void>
  onTransferAdmin: (userId: string) => Promise<void>
  privacy?: string
}

function initials(name: string) {
  const trimmed = name.trim()
  if (!trimmed) return '?'
  const parts = trimmed.split(/\s+/).slice(0, 2)
  return parts.map(part => part[0]?.toUpperCase() || '').join('')
}

export default function MembersView({
  group,
  members,
  searchableUsers,
  currentUserId,
  onAddPeople,
  onRemoveMember,
  onLeaveGroup,
  onTransferAdmin,
  privacy
}: Props) {
  const [showAddModal, setShowAddModal] = useState(false)
  const [search, setSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [isSubmittingAdd, setIsSubmittingAdd] = useState(false)
  const [pendingMenuForUserId, setPendingMenuForUserId] = useState<string | null>(null)
  const [isLeaving, setIsLeaving] = useState(false)
  const [isTransferringAdmin, setIsTransferringAdmin] = useState(false)
  const [transferTargetId, setTransferTargetId] = useState('')
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const adminId = String(group.adminId || group.ownerId)
  const isCurrentUserAdmin = adminId === currentUserId
  const memberIdSet = useMemo(() => new Set(group.memberIds.map(id => String(id))), [group.memberIds])

  const orderedMembers = useMemo(() => {
    const cloned = [...members]
    cloned.sort((left, right) => {
      const leftId = String(left.id)
      const rightId = String(right.id)
      if (leftId === adminId) return -1
      if (rightId === adminId) return 1
      return left.name.localeCompare(right.name)
    })
    return cloned
  }, [members, adminId])

  const normalizedSearch = search.trim().toLowerCase()
  const filteredUsers = useMemo(() => {
    const pool = searchableUsers.filter(candidate => String(candidate.id) !== currentUserId)
    const filtered = !normalizedSearch
      ? pool
      : pool.filter(candidate => {
        const username = (candidate.username || '').toLowerCase()
        const displayName = (candidate.name || '').toLowerCase()
        const email = (candidate.email || '').toLowerCase()
        return username.includes(normalizedSearch) || displayName.includes(normalizedSearch) || email.includes(normalizedSearch)
      })

    return filtered.slice(0, 30)
  }, [searchableUsers, currentUserId, normalizedSearch])

  const selectedUsers = useMemo(() => {
    const selectedSet = new Set(selectedIds)
    return filteredUsers
      .filter(user => selectedSet.has(String(user.id)))
      .concat(
        searchableUsers.filter(user => selectedSet.has(String(user.id)) && !filteredUsers.some(candidate => String(candidate.id) === String(user.id)))
      )
  }, [selectedIds, filteredUsers, searchableUsers])

  const clearFeedback = () => {
    setStatusMessage(null)
    setErrorMessage(null)
  }

  const toggleSelectUser = (userId: string) => {
    if (memberIdSet.has(userId)) return
    setSelectedIds(prev => prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId])
  }

  const submitAddPeople = async () => {
    if (selectedIds.length === 0 || isSubmittingAdd) return

    clearFeedback()
    setIsSubmittingAdd(true)
    try {
      const result = await onAddPeople(selectedIds)
      const addedCount = result.addedUserIds.length
      const firstAdded = searchableUsers.find(user => String(user.id) === result.addedUserIds[0])

      if (addedCount === 1 && firstAdded) {
        setStatusMessage(`${firstAdded.name} was added to the group.`)
      } else {
        setStatusMessage(`${addedCount} people were added to the group.`)
      }

      setSelectedIds([])
      setSearch('')
      setShowAddModal(false)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to add people. Please try again.')
    } finally {
      setIsSubmittingAdd(false)
    }
  }

  const handleRemoveMember = async (userId: string, userName: string) => {
    clearFeedback()
    const confirmed = window.confirm(`Remove ${userName} from this group?`)
    if (!confirmed) return

    try {
      await onRemoveMember(userId)
      setPendingMenuForUserId(null)
      setStatusMessage(`${userName} was removed from the group.`)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to remove member.')
    }
  }

  const handleLeaveGroup = async () => {
    clearFeedback()
    const confirmed = window.confirm('Leave this group? You will lose access to chat and future messages in this group.')
    if (!confirmed) return

    setIsLeaving(true)
    try {
      await onLeaveGroup()
      setStatusMessage('You left the group.')
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to leave group.')
    } finally {
      setIsLeaving(false)
    }
  }

  const transferAdmin = async () => {
    if (!transferTargetId || isTransferringAdmin) return
    clearFeedback()

    setIsTransferringAdmin(true)
    try {
      await onTransferAdmin(transferTargetId)
      const nextAdmin = members.find(member => String(member.id) === transferTargetId)
      setStatusMessage(`Administrator transferred to ${nextAdmin?.name || 'selected member'}.`)
      setTransferTargetId('')
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to transfer administrator access.')
    } finally {
      setIsTransferringAdmin(false)
    }
  }

  return (
    <section className="space-y-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-3xl font-bold">Group Members</h2>
          <p className="text-sm text-slate-400">{privacy || 'Group membership and permissions'}</p>
        </div>
        <button
          onClick={() => {
            clearFeedback()
            setShowAddModal(true)
          }}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500"
        >
          <UserPlus size={16} />
          Add People
        </button>
      </header>

      {statusMessage && <div className="rounded-lg border border-emerald-700/40 bg-emerald-900/20 px-3 py-2 text-sm text-emerald-200">{statusMessage}</div>}
      {errorMessage && <div className="rounded-lg border border-red-700/40 bg-red-900/20 px-3 py-2 text-sm text-red-200">{errorMessage}</div>}

      {isCurrentUserAdmin && (
        <div className="rounded-xl border border-slate-800 bg-[#0b1521] p-3">
          <div className="mb-2 text-sm font-medium text-slate-200">Administrator actions</div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <select
              value={transferTargetId}
              onChange={event => setTransferTargetId(event.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-[#0d1724] px-3 py-2 text-sm"
            >
              <option value="">Transfer administrator to...</option>
              {orderedMembers
                .filter(member => String(member.id) !== adminId)
                .map(member => (
                  <option key={member.id} value={String(member.id)}>
                    {member.name}
                  </option>
                ))}
            </select>
            <button
              onClick={transferAdmin}
              disabled={!transferTargetId || isTransferringAdmin}
              className="rounded-lg bg-slate-700 px-3 py-2 text-sm text-white hover:bg-slate-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isTransferringAdmin ? 'Transferring...' : 'Transfer Admin'}
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-400">You cannot leave this group while you are the administrator.</p>
        </div>
      )}

      {!isCurrentUserAdmin && (
        <div className="flex justify-end">
          <button
            onClick={handleLeaveGroup}
            disabled={isLeaving}
            className="rounded-lg border border-red-700 bg-red-900/30 px-4 py-2 text-sm text-red-200 hover:bg-red-900/50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLeaving ? 'Leaving...' : 'Leave Group'}
          </button>
        </div>
      )}

      <div className="grid gap-3">
        {orderedMembers.map(member => {
          const memberId = String(member.id)
          const isAdmin = memberId === adminId
          const isYou = memberId === currentUserId
          return (
            <div key={member.id} className="card flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-slate-700 text-sm font-semibold">
                {member.avatarUrl ? <img src={member.avatarUrl} alt={member.name} className="h-full w-full object-cover" /> : initials(member.name)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="truncate font-semibold">{member.name}</div>
                  {isAdmin && <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] uppercase tracking-wide text-indigo-200">Administrator</span>}
                  {isYou && <span className="rounded-full bg-slate-600 px-2 py-0.5 text-[10px] uppercase tracking-wide text-slate-100">You</span>}
                </div>
                <div className="truncate text-sm text-slate-400">@{member.username || 'user'}</div>
              </div>

              {isCurrentUserAdmin && !isAdmin && (
                <div className="relative">
                  <button
                    onClick={() => setPendingMenuForUserId(prev => prev === memberId ? null : memberId)}
                    className="rounded-full border border-slate-700 bg-slate-800 p-2 hover:bg-slate-700"
                    aria-label="Member actions"
                  >
                    <MoreHorizontal size={16} />
                  </button>
                  {pendingMenuForUserId === memberId && (
                    <div className="absolute right-0 top-full z-20 mt-2 w-44 overflow-hidden rounded-xl border border-slate-700 bg-[#0b111b] shadow-2xl">
                      <button
                        onClick={() => handleRemoveMember(memberId, member.name)}
                        className="block w-full px-3 py-2 text-left text-sm text-red-200 hover:bg-red-900/20"
                      >
                        Remove from Group
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center sm:p-6" onClick={() => !isSubmittingAdd && setShowAddModal(false)}>
          <div className="max-h-[92vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-700 bg-[#0b111b]" onClick={event => event.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <div>
                <h3 className="text-lg font-semibold">Add People to Group</h3>
                <p className="text-xs text-slate-400">Search by username, display name, or email.</p>
              </div>
              <button
                onClick={() => !isSubmittingAdd && setShowAddModal(false)}
                className="rounded-full border border-slate-700 p-1.5 hover:bg-slate-800"
                aria-label="Close"
              >
                <X size={15} />
              </button>
            </div>

            <div className="space-y-3 p-4">
              <input
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Find users"
                className="w-full rounded-lg border border-slate-700 bg-[#101926] p-2 text-sm"
              />

              <div className="rounded-xl border border-slate-800 bg-[#0d1724] p-3">
                <div className="mb-2 text-xs uppercase tracking-[0.16em] text-slate-500">Selected</div>
                {selectedUsers.length === 0 ? (
                  <div className="text-sm text-slate-400">No people selected yet.</div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {selectedUsers.map(user => (
                      <button
                        key={user.id}
                        onClick={() => toggleSelectUser(String(user.id))}
                        className="rounded-full border border-indigo-500/40 bg-indigo-500/10 px-3 py-1 text-xs text-indigo-200 hover:bg-indigo-500/20"
                      >
                        {user.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="max-h-[42vh] overflow-auto rounded-xl border border-slate-800">
                {filteredUsers.length === 0 && (
                  <div className="px-3 py-4 text-sm text-slate-400">No users found for this search.</div>
                )}
                {filteredUsers.map(user => {
                  const userId = String(user.id)
                  const alreadyAdded = memberIdSet.has(userId)
                  const checked = selectedIds.includes(userId)
                  return (
                    <label key={user.id} className="flex cursor-pointer items-center justify-between gap-3 border-b border-slate-800 px-3 py-2 last:border-b-0 hover:bg-slate-900/50">
                      <div className="min-w-0 flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-slate-700 text-xs font-semibold">
                          {user.avatarUrl ? <img src={user.avatarUrl} alt={user.name} className="h-full w-full object-cover" /> : initials(user.name)}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-slate-100">{user.name}</div>
                          <div className="truncate text-xs text-slate-400">@{user.username || 'user'}{user.email ? ` · ${user.email}` : ''}</div>
                        </div>
                      </div>
                      {alreadyAdded ? (
                        <span className="rounded-full bg-slate-700 px-2 py-0.5 text-xs text-slate-300">Already added</span>
                      ) : (
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelectUser(userId)}
                          className="h-4 w-4"
                        />
                      )}
                    </label>
                  )
                })}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-slate-800 px-4 py-3">
              <div className="text-sm text-slate-400">{selectedIds.length} selected</div>
              <button
                onClick={submitAddPeople}
                disabled={selectedIds.length === 0 || isSubmittingAdd}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmittingAdd ? 'Adding...' : 'Add to Group'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
