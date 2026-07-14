import React, { useState } from 'react'
import type { Group } from '../types'
import { Lock, Plus, Layers, ChevronLeft } from 'lucide-react'
import CreateGroupModal from './CreateGroupModal'
import UnreadBadge from './UnreadBadge'

type GroupActivitySummary = {
  unreadChatCount: number
  latestChatPreview?: string
  latestChatSenderName?: string
  latestChatAt?: unknown
}

function toClock(value: unknown) {
  if (!value) return ''
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate?: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
  if (typeof value === 'string') return value
  return ''
}

type Props = {
  groups: Group[]
  currentGroup: Group | null
  recentActivityCount: number
  active: string
  setActive: (s: any) => void
  onCreateSideNote: () => void
  onCreateGroup: (payload: {
    name: string
    description: string
    image?: string
    imageUrl?: string
    imagePath?: string
    imageWidth?: number
    imageHeight?: number
    imageMimeType?: string
    inviteFriendIds?: string[]
  }) => Promise<any> | void
  onSwitchGroup: (groupId: string) => void
  onJoinGroup: (inviteCodeOrGroupId: string) => Promise<boolean> | boolean
  onLeaveCurrentGroup: () => void
  groupActivityById?: Record<string, GroupActivitySummary>
  onItemSelect?: () => void
  mobile?: boolean
  onToggleCollapse?: () => void
}

export default function Sidebar({ groups, currentGroup, recentActivityCount, active, setActive, onCreateSideNote, onCreateGroup, onSwitchGroup, onJoinGroup, onLeaveCurrentGroup, groupActivityById = {}, onItemSelect, mobile = false, onToggleCollapse }: Props) {
  const [creating, setCreating] = useState(false)
  const [joinCode, setJoinCode] = useState('')

  const previewGroups = React.useMemo(() => {
    const mostRecentThree = groups.slice(0, 3)
    if (currentGroup && !mostRecentThree.some(group => group.id === currentGroup.id)) {
      return [...mostRecentThree, currentGroup]
    }
    return mostRecentThree
  }, [groups, currentGroup])

  return (
    <aside className={`${mobile ? 'w-full h-full overflow-y-auto p-4 sm:p-5' : 'w-72 p-6 h-screen sticky top-0'} bg-[#0f1720] border-r border-slate-800`}>
      <div className="mb-6 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-[7.5rem] h-[7.5rem] flex items-center justify-center overflow-hidden">
            <img src="/sidefeed-logo.png" alt="SideFeed logo" className="w-[18.75rem] h-[18.75rem] object-contain" />
          </div>
          <div>
            <h1 className="text-lg font-bold">SideFeed</h1>
            <p className="text-sm text-slate-400">Private group chat, organized with feeds and side conversations.</p>
          </div>
        </div>
        {!mobile && onToggleCollapse && (
          <button
            onClick={onToggleCollapse}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-[#0d1724] text-white transition hover:border-indigo-500 hover:bg-[#132031]"
            aria-label="Collapse sidebar"
          >
            <ChevronLeft size={18} />
          </button>
        )}
      </div>

      {currentGroup && (
        <div className="card mb-4">
          <div className="flex items-center text-sm text-slate-400 gap-2"><Lock size={14} /> <span>Invite-only</span></div>
          <h2 className="mt-2 text-lg">{currentGroup.name}</h2>
          <p className="text-sm text-slate-400">{currentGroup.memberIds.length} members · active group</p>
          <p className="text-xs text-slate-500 mt-1">Recent activity: {recentActivityCount}</p>
          <p className="text-xs text-slate-500 mt-2 truncate">{currentGroup.description}</p>
          <button onClick={() => { onLeaveCurrentGroup(); onItemSelect?.() }} className="mt-3 min-h-[44px] text-xs bg-slate-700 px-3 py-1 rounded">Leave Group</button>
        </div>
      )}

      <div className="card mb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center text-sm text-slate-400 gap-2"><Layers size={14} /> <span>Groups</span></div>
          <button onClick={() => setCreating(true)} className="min-h-[44px] text-xs bg-slate-700 px-3 py-1 rounded inline-flex items-center gap-1"><Plus size={12} />Create</button>
        </div>
        <div className="mt-3 space-y-2 max-h-44 overflow-auto pr-1">
          {previewGroups.map(g => (
            <button key={g.id} onClick={() => { onSwitchGroup(g.id); onItemSelect?.() }} className={`w-full min-h-[44px] text-left rounded-lg px-2 py-2 border ${currentGroup?.id === g.id ? 'border-indigo-400 bg-indigo-500/10' : 'border-slate-800 bg-[#0b121a]'}`}>
              {(() => {
                const summary = groupActivityById[g.id]
                const preview = summary?.latestChatPreview || `${g.memberIds.length} members`
                const sender = summary?.latestChatSenderName
                const time = toClock(summary?.latestChatAt)
                return (
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-md bg-slate-700 overflow-hidden flex items-center justify-center text-xs font-semibold">
                  {g.image ? <img src={g.image} alt={g.name} className="w-full h-full object-cover" /> : g.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate flex items-center gap-2">
                    <span className="truncate">{g.name}</span>
                    <UnreadBadge count={summary?.unreadChatCount || 0} />
                  </div>
                  <div className="text-xs text-slate-400 truncate">{sender ? `${sender}: ` : ''}{preview}</div>
                  {time && <div className="text-[10px] text-slate-500">{time}</div>}
                </div>
              </div>
                )
              })()}
            </button>
          ))}
        </div>
        <button onClick={() => { setActive('groups'); onItemSelect?.() }} className="mt-2 min-h-[44px] text-xs text-indigo-300 hover:text-indigo-200">
          View All Groups
        </button>
        <div className="mt-3 flex gap-1">
          <input value={joinCode} onChange={e => setJoinCode(e.target.value)} placeholder="Invite code" className="min-h-[44px] flex-1 rounded border border-slate-700 bg-transparent px-2 py-1 text-base md:text-xs" />
          <button onClick={async () => {
            if (await onJoinGroup(joinCode)) {
              setJoinCode('')
              onItemSelect?.()
            }
          }} className="min-h-[44px] text-xs bg-slate-700 px-3 py-1 rounded">Join</button>
        </div>
      </div>

      <div className="mt-6">
        <button onClick={() => { onCreateSideNote(); onItemSelect?.() }} className="w-full min-h-[44px] bg-indigo-600 hover:bg-indigo-500 text-white py-2 rounded-lg">Create SideNote</button>
      </div>

      <CreateGroupModal open={creating} onClose={() => setCreating(false)} onCreateGroup={onCreateGroup} />
    </aside>
  )
}
