import React, { useState } from 'react'
import type { SideNote, ID } from '../types'
import SideNoteCard from './SideNoteCard'

export default function SideNotesView({ notes, onAdd, onComment, onToggleResolve, onTogglePin, onDelete, onOpenMedia, activeNoteId, onOpenSourceMessage }: { notes: SideNote[]; onAdd: (from: any) => Promise<void> | void; onComment: (id: any, text: string) => Promise<void> | void; onToggleResolve: (id: any) => Promise<void> | void; onTogglePin: (id: any) => Promise<void> | void; onDelete: (id: any) => Promise<void> | void; onOpenMedia?: (media: { url: string; thumbUrl?: string; type: 'image' | 'video' }, noteId: any, caption?: string) => void; activeNoteId?: ID | null; onOpenSourceMessage?: (messageId: ID) => void }) {
  const [title, setTitle] = useState('')
  const [resolvedExpanded, setResolvedExpanded] = useState(false)
  const [media, setMedia] = useState<{ type: 'image' | 'video'; url: string; thumbUrl?: string }[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  const resizeImageCanvas = (dataUrl: string): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const maxDim = 1080
        let width = img.width
        let height = img.height
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height)
          width = Math.round(width * ratio)
          height = Math.round(height * ratio)
        }
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) return reject(new Error('Failed to get canvas context'))
        ctx.drawImage(img, 0, 0, width, height)
        resolve(canvas.toDataURL('image/jpeg', 0.85))
      }
      img.onerror = () => reject(new Error('Failed to load image'))
      img.src = dataUrl
    })
  }

  const toLocalMedia = async (files: FileList) => {
    const loaded: { type: 'image' | 'video'; url: string; thumbUrl?: string }[] = []
    for (const file of Array.from(files)) {
      const isImage = file.type.startsWith('image/')
      if (isImage) {
        const reader = new FileReader()
        await new Promise<void>((resolve, reject) => {
          reader.onload = async () => {
            try {
              const url = reader.result as string
              const resized = await resizeImageCanvas(url)
              loaded.push({ type: 'image', url: resized, thumbUrl: resized })
              resolve()
            } catch (err) {
              reject(err)
            }
          }
          reader.onerror = () => reject(reader.error)
          reader.readAsDataURL(file)
        })
      } else {
        const videoUrl = URL.createObjectURL(file)
        loaded.push({ type: 'video', url: videoUrl, thumbUrl: undefined })
      }
    }
    return loaded
  }

  const handleMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.currentTarget.files
    if (!files || files.length === 0) return

    setUploading(true)
    setUploadError(null)
    try {
      const uploaded = await toLocalMedia(files)
      setMedia(prev => [...prev, ...uploaded])
    } catch (error) {
      console.error('Upload failed', error)
      setUploadError(error instanceof Error ? error.message : 'Upload failed')
    } finally {
      setUploading(false)
      if (e.currentTarget) e.currentTarget.value = ''
    }
  }

  const removeMedia = (index: number) => {
    setMedia(prev => prev.filter((_, i) => i !== index))
  }

  const createNote = () => {
    if (!title.trim()) return
    onAdd({ title, media: media.length > 0 ? media : undefined })
    setTitle('')
    setMedia([])
  }

  const pinnedNotes = notes.filter(n => n.pinned && !n.resolved)
  const openNotes = notes.filter(n => !n.resolved && !n.pinned)
  const resolvedNotes = notes.filter(n => n.resolved)

  return (
    <section>
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold">SideNotes</h2>
          <p className="text-sm text-slate-400">Create a focused thread for topics that need attention.</p>
        </div>
      </header>

      <div className="mb-4 card">
        <label className="block mb-2 text-sm">New SideNote title</label>
        <div className="flex gap-2">
          <input value={title} onChange={e => setTitle(e.target.value)} className="flex-1 p-2 bg-transparent border border-slate-700 rounded" placeholder="Title (e.g. Food Planning)" />
          <button className="bg-indigo-600 px-4 rounded" onClick={createNote}>Create</button>
        </div>
        <p className="text-sm text-slate-500 mt-2">Create a SideNote when something needs attention but should not interrupt the main chat.</p>

        {/* Media Upload */}
        <div className="mt-3">
          <label className="block text-sm mb-2">📸 Add photos or videos (optional)</label>
          <input type="file" multiple accept="image/*,video/*" onChange={handleMediaUpload} className="w-full text-sm cursor-pointer" />
        </div>

        {/* Media Preview */}
        {media.length > 0 && (
          <div className="mt-3 grid grid-cols-2 gap-2 bg-slate-900 p-2 rounded">
            {media.map((m, i) => (
              <div key={i} className="relative group">
                {m.type === 'image' ? (
                  <img src={m.thumbUrl || m.url} alt="preview" className="w-full h-24 object-cover rounded bg-slate-800" />
                ) : (
                  <video src={m.url} className="w-full h-24 object-cover rounded bg-slate-800" />
                )}
                <button onClick={() => removeMedia(i)} className="absolute top-1 right-1 bg-red-600 text-white px-2 py-1 rounded text-xs opacity-0 group-hover:opacity-100">✕</button>
              </div>
            ))}
          </div>
        )}
        {uploading && <p className="text-sm text-slate-400 mt-2">Uploading media…</p>}
        {uploadError && <p className="text-sm text-red-400 mt-2">{uploadError}</p>}
      </div>

      {/* Pinned SideNotes */}
      {pinnedNotes.length > 0 && (
        <div className="mb-6">
          <h3 className="text-xl font-semibold mb-3 text-yellow-400">📌 Pinned</h3>
          <div className="grid gap-4">
            {pinnedNotes.map(n => <SideNoteCard key={n.id} note={n} onComment={onComment} onToggleResolve={onToggleResolve} onTogglePin={onTogglePin} onOpenMedia={(m) => onOpenMedia && onOpenMedia(m, n.id, n.title)} onOpenSourceMessage={onOpenSourceMessage} />)}
          </div>
        </div>
      )}

      {/* Open SideNotes */}
      <div className="mb-6">
        <h3 className="text-xl font-semibold mb-3 text-blue-400">📋 Open</h3>
        <div className="grid gap-4">
          {openNotes.length === 0 ? <p className="text-slate-500">No open SideNotes</p> : openNotes.map(n => <SideNoteCard key={n.id} note={n} onComment={onComment} onToggleResolve={onToggleResolve} onTogglePin={onTogglePin} onOpenMedia={(m) => onOpenMedia && onOpenMedia(m, n.id, n.title)} onOpenSourceMessage={onOpenSourceMessage} />)}
        </div>
      </div>

      {/* Resolved SideNotes Folder */}
      <div className="mb-6">
        <button onClick={() => setResolvedExpanded(!resolvedExpanded)} className="text-lg font-semibold mb-3 text-green-400 hover:text-green-300 flex items-center gap-2">
          <span>{resolvedExpanded ? '📂' : '📁'}</span>
          <span>Resolved ({resolvedNotes.length})</span>
        </button>
        {resolvedExpanded && (
          <div className="grid gap-4 pl-4 border-l-2 border-green-400/30">
            {resolvedNotes.length === 0 ? <p className="text-slate-500">No resolved SideNotes</p> : resolvedNotes.map(n => <SideNoteCard key={n.id} note={n} onComment={onComment} onToggleResolve={onToggleResolve} onTogglePin={onTogglePin} onDelete={onDelete} onOpenMedia={(m) => onOpenMedia && onOpenMedia(m, n.id, n.title)} onOpenSourceMessage={onOpenSourceMessage} />)}
          </div>
        )}
      </div>
    </section>
  )
}
