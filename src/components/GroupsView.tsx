import React, { useMemo, useState } from 'react'
import type { Group, User } from '../types'
import { Copy, Users, Search, Plus, Eye, LogOut, Check, UserPlus, MessageCircle } from 'lucide-react'
import CreateGroupModal from './CreateGroupModal'
import { useFriends } from '../context/FriendsContext'

type GroupMemberWithRole = User & { groupRole: 'owner' | 'admin' | 'member' }

type Props = {
  groups: Group[]
  currentGroup: Group | null
  allUsers: User[]
  onSwitchGroup: (groupId: string) => void
  onLeaveGroup: (groupId: string) => Promise<void> | void
  onCreateGroup: (payload: { name: string; description: string; image?: string; inviteFriendIds?: string[] }) => Promise<any> | void
  onCopyInviteLink: (groupId: string) => Promise<string> | string
  onInviteFriend: (groupId: string, userId: string) => Promise<boolean> | boolean
  onUpdateGroup: (groupId: string, patch: Partial<Group>) => Promise<void> | void
  currentUserId: string
}

export default function GroupsView({ groups, currentGroup, allUsers, onSwitchGroup, onLeaveGroup, onCreateGroup, onCopyInviteLink, onInviteFriend, onUpdateGroup, currentUserId }: Props) {
  const { friends } = useFriends()
  const [search, setSearch] = useState('')
  const [showCreateGroup, setShowCreateGroup] = useState(false)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [copiedGroupId, setCopiedGroupId] = useState<string | null>(null)
  const [inviteTarget, setInviteTarget] = useState<Record<string, string>>({})
  const [inviteMessage, setInviteMessage] = useState<Record<string, string>>({})
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null)
  const [nameDraftByGroup, setNameDraftByGroup] = useState<Record<string, string>>({})
  const [renameMessage, setRenameMessage] = useState<Record<string, string>>({})

  const filteredGroups = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return groups
    return groups.filter(group => {
      return (
        group.name.toLowerCase().includes(query) ||
        group.description.toLowerCase().includes(query) ||
        (group.inviteCode || '').toLowerCase().includes(query)
      )
    })
  }, [groups, search])

  const toggleDetails = (groupId: string) => {
    setExpanded(prev => ({ ...prev, [groupId]: !prev[groupId] }))
  }

  const copyInvite = async (groupId: string) => {
    const link = await onCopyInviteLink(groupId)
    await navigator.clipboard?.writeText(link)
    setCopiedGroupId(groupId)
    window.setTimeout(() => setCopiedGroupId(null), 1400)
  }

  const getGroupMembers = (group: Group): GroupMemberWithRole[] => {
    const adminId = String(group.adminId || group.ownerId)
    return group.memberIds.map(memberId => {
      const member = allUsers.find(user => String(user.id) === String(memberId)) || { id: memberId, name: `User ${memberId}` }
      const groupRole: GroupMemberWithRole['groupRole'] = String(memberId) === String(group.ownerId)
        ? 'owner'
        : String(memberId) === adminId
          ? 'admin'
          : 'member'

      return { ...member, groupRole }
    })
  }

  return (
    <section>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-3xl font-bold">My Groups</h2>
          <p className="text-sm text-slate-400">Manage communities, switch context, and share invite links.</p>
        </div>
        <button
          onClick={() => setShowCreateGroup(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4 py-2 font-medium text-white transition hover:brightness-110"
        >
          <Plus size={16} />
          Create Group
        </button>
      </header>

      <div className="card mb-6">
        <label className="mb-2 block text-sm text-slate-400">Search groups</label>
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Find by name, description, or invite code"
            className="w-full rounded-lg border border-slate-700 bg-[#0a1119] py-2 pl-9 pr-3"
          />
        </div>
      </div>

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        {filteredGroups.map(group => {
          const active = currentGroup?.id === group.id
          const detailsOpen = !!expanded[group.id]
          const adminId = String(group.adminId || group.ownerId)
          const canEditName = adminId === String(currentUserId)
          const isEditingName = editingGroupId === group.id
          const nameDraft = nameDraftByGroup[group.id] ?? group.name

          return (
            <article key={group.id} className={`rounded-2xl border p-4 ${active ? 'border-indigo-400 bg-indigo-500/10' : 'border-slate-800 bg-[#0e1620]'}`}>
              <div className="flex items-start gap-3">
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-slate-700 flex items-center justify-center text-sm font-semibold">
                  {group.image ? <img src={group.image} alt={group.name} className="h-full w-full object-cover" /> : group.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {!isEditingName && <h3 className="truncate text-lg font-semibold">{group.name}</h3>}
                    {isEditingName && (
                      <input
                        value={nameDraft}
                        onChange={e => setNameDraftByGroup(prev => ({ ...prev, [group.id]: e.target.value }))}
                        className="w-full rounded-lg border border-slate-700 bg-[#0a1119] px-2 py-1 text-sm"
                        placeholder="Group name"
                      />
                    )}
                    {active && <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-xs text-indigo-200">Active</span>}
                  </div>
                  <div className="mt-1 flex items-center gap-1 text-sm text-slate-400">
                    <Users size={14} />
                    <span>{group.memberIds.length} members</span>
                  </div>
                  {renameMessage[group.id] && <div className="mt-1 text-xs text-slate-400">{renameMessage[group.id]}</div>}
                  <p className="mt-2 text-sm text-slate-300 line-clamp-2">{group.description || 'No description yet.'}</p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button onClick={() => onSwitchGroup(group.id)} className="inline-flex items-center gap-1 rounded-lg bg-slate-700 px-3 py-1.5 text-sm hover:bg-slate-600">
                  <MessageCircle size={14} />
                  Open Chat
                </button>
                <button onClick={() => toggleDetails(group.id)} className="inline-flex items-center gap-1 rounded-lg bg-slate-700 px-3 py-1.5 text-sm hover:bg-slate-600">
                  <Eye size={14} />
                  {detailsOpen ? 'Hide Details' : 'View Details'}
                </button>
                <button onClick={() => copyInvite(group.id)} className="inline-flex items-center gap-1 rounded-lg bg-slate-700 px-3 py-1.5 text-sm hover:bg-slate-600">
                  {copiedGroupId === group.id ? <Check size={14} /> : <Copy size={14} />}
                  {copiedGroupId === group.id ? 'Copied' : 'Copy Invite'}
                </button>
                {canEditName && !isEditingName && (
                  <button
                    onClick={() => {
                      setEditingGroupId(group.id)
                      setNameDraftByGroup(prev => ({ ...prev, [group.id]: group.name }))
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-700 px-3 py-1.5 text-sm hover:bg-slate-600"
                  >
                    Edit Name
                  </button>
                )}
                {canEditName && isEditingName && (
                  <>
                    <button
                      onClick={async () => {
                        const nextName = (nameDraftByGroup[group.id] || '').trim()
                        if (!nextName) {
                          setRenameMessage(prev => ({ ...prev, [group.id]: 'Group name cannot be empty.' }))
                          return
                        }
                        try {
                          await onUpdateGroup(group.id, { name: nextName })
                          setRenameMessage(prev => ({ ...prev, [group.id]: 'Group name updated.' }))
                          setEditingGroupId(null)
                          window.setTimeout(() => setRenameMessage(prev => ({ ...prev, [group.id]: '' })), 1600)
                        } catch (error) {
                          const message = error instanceof Error ? error.message : 'Failed to rename group.'
                          setRenameMessage(prev => ({ ...prev, [group.id]: message }))
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-sm hover:bg-emerald-600"
                    >
                      Save Name
                    </button>
                    <button
                      onClick={() => {
                        setEditingGroupId(null)
                        setNameDraftByGroup(prev => ({ ...prev, [group.id]: group.name }))
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-700 px-3 py-1.5 text-sm hover:bg-slate-600"
                    >
                      Cancel
                    </button>
                  </>
                )}
                <button onClick={() => onLeaveGroup(group.id)} className="inline-flex items-center gap-1 rounded-lg bg-red-900/40 px-3 py-1.5 text-sm text-red-200 hover:bg-red-900/60">
                  <LogOut size={14} />
                  Leave
                </button>
              </div>

              {detailsOpen && (
                <div className="mt-4 rounded-xl border border-slate-700 bg-[#0a121c] p-3 text-sm text-slate-300">
                  <div><span className="text-slate-400">Invite code:</span> {group.inviteCode || 'none'}</div>
                  <div className="mt-1"><span className="text-slate-400">Created:</span> {new Date(group.createdAt).toLocaleDateString()}</div>
                  <div className="mt-3 border-t border-slate-800 pt-3">
                    <div className="mb-2 text-xs uppercase tracking-[0.18em] text-slate-500">Members</div>
                    <div className="space-y-2">
                      {getGroupMembers(group).map(member => {
                        const online = member.status === 'Online' || member.status === 'online'
                        return (
                          <div key={member.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-900/60 px-3 py-2">
                            <div className="min-w-0">
                              <div className="truncate font-medium text-slate-100">{member.name}</div>
                              <div className="truncate text-xs text-slate-500 capitalize">{member.groupRole}</div>
                            </div>
                            <div className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs ${online ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-700 text-slate-300'}`}>
                              <span className={`h-2 w-2 rounded-full ${online ? 'bg-emerald-400' : 'bg-slate-500'}`} />
                              {online ? 'Online' : 'Offline'}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-4 rounded-xl border border-slate-800 bg-[#0a1119] p-3">
                <div className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-200">
                  <UserPlus size={14} />
                  Invite friends only
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <select
                    value={inviteTarget[group.id] || ''}
                    onChange={e => setInviteTarget(prev => ({ ...prev, [group.id]: e.target.value }))}
                    className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-[#0d1724] px-3 py-2 text-sm"
                  >
                    <option value="">Select a friend</option>
                    {friends.map(friend => (
                      <option key={friend.id} value={String(friend.id)}>
                        {friend.name}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={async () => {
                      const friendId = inviteTarget[group.id]
                      if (!friendId) return
                      const invited = await onInviteFriend(group.id, friendId)
                      const nextMessage = invited ? 'Friend invited to this group.' : 'Friend is already a member.'
                      setInviteMessage(prev => ({ ...prev, [group.id]: nextMessage }))
                      window.setTimeout(() => {
                        setInviteMessage(prev => ({ ...prev, [group.id]: '' }))
                      }, 1600)
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm hover:bg-indigo-500"
                  >
                    Invite
                  </button>
                </div>
                {inviteMessage[group.id] && <div className="mt-2 text-xs text-slate-400">{inviteMessage[group.id]}</div>}
                <div className="mt-2 text-xs text-slate-500">Only accepted friends are shown here.</div>
              </div>
            </article>
          )
        })}
      </div>

      {filteredGroups.length === 0 && (
        <div className="card mt-4 text-center text-slate-400">No groups match your search.</div>
      )}

      <CreateGroupModal open={showCreateGroup} onClose={() => setShowCreateGroup(false)} onCreateGroup={onCreateGroup} />
    </section>
  )
}
