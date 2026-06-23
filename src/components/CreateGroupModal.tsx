import React, { useMemo, useState } from 'react'
import { useFriends } from '../context/FriendsContext'

type Props = {
  open: boolean
  onClose: () => void
  onCreateGroup: (payload: { name: string; description: string; image?: string; inviteFriendIds?: string[] }) => Promise<any> | void
}

export default function CreateGroupModal({ open, onClose, onCreateGroup }: Props) {
  const { friends } = useFriends()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [image, setImage] = useState<string>('')
  const [inviteFriendIds, setInviteFriendIds] = useState<string[]>([])
  const generatedInviteCode = useMemo(() => Math.random().toString(36).slice(2, 8).toUpperCase(), [open])

  if (!open) return null

  const handleImage = (file?: File) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => setImage(reader.result as string)
    reader.readAsDataURL(file)
  }

  const submitCreateGroup = async () => {
    await onCreateGroup({ name, description, image: image || undefined, inviteFriendIds })
    setName('')
    setDescription('')
    setImage('')
    setInviteFriendIds([])
    onClose()
  }

  const toggleInviteFriend = (friendId: string) => {
    setInviteFriendIds(prev => prev.includes(friendId)
      ? prev.filter(id => id !== friendId)
      : [...prev, friendId]
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="z-10 w-full max-w-md rounded-xl border border-slate-800 bg-[#0c1118] p-4">
        <h3 className="text-lg font-semibold">Create Group</h3>
        <div className="mt-1 text-xs text-slate-400">Invite code preview: {generatedInviteCode}</div>
        <div className="mt-3 space-y-2">
          <input value={name} onChange={e => setName(e.target.value)} placeholder="Group Name" className="w-full rounded border border-slate-700 bg-transparent px-3 py-2" />
          <textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Description" className="w-full rounded border border-slate-700 bg-transparent px-3 py-2" rows={3} />
          <input type="file" accept="image/*" onChange={e => handleImage(e.currentTarget.files?.[0])} className="w-full text-sm" />

          <div className="rounded border border-slate-700 bg-[#0a1119] p-3">
            <div className="mb-2 text-sm font-medium text-slate-200">Invite Friends</div>
            {friends.length === 0 ? (
              <div className="text-xs text-slate-500">No friends yet. Add friends first to invite them.</div>
            ) : (
              <div className="max-h-36 space-y-2 overflow-auto pr-1">
                {friends.map(friend => {
                  const friendId = String(friend.id)
                  const selected = inviteFriendIds.includes(friendId)
                  return (
                    <label key={friendId} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 hover:bg-slate-800/70">
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleInviteFriend(friendId)}
                        className="h-4 w-4"
                      />
                      <span className="text-sm text-slate-200">{friend.name}</span>
                      <span className="text-xs text-slate-500">@{friend.username || 'user'}</span>
                    </label>
                  )
                })}
              </div>
            )}
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="rounded bg-slate-700 px-3 py-1">Cancel</button>
          <button onClick={submitCreateGroup} className="rounded bg-indigo-600 px-3 py-1 hover:bg-indigo-500">Create</button>
        </div>
      </div>
    </div>
  )
}
