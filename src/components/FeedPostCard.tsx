import React, { useState } from 'react'
import type { FeedPost } from '../types'
import { Heart } from 'lucide-react'
import { useProfile } from '../context/ProfileContext'

type Props = {
  post: FeedPost
  onLike: (id: any) => void
  onPostClick?: (id: any) => void
  onTogglePin?: (id: any) => void
  onDelete?: (id: any) => void
}

export default function FeedPostCard({ post, onLike, onPostClick, onTogglePin, onDelete }: Props) {
  const { profile } = useProfile()
  const [confirmDelete, setConfirmDelete] = useState(false)

  const featuredMedia = post.media?.find(m => m.type === 'image') || post.media?.[0]
  const mediaUrl = featuredMedia?.thumbUrl || featuredMedia?.url || post.image

  return (
    <article className="card">
      <div className="relative">
        {post.pinned && <span className="absolute top-3 left-3 px-2 py-1 bg-slate-700 rounded text-sm">Pinned</span>}
        {mediaUrl ? (
          <button
            onClick={() => onPostClick ? onPostClick(post.id) : undefined}
            className="block w-full rounded overflow-hidden"
          >
            {featuredMedia?.type === 'video' ? (
              <video src={mediaUrl} className="w-full h-64 object-cover rounded" muted playsInline loop />
            ) : (
              <img src={mediaUrl} alt="post" className="w-full h-64 object-cover rounded" />
            )}
          </button>
        ) : (
          <div className="h-64 w-full rounded bg-slate-900 flex items-center justify-center text-slate-500">No media available</div>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between">
        <button onClick={() => onLike(post.id)} className="flex items-center gap-2 text-sm text-white bg-slate-800 px-3 py-2 rounded">
          <Heart size={16} /> {post.likes}
        </button>
        <div className="text-sm text-slate-400">{post.comments.length} comments</div>
      </div>

      <div className="mt-3 flex justify-end gap-2">
        {onTogglePin && (
          <button title={post.pinned ? 'Unpin' : 'Pin'} onClick={() => onTogglePin(post.id)} className="text-sm bg-slate-800 px-2 py-1 rounded">{post.pinned ? '📌' : '📍'}</button>
        )}
        {post.author === profile.displayName && onDelete && (
          <button title="Delete post" onClick={() => setConfirmDelete(true)} className="text-sm bg-red-700 px-2 py-1 rounded">🗑</button>
        )}
      </div>

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60" onClick={() => setConfirmDelete(false)} />
          <div className="bg-[#0b0c10] p-4 rounded shadow-lg z-10 w-80">
            <div className="mb-3">Are you sure you want to delete this post?</div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirmDelete(false)} className="px-3 py-1 rounded bg-slate-700">Cancel</button>
              <button onClick={() => { setConfirmDelete(false); onDelete && onDelete(post.id) }} className="px-3 py-1 rounded bg-red-700">Delete</button>
            </div>
          </div>
        </div>
      )}
    </article>
  )
}
