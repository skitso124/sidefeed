import React, { useState } from 'react'
import type { ID, SideNote } from '../types'

export default function SideNoteCard({ note, onComment, onToggleResolve, onTogglePin, onDelete, onOpenMedia, onOpenSourceMessage }: { note: SideNote; onComment: (id: any, text: string) => void; onToggleResolve: (id: any) => void; onTogglePin: (id: any) => void; onDelete?: (id: any) => void; onOpenMedia?: (media: { url: string; thumbUrl?: string; type: 'image' | 'video' }) => void; onOpenSourceMessage?: (messageId: ID) => void }) {
  const [text, setText] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  return (
    <article className="card">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-lg font-semibold">{note.title}</h3>
          <div className="text-sm text-slate-400">{note.createdBy} • {note.time}</div>
          {note.body && <div className="mt-2 p-2 bg-[#06101a] rounded text-sm whitespace-pre-wrap">{note.body}</div>}
          {note.sourceMessageText && (
            <div className="mt-2 rounded border border-slate-800 bg-black/20 p-2 text-xs text-slate-400">
              <div className="mb-1 uppercase tracking-[0.2em] text-slate-500">Source message</div>
              <div className="font-medium text-slate-200">{note.sourceMessageAuthor || 'Unknown'}</div>
              <div className="mt-1 whitespace-pre-wrap">{note.sourceMessageText}</div>
            </div>
          )}
          {note.sourceMessageId !== undefined && onOpenSourceMessage && (
            <button
              onClick={() => onOpenSourceMessage(note.sourceMessageId as ID)}
              className="mt-2 rounded bg-indigo-500/15 px-2 py-1 text-xs text-indigo-200 hover:bg-indigo-500/25"
            >
              View Source Chat Message
            </button>
          )}
        </div>
        <div className="flex flex-col gap-2 text-sm">
          <button onClick={() => onTogglePin(note.id)} className={`px-2 py-1 rounded ${note.pinned ? 'bg-yellow-500 text-black' : 'bg-slate-700'}`}>{note.pinned ? 'Pinned' : 'Pin'}</button>
          <button onClick={() => onToggleResolve(note.id)} className={`px-2 py-1 rounded ${note.resolved ? 'bg-green-600' : 'bg-slate-700'}`}>{note.resolved ? 'Resolved' : 'Resolve'}</button>
          {note.resolved && onDelete && <button onClick={() => setConfirmDelete(true)} className="px-2 py-1 rounded bg-red-600 hover:bg-red-700 text-white">Delete</button>}
        </div>
      </div>

      <div className="mt-3">
        {note.comments.map(c => <div key={c.id} className="text-sm text-slate-300"><strong>{c.author}:</strong> {c.text}</div>)}
      </div>

      {/* Media Gallery */}
      {note.media && note.media.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {note.media.map((m, i) => (
            <div key={i} className="bg-slate-900 rounded overflow-hidden">
              {m.type === 'image' ? (
                <button onClick={() => onOpenMedia && onOpenMedia({ url: m.url, thumbUrl: m.thumbUrl, type: 'image' })} className="w-full block">
                  <img src={m.thumbUrl || m.url} alt={`media-${i}`} className="w-full h-32 object-cover" />
                </button>
              ) : (
                <video src={m.url} controls className="w-full h-32 object-cover" />
              )}
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 flex gap-2">
        <input value={text} onChange={e => setText(e.target.value)} placeholder="Comment on this SideNote" className="flex-1 p-2 bg-transparent border border-slate-700 rounded" onKeyDown={e => { if (e.key==='Enter') { onComment(note.id, text); setText('') } }} />
        <button onClick={() => { onComment(note.id, text); setText('') }} className="bg-slate-700 px-3 rounded">Comment</button>
      </div>

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60" onClick={() => setConfirmDelete(false)} />
          <div className="bg-[#0b0c10] p-4 rounded shadow-lg z-10 w-80">
            <div className="mb-3">Are you sure you want to delete this SideNote?</div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirmDelete(false)} className="px-3 py-1 rounded bg-slate-700">Cancel</button>
              <button onClick={() => { setConfirmDelete(false); onDelete && onDelete(note.id) }} className="px-3 py-1 rounded bg-red-700">Delete</button>
            </div>
          </div>
        </div>
      )}
    </article>
  )
}
