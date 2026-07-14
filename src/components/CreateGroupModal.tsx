import React, { useEffect, useMemo, useState } from 'react'
import { useFriends } from '../context/FriendsContext'
import { uploadImageToUserPath, validateImageFile } from '../services/firebase/storageService'

type Props = {
  open: boolean
  onClose: () => void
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
}

export default function CreateGroupModal({ open, onClose, onCreateGroup }: Props) {
  const { friends } = useFriends()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string>('')
  const [uploadProgress, setUploadProgress] = useState<number>(0)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [inviteFriendIds, setInviteFriendIds] = useState<string[]>([])
  const generatedInviteCode = useMemo(() => Math.random().toString(36).slice(2, 8).toUpperCase(), [open])

  useEffect(() => {
    return () => {
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl)
    }
  }, [imagePreviewUrl])

  if (!open) return null

  const handleImage = (file?: File) => {
    if (!file) {
      setImageFile(null)
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl)
      setImagePreviewUrl('')
      return
    }

    try {
      validateImageFile(file)
      setErrorMessage(null)
      setImageFile(file)
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl)
      setImagePreviewUrl(URL.createObjectURL(file))
    } catch (error) {
      setImageFile(null)
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl)
      setImagePreviewUrl('')
      setErrorMessage(error instanceof Error ? error.message : 'Invalid image file.')
    }
  }

  const submitCreateGroup = async () => {
    if (isSubmitting) return
    setErrorMessage(null)
    setIsSubmitting(true)

    try {
      let imagePayload: {
        imageUrl?: string
        imagePath?: string
        imageWidth?: number
        imageHeight?: number
        imageMimeType?: string
      } = {}

      if (imageFile) {
        const uploaded = await uploadImageToUserPath(imageFile, progress => setUploadProgress(progress))
        imagePayload = {
          imageUrl: uploaded.imageUrl,
          imagePath: uploaded.imagePath,
          imageWidth: uploaded.imageWidth,
          imageHeight: uploaded.imageHeight,
          imageMimeType: uploaded.imageMimeType
        }
      }

      await onCreateGroup({
        name,
        description,
        ...imagePayload,
        inviteFriendIds
      })

      setName('')
      setDescription('')
      setImageFile(null)
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl)
      setImagePreviewUrl('')
      setUploadProgress(0)
      setInviteFriendIds([])
      onClose()
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to create group.')
    } finally {
      setIsSubmitting(false)
    }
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
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={e => handleImage(e.currentTarget.files?.[0])} className="w-full text-sm" />
          {imagePreviewUrl && (
            <div className="overflow-hidden rounded-lg border border-slate-700 bg-[#0a1119]">
              <img src={imagePreviewUrl} alt="Group preview" className="h-28 w-full object-cover" />
            </div>
          )}
          {isSubmitting && imageFile && (
            <div className="text-xs text-slate-400">Uploading image... {Math.round(uploadProgress)}%</div>
          )}
          {errorMessage && <div className="text-xs text-red-300">{errorMessage}</div>}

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
          <button onClick={onClose} disabled={isSubmitting} className="rounded bg-slate-700 px-3 py-1 disabled:opacity-60">Cancel</button>
          <button onClick={submitCreateGroup} disabled={isSubmitting} className="rounded bg-indigo-600 px-3 py-1 hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60">{isSubmitting ? 'Creating...' : 'Create'}</button>
        </div>
      </div>
    </div>
  )
}
