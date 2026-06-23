import React, { useEffect, useState } from 'react'

type MediaItem = { type: 'image' | 'video'; url: string; thumbUrl?: string }

type Props = {
  onClose: () => void
  onPublish: (payload: { title: string; body: string; media: MediaItem[] }) => void
}

export default function CreatePostModal({ onClose, onPublish }: Props) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [media, setMedia] = useState<MediaItem[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [isVisible, setIsVisible] = useState(false)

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
    }
  }, [])

  const closeWithAnimation = () => {
    setIsVisible(false)
    setTimeout(() => onClose(), 180)
  }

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
    const loaded: MediaItem[] = []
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

  const publishPost = () => {
    onPublish({ title, body, media })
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
          <input type="file" multiple accept="image/*,video/*" onChange={handleMediaUpload} className="w-full cursor-pointer text-sm" />
        </div>

        {media.length > 0 && (
          <div className="mb-3 grid grid-cols-2 gap-2 rounded bg-slate-900 p-2">
            {media.map((m, i) => (
              <div key={i} className="group relative">
                {m.type === 'image' ? (
                  <img src={m.thumbUrl || m.url} alt="preview" className="h-24 w-full rounded bg-slate-800 object-cover" />
                ) : (
                  <video src={m.url} className="h-24 w-full rounded bg-slate-800 object-cover" />
                )}
                <button onClick={() => removeMedia(i)} className="absolute right-1 top-1 rounded bg-red-600 px-2 py-1 text-xs text-white opacity-0 group-hover:opacity-100">✕</button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-end gap-2">
          {uploading && <span className="mr-auto text-sm text-slate-400">Uploading media…</span>}
          <button onClick={closeWithAnimation} className="rounded bg-slate-700 px-4 py-2">Cancel</button>
          <button onClick={publishPost} className="rounded bg-indigo-600 px-4 py-2">Publish</button>
        </div>
        {uploadError && <div className="mt-2 text-sm text-red-400">{uploadError}</div>}
        <div className="mt-2 text-xs text-slate-400">Note: Text-only posts will be created as SideNotes; posts that include photos or videos go to the SideFeed.</div>
      </div>
    </div>
  )
}
