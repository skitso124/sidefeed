import React, { useEffect, useRef, useState } from 'react'
import type { SideNote, ID, MediaAttachment } from '../types'
import SideNoteCard from './SideNoteCard'
import { uploadImageToUserPath, validateImageFile } from '../services/firebase/storageService'

type PendingUpload = {
  id: string
  previewUrl: string
  uploading: boolean
  progress: number
  uploaded?: MediaAttachment
  error?: string
}

export default function SideNotesView({ notes, onAdd, onComment, onToggleResolve, onTogglePin, onDelete, onOpenMedia, activeNoteId, onOpenSourceMessage }: { notes: SideNote[]; onAdd: (from: any) => Promise<void> | void; onComment: (id: any, text: string) => Promise<void> | void; onToggleResolve: (id: any) => Promise<void> | void; onTogglePin: (id: any) => Promise<void> | void; onDelete: (id: any) => Promise<void> | void; onOpenMedia?: (media: { url: string; thumbUrl?: string; type: 'image' | 'video' }, noteId: any, caption?: string) => void; activeNoteId?: ID | null; onOpenSourceMessage?: (messageId: ID) => void }) {
  const [title, setTitle] = useState('')
  const [resolvedExpanded, setResolvedExpanded] = useState(false)
  const [highlightedNoteId, setHighlightedNoteId] = useState<string | null>(null)
  const [pendingUploads, setPendingUploads] = useState<PendingUpload[]>([])
  const pendingUploadsRef = useRef<PendingUpload[]>([])
  const noteRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const highlightTimeoutRef = useRef<number | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const isUploading = pendingUploads.some(item => item.uploading)
  const uploadProgress = pendingUploads.length === 0
    ? 0
    : pendingUploads.reduce((sum, item) => sum + item.progress, 0) / pendingUploads.length

  useEffect(() => {
    pendingUploadsRef.current = pendingUploads
  }, [pendingUploads])

  useEffect(() => {
    return () => {
      pendingUploadsRef.current.forEach(item => URL.revokeObjectURL(item.previewUrl))
      if (highlightTimeoutRef.current) {
        window.clearTimeout(highlightTimeoutRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!activeNoteId) return
    const activeKey = String(activeNoteId)
    const target = notes.find(note => String(note.id) === activeKey)
    if (!target) return

    if (target.resolved || target.isResolved) {
      setResolvedExpanded(true)
    }

    const raf = window.requestAnimationFrame(() => {
      const node = noteRefs.current[activeKey]
      if (!node) return
      node.scrollIntoView({ behavior: 'smooth', block: 'center' })
      setHighlightedNoteId(activeKey)
      if (highlightTimeoutRef.current) {
        window.clearTimeout(highlightTimeoutRef.current)
      }
      highlightTimeoutRef.current = window.setTimeout(() => {
        setHighlightedNoteId(current => (current === activeKey ? null : current))
      }, 2200)
    })

    return () => window.cancelAnimationFrame(raf)
  }, [activeNoteId, notes])

  const addFiles = async (files: File[]) => {
    for (const file of files) {
      try {
        validateImageFile(file)
      } catch (error) {
        setUploadError(error instanceof Error ? error.message : 'Invalid image file.')
        continue
      }

      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const previewUrl = URL.createObjectURL(file)
      setPendingUploads(prev => [...prev, { id, previewUrl, uploading: true, progress: 0 }])

      try {
        const uploaded = await uploadImageToUserPath(file, progress => {
          setPendingUploads(prev => prev.map(item => item.id === id ? { ...item, progress } : item))
        })
        setPendingUploads(prev => prev.map(item => item.id === id ? {
          ...item,
          uploading: false,
          progress: 100,
          uploaded: {
            type: 'image',
            url: uploaded.imageUrl,
            thumbUrl: uploaded.imageUrl,
            imagePath: uploaded.imagePath,
            imageWidth: uploaded.imageWidth,
            imageHeight: uploaded.imageHeight,
            imageMimeType: uploaded.imageMimeType
          }
        } : item))
      } catch (error) {
        setPendingUploads(prev => prev.map(item => item.id === id ? {
          ...item,
          uploading: false,
          error: error instanceof Error ? error.message : 'Upload failed.'
        } : item))
        setUploadError(error instanceof Error ? error.message : 'Upload failed')
      }
    }
  }

  const handleMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.currentTarget.files
    if (!files || files.length === 0) return

    setUploadError(null)
    try {
      await addFiles(Array.from(files))
    } catch (error) {
      console.error('Upload failed', error)
      setUploadError(error instanceof Error ? error.message : 'Upload failed')
    } finally {
      if (e.currentTarget) e.currentTarget.value = ''
    }
  }

  const removeMedia = (id: string) => {
    const target = pendingUploads.find(item => item.id === id)
    if (target) URL.revokeObjectURL(target.previewUrl)
    setPendingUploads(prev => prev.filter(item => item.id !== id))
  }

  const createNote = () => {
    if (!title.trim()) return
    if (isUploading) {
      setUploadError('Please wait for uploads to finish before creating the SideNote.')
      return
    }
    const failedUpload = pendingUploads.find(item => item.error)
    if (failedUpload) {
      setUploadError('Remove failed uploads before creating the SideNote.')
      return
    }
    const media = pendingUploads
      .map(item => item.uploaded)
      .filter((item): item is MediaAttachment => Boolean(item))
    onAdd({ title, media: media.length > 0 ? media : undefined })
    setTitle('')
    pendingUploads.forEach(item => URL.revokeObjectURL(item.previewUrl))
    setPendingUploads([])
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
          <button disabled={isUploading} className="bg-indigo-600 px-4 rounded disabled:cursor-not-allowed disabled:opacity-60" onClick={createNote}>Create</button>
        </div>
        <p className="text-sm text-slate-500 mt-2">Create a SideNote when something needs attention but should not interrupt the main chat.</p>

        {/* Media Upload */}
        <div className="mt-3">
          <label className="block text-sm mb-2">📸 Add photos (optional)</label>
          <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" onChange={handleMediaUpload} className="w-full text-sm cursor-pointer" />
        </div>

        {/* Media Preview */}
        {pendingUploads.length > 0 && (
          <div className="mt-3 grid grid-cols-2 gap-2 bg-slate-900 p-2 rounded">
            {pendingUploads.map(item => (
              <div key={item.id} className="relative group">
                <img src={item.previewUrl} alt="preview" className="w-full h-24 object-cover rounded bg-slate-800" />
                {item.uploading && <div className="absolute inset-x-0 bottom-0 rounded-b bg-black/70 px-2 py-1 text-[10px] text-slate-100">Uploading {Math.round(item.progress)}%</div>}
                {item.error && <div className="absolute inset-x-0 bottom-0 rounded-b bg-red-900/80 px-2 py-1 text-[10px] text-red-100">{item.error}</div>}
                <button onClick={() => removeMedia(item.id)} className="absolute top-1 right-1 bg-red-600 text-white px-2 py-1 rounded text-xs opacity-0 group-hover:opacity-100">✕</button>
              </div>
            ))}
          </div>
        )}
        {isUploading && <p className="text-sm text-slate-400 mt-2">Uploading media... {Math.round(uploadProgress)}%</p>}
        {uploadError && <p className="text-sm text-red-400 mt-2">{uploadError}</p>}
      </div>

      {/* Pinned SideNotes */}
      {pinnedNotes.length > 0 && (
        <div className="mb-6">
          <h3 className="text-xl font-semibold mb-3 text-yellow-400">📌 Pinned</h3>
          <div className="grid gap-4">
            {pinnedNotes.map(n => (
              <div
                key={n.id}
                ref={node => { noteRefs.current[String(n.id)] = node }}
                className={highlightedNoteId === String(n.id) ? 'rounded-2xl ring-2 ring-indigo-400/70' : ''}
              >
                <SideNoteCard note={n} onComment={onComment} onToggleResolve={onToggleResolve} onTogglePin={onTogglePin} onOpenMedia={(m) => onOpenMedia && onOpenMedia(m, n.id, n.title)} onOpenSourceMessage={onOpenSourceMessage} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Open SideNotes */}
      <div className="mb-6">
        <h3 className="text-xl font-semibold mb-3 text-blue-400">📋 Open</h3>
        <div className="grid gap-4">
          {openNotes.length === 0 ? <p className="text-slate-500">No open SideNotes</p> : openNotes.map(n => (
            <div
              key={n.id}
              ref={node => { noteRefs.current[String(n.id)] = node }}
              className={highlightedNoteId === String(n.id) ? 'rounded-2xl ring-2 ring-indigo-400/70' : ''}
            >
              <SideNoteCard note={n} onComment={onComment} onToggleResolve={onToggleResolve} onTogglePin={onTogglePin} onOpenMedia={(m) => onOpenMedia && onOpenMedia(m, n.id, n.title)} onOpenSourceMessage={onOpenSourceMessage} />
            </div>
          ))}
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
            {resolvedNotes.length === 0 ? <p className="text-slate-500">No resolved SideNotes</p> : resolvedNotes.map(n => (
              <div
                key={n.id}
                ref={node => { noteRefs.current[String(n.id)] = node }}
                className={highlightedNoteId === String(n.id) ? 'rounded-2xl ring-2 ring-indigo-400/70' : ''}
              >
                <SideNoteCard note={n} onComment={onComment} onToggleResolve={onToggleResolve} onTogglePin={onTogglePin} onDelete={onDelete} onOpenMedia={(m) => onOpenMedia && onOpenMedia(m, n.id, n.title)} onOpenSourceMessage={onOpenSourceMessage} />
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
