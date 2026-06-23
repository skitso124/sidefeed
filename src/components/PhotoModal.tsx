import React, { useEffect, useState } from 'react'

export default function PhotoModal({ open, media, title, body, likes, comments, onLike, onClose, onSubmitComment }: { open: boolean; media: { url: string; thumbUrl?: string; type: 'image' | 'video'; caption?: string }; title?: string; body?: string; likes?: number; comments?: { id: any; author: string; text: string }[]; onLike?: () => void; onClose: () => void; onSubmitComment: (text: string) => void }) {
  const [text, setText] = useState('')

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    if (open) {
      window.addEventListener('keydown', handleKeyDown)
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div className="bg-[#07101a] rounded-lg max-w-3xl w-full max-h-[90vh] overflow-auto p-4" onClick={e => e.stopPropagation()}>
        <div className="flex justify-between items-start mb-3">
          <div>
            <div className="text-lg font-semibold">{title || media.caption || 'Post detail'}</div>
            {body && <p className="text-sm text-slate-400">{body}</p>}
          </div>
          <button onClick={onClose} className="text-sm px-2 py-1 bg-slate-700 rounded">Close</button>
        </div>

        <div className="mb-4">
          {media.type === 'image' ? (
            <img src={media.url} alt={title || 'media'} className="w-full h-auto rounded" />
          ) : (
            <video src={media.url} controls className="w-full h-auto rounded" />
          )}
        </div>

        <div className="mb-4 flex items-center justify-between gap-4">
          <div className="text-slate-300">{likes ?? 0} likes</div>
          {onLike && <button onClick={onLike} className="bg-indigo-600 px-4 py-2 rounded">Like</button>}
        </div>

        <div className="mb-4">
          <h4 className="font-semibold">Comments</h4>
          <div className="mt-2 space-y-2">
            {comments && comments.length > 0 ? comments.map(c => (
              <div key={c.id} className="text-sm text-slate-300">
                <strong className="text-white mr-2">{c.author}:</strong> {c.text}
              </div>
            )) : (<div className="text-sm text-slate-500">No comments yet</div>)}
          </div>
        </div>

        <div className="flex gap-2">
          <input value={text} onChange={e => setText(e.target.value)} placeholder="Add a comment" className="flex-1 p-2 bg-transparent border border-slate-700 rounded" />
          <button onClick={() => { onSubmitComment(text); setText('') }} className="bg-indigo-600 px-4 py-2 rounded">Add Comment</button>
        </div>
      </div>
    </div>
  )
}
