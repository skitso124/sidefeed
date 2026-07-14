import React, { useEffect, useState } from 'react'
import { uploadImageToUserPath, validateImageFile } from '../services/firebase/storageService'
import type { MediaAttachment } from '../types'

type MediaItem = MediaAttachment
type PendingUpload = {
  id: string
  previewUrl: string
  uploading: boolean
  progress: number
  uploaded?: MediaItem
  error?: string
}

type Props = {
  onClose: () => void
  onPublish: (payload: { title: string; body: string; media: MediaItem[] }) => void
}

export default function CreatePostModal({ onClose, onPublish }: Props) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [pendingUploads, setPendingUploads] = useState<PendingUpload[]>([])
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [isVisible, setIsVisible] = useState(false)
  const pendingUploadsRef = React.useRef<PendingUpload[]>([])

  useEffect(() => {
    pendingUploadsRef.current = pendingUploads
  }, [pendingUploads])

  useEffect(() => {
    const raf = requestAnimationFrame(() => setIsVisible(true))
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeWithAnimation()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', onKeyDown)
      pendingUploadsRef.current.forEach(item => URL.revokeObjectURL(item.previewUrl))
    }
  }, [])

  const closeWithAnimation = () => {
    setIsVisible(false)
    setTimeout(() => onClose(), 180)
  }

  const isUploading = pendingUploads.some(item => item.uploading)
  const uploadProgress = pendingUploads.length === 0
    ? 0
    : pendingUploads.reduce((sum, item) => sum + item.progress, 0) / pendingUploads.length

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

  const publishPost = () => {
    if (isUploading) {
      setUploadError('Please wait for uploads to finish before publishing.')
      return
    }

    const failedUpload = pendingUploads.find(item => item.error)
    if (failedUpload) {
      setUploadError('Remove failed uploads before publishing.')
      return
    }

    const media = pendingUploads
      .map(item => item.uploaded)
      .filter((item): item is MediaItem => Boolean(item))

    onPublish({ title, body, media })
    pendingUploads.forEach(item => URL.revokeObjectURL(item.previewUrl))
    setPendingUploads([])
    closeWithAnimation()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <div
        className={`absolute inset-0 bg-black/70 transition-opacity duration-200 ${isVisible ? 'opacity-100' : 'opacity-0'}`}
        onClick={closeWithAnimation}
      />
      <div
        className={`relative z-10 w-full max-w-2xl rounded-2xl border border-slate-700 bg-[#0c1118] p-5 shadow-2xl shadow-black/40 transition-all duration-200 ${isVisible ? 'scale-100 opacity-100' : 'scale-95 opacity-0'}`}
      >
        <h3 className="mb-3 text-xl font-semibold">CreatePostModal</h3>
        <input
          value={title}
          onChange={e => setTitle(e.target.value)}
          placeholder="Title"
          className="mb-2 w-full rounded border border-slate-700 bg-transparent p-2"
        />
        <textarea
          value={body}
          onChange={e => setBody(e.target.value)}
          placeholder="Say something..."
          className="mb-2 w-full rounded border border-slate-700 bg-transparent p-2"
          rows={4}
        />

        <div className="mb-3">
          <label className="mb-2 block text-sm">📸 Add photos or videos</label>
          <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" onChange={handleMediaUpload} className="w-full cursor-pointer text-sm" />
        </div>

        {pendingUploads.length > 0 && (
          <div className="mb-3 grid grid-cols-2 gap-2 rounded bg-slate-900 p-2">
            {pendingUploads.map(item => (
              <div key={item.id} className="group relative">
                <img src={item.previewUrl} alt="preview" className="h-24 w-full rounded bg-slate-800 object-cover" />
                {item.uploading && <div className="absolute inset-x-0 bottom-0 rounded-b bg-black/70 px-2 py-1 text-[10px] text-slate-100">Uploading {Math.round(item.progress)}%</div>}
                {item.error && <div className="absolute inset-x-0 bottom-0 rounded-b bg-red-900/80 px-2 py-1 text-[10px] text-red-100">{item.error}</div>}
                <button onClick={() => removeMedia(item.id)} className="absolute right-1 top-1 rounded bg-red-600 px-2 py-1 text-xs text-white opacity-0 group-hover:opacity-100">✕</button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-end gap-2">
          {isUploading && <span className="mr-auto text-sm text-slate-400">Uploading media... {Math.round(uploadProgress)}%</span>}
          <button onClick={closeWithAnimation} className="rounded bg-slate-700 px-4 py-2">Cancel</button>
          <button disabled={isUploading} onClick={publishPost} className="rounded bg-indigo-600 px-4 py-2 disabled:cursor-not-allowed disabled:opacity-60">Publish</button>
        </div>
        {uploadError && <div className="mt-2 text-sm text-red-400">{uploadError}</div>}
        <div className="mt-2 text-xs text-slate-400">Note: Text-only posts will be created as SideNotes; posts that include photos or videos go to the SideFeed.</div>
      </div>
    </div>
  )
}
