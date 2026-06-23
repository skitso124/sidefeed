import React, { useState } from 'react'
import type { FeedPost } from '../types'
import FeedPostCard from './FeedPostCard'
import CreatePostModal from './CreatePostModal'

export default function FeedView({ posts, onAddPost, onLike, onOpenMedia, onCreateSideNote, onTogglePin, onDelete }: { posts: FeedPost[]; onAddPost: (p: Partial<FeedPost>) => Promise<void> | void; onLike: (id: any) => Promise<void> | void; onOpenMedia?: (media: { url: string; thumbUrl?: string; type: 'image' | 'video' }, postId: any, caption?: string) => void; onCreateSideNote?: (from: { title?: string; originalMessage?: string; media?: { type: 'image' | 'video'; url: string; thumbUrl?: string }[] }) => Promise<void> | void; onTogglePin?: (id: any) => Promise<void> | void; onDelete?: (id: any) => Promise<void> | void }) {
  const [showCreatePost, setShowCreatePost] = useState(false)

  const handleCreatePost = async (payload: { title: string; body: string; media: { type: 'image' | 'video'; url: string; thumbUrl?: string }[] }) => {
    const { title, body, media } = payload

    // If there is media (photo/post), publish to SideFeed. If only text, create a SideNote instead.
    if (media.length > 0) {
      await onAddPost({ title, body, media: media.length > 0 ? media : undefined })
    } else {
      // Text-only -> create SideNote
      if (onCreateSideNote) {
        const noteTitle = title?.trim() ? title.trim() : (body.trim().slice(0, 60) || 'New SideNote')
        await onCreateSideNote({ title: noteTitle, originalMessage: body.trim() })
      } else {
        // fallback: create as feed post
        await onAddPost({ title, body })
      }
    }
  }

  return (
    <section>
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold">SideFeed</h2>
          <p className="text-sm text-slate-400">Posts, memories, and plans that shouldn't get lost in chat.</p>
        </div>
      </header>

      <div className="mb-6 flex justify-center">
        <button
          onClick={() => setShowCreatePost(true)}
          className="rounded-2xl bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 px-8 py-4 text-lg font-semibold text-white shadow-lg shadow-indigo-900/30 transition-transform duration-200 hover:scale-[1.03] hover:shadow-xl hover:shadow-violet-900/40"
        >
          + Add New Post
        </button>
      </div>

      {showCreatePost && (
        <CreatePostModal
          onClose={() => setShowCreatePost(false)}
          onPublish={handleCreatePost}
        />
      )}

      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
        {(() => {
          const sorted = [...posts].sort((a, b) => {
            if (a.pinned && !b.pinned) return -1
            if (!a.pinned && b.pinned) return 1
            return 0
          })
          if (sorted.length === 0) {
            return <div className="card col-span-full text-center text-slate-400">No posts yet. Add your first post.</div>
          }
          return sorted.map(p => <FeedPostCard key={p.id} post={p} onLike={onLike} onPostClick={() => onOpenMedia && onOpenMedia(p.media ? p.media[0] : { url: p.image || '', type: 'image' }, p.id, p.title)} onTogglePin={onTogglePin} onDelete={onDelete} />)
        })()}
      </div>
    </section>
  )
}
