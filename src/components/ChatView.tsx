import React, { useEffect, useRef, useState } from 'react'
import type { ChatMessage, User, ID, SideNote } from '../types'
import { ChevronDown, Send, UserPlus } from 'lucide-react'

type MemberWithRole = User & { groupRole: 'owner' | 'admin' | 'member' }

export default function ChatView({ messages, onSend, onReplyToMessage, onOpenSideNote, onResolveSideNote, onOpenMedia, onUndoPublish, onUnsendMessage, onAddPerson, onRemoveMember, currentUser, sideNotes, members, friendIds, highlightedMessageId, onClearHighlightedMessage }: { messages: ChatMessage[]; onSend: (text: string, media?: { type: 'image' | 'video'; url: string; thumbUrl?: string }[], title?: string) => Promise<{ postId?: ID; messageId?: ID } | undefined> | { postId?: ID; messageId?: ID } | undefined; onReplyToMessage: (payload: { title: string; body: string; sourceMessageId: ID; sourceMessageText: string; sourceMessageAuthor: string }) => Promise<void> | void; onOpenSideNote: (noteId: ID) => void; onResolveSideNote: (noteId: ID) => Promise<void> | void; onOpenMedia?: (media: { url: string; thumbUrl?: string; type: 'image' | 'video' }, parentKind: 'post' | 'sidenote', parentId: ID, caption?: string) => void; onUndoPublish?: (postId: any, messageId?: any) => Promise<void> | void; onUnsendMessage?: (messageId: ID, removeFromFeed?: boolean) => Promise<void> | void; onAddPerson?: () => void; onRemoveMember?: (memberId: string, memberName: string) => Promise<void> | void; currentUser: User; sideNotes?: SideNote[]; members: MemberWithRole[]; friendIds: string[]; highlightedMessageId?: ID | null; onClearHighlightedMessage?: () => void }) {
  const [text, setText] = useState('')
  const [postTitle, setPostTitle] = useState('')
  const [undoInfo, setUndoInfo] = useState<{ postId: any; messageId: any } | null>(null)
  const [pendingUnsend, setPendingUnsend] = useState<{ id: ID; feedPostId?: ID } | null>(null)
  const [media, setMedia] = useState<{ type: 'image' | 'video'; url: string; thumbUrl?: string }[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [showMembersMenu, setShowMembersMenu] = useState(false)
  const [membersMenuMessage, setMembersMenuMessage] = useState<string | null>(null)
  const [closingSideNoteIds, setClosingSideNoteIds] = useState<ID[]>([])
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null)
  const [replyTitle, setReplyTitle] = useState('')
  const [replyBody, setReplyBody] = useState('')
  const membersMenuRef = useRef<HTMLDivElement | null>(null)
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({})

  useEffect(() => {
    if (!showMembersMenu) return

    const onPointerDown = (event: MouseEvent) => {
      if (membersMenuRef.current && !membersMenuRef.current.contains(event.target as Node)) {
        setShowMembersMenu(false)
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowMembersMenu(false)
      }
    }

    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [showMembersMenu])

  useEffect(() => {
    if (!highlightedMessageId) return
    const key = String(highlightedMessageId)
    const node = messageRefs.current[key]
    if (!node) return

    node.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const timeoutId = window.setTimeout(() => {
      if (onClearHighlightedMessage) {
        onClearHighlightedMessage()
      }
    }, 2200)

    return () => window.clearTimeout(timeoutId)
  }, [highlightedMessageId, onClearHighlightedMessage])

  const truncateMessage = (message: string, maxLength = 60) => {
    const trimmed = message.trim().replace(/\s+/g, ' ')
    if (trimmed.length <= maxLength) return trimmed
    return `${trimmed.slice(0, maxLength - 1).trimEnd()}…`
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

  const filesToLocalMedia = async (files: FileList) => {
    const loaded: { type: 'image' | 'video'; url: string; thumbUrl?: string }[] = []
    const readers = Array.from(files).map(file => {
      return new Promise<{ type: 'image' | 'video'; url: string; thumbUrl?: string }>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = async () => {
          const url = reader.result as string
          const isImage = file.type.startsWith('image/')
          if (isImage) {
            try {
              const resized = await resizeImageCanvas(url)
              resolve({ type: 'image', url: resized, thumbUrl: resized })
            } catch (err) {
              reject(err)
            }
          } else {
            resolve({ type: 'video', url, thumbUrl: undefined })
          }
        }
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(file)
      })
    })
    return Promise.all(readers)
  }

  const sendChat = async () => {
    const result = await onSend(text, media.length > 0 ? media : undefined, postTitle)
    if (result && result.postId) {
      setUndoInfo({ postId: result.postId, messageId: result.messageId })
      setTimeout(() => setUndoInfo(null), 6000)
    }
    setText('')
    setMedia([])
    setPostTitle('')
  }

  const unresolvedSideNotes = (sideNotes || []).filter(note => !(note.isResolved ?? note.resolved))
  const currentMember = members.find(member => String(member.id) === String(currentUser.id))
  const canAddPeople = currentMember?.groupRole === 'owner' || currentMember?.groupRole === 'admin'
  const canRemovePeople = canAddPeople

  const resolveFromChat = (noteId: ID) => {
    setClosingSideNoteIds(prev => prev.includes(noteId) ? prev : [...prev, noteId])
    window.setTimeout(() => {
      Promise.resolve(onResolveSideNote(noteId)).catch(() => undefined)
      setClosingSideNoteIds(prev => prev.filter(id => id !== noteId))
    }, 220)
  }

  const beginReply = (message: ChatMessage) => {
    setReplyTarget(message)
    setReplyTitle(`${message.author} - ${truncateMessage(message.text)}`)
    setReplyBody('')
  }

  const cancelReply = () => {
    setReplyTarget(null)
    setReplyTitle('')
    setReplyBody('')
  }

  const submitReplyAsSideNote = () => {
    if (!replyTarget) return
    const title = replyTitle.trim()
    const body = replyBody.trim()
    if (!title || !body) return

    Promise.resolve(onReplyToMessage({
      title,
      body,
      sourceMessageId: replyTarget.id,
      sourceMessageText: replyTarget.text,
      sourceMessageAuthor: replyTarget.author
    })).catch(() => undefined)
    cancelReply()
  }

  return (
    <section>
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold">Group Chat</h2>
          <p className="text-sm text-slate-400">Fast messages. Create SideNotes from any message.</p>
        </div>
        <div ref={membersMenuRef} className="relative">
          <button
            onClick={() => setShowMembersMenu(prev => !prev)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0d1724] px-3 py-2 text-sm text-white hover:border-indigo-500 hover:bg-[#132031]"
          >
            Members
            <ChevronDown size={14} className={`transition-transform ${showMembersMenu ? 'rotate-180' : ''}`} />
          </button>
          {showMembersMenu && (
            <div className="absolute right-0 top-full z-30 mt-2 w-64 overflow-hidden rounded-2xl border border-slate-700 bg-[#0b111b] shadow-2xl shadow-black/40">
              <div className="border-b border-slate-800 px-4 py-3 text-xs uppercase tracking-[0.2em] text-slate-500">Current Group</div>
              {canAddPeople && onAddPerson && (
                <div className="border-b border-slate-800 p-2">
                  <button
                    onClick={() => {
                      setShowMembersMenu(false)
                      onAddPerson()
                    }}
                    className="flex w-full items-center gap-2 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3 py-2 text-left text-sm text-indigo-100 hover:bg-indigo-500/20"
                  >
                    <UserPlus size={14} />
                    Add person
                  </button>
                </div>
              )}
              {membersMenuMessage && (
                <div className="border-b border-slate-800 px-3 py-2 text-xs text-slate-300">{membersMenuMessage}</div>
              )}
              <div className="max-h-72 overflow-auto p-2">
                {members.map(member => {
                  const online = member.status === 'online' || member.status === 'Online'
                  const friend = friendIds.includes(String(member.id))
                  const canRemoveThisMember = canRemovePeople && member.groupRole === 'member' && String(member.id) !== String(currentUser.id)
                  return (
                    <div key={member.id} className="flex items-center justify-between rounded-xl px-3 py-2 text-sm hover:bg-slate-800/80">
                      <div className="min-w-0 flex items-center gap-2">
                        <div className="h-8 w-8 overflow-hidden rounded-full bg-slate-700 flex items-center justify-center text-xs font-semibold">
                          {member.avatarUrl ? <img src={member.avatarUrl} alt={member.name} className="h-full w-full object-cover" /> : member.name[0]}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-100">{member.name}</div>
                          <div className="truncate text-xs text-slate-500 capitalize inline-flex items-center gap-2">
                            <span>{member.groupRole}</span>
                            {friend && <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] uppercase tracking-wide text-indigo-200">Friend</span>}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 flex items-center gap-2">
                        <span className={`rounded-full px-2 py-0.5 text-xs ${online ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-700 text-slate-300'}`}>
                          {online ? 'Online' : 'Offline'}
                        </span>
                        {canRemoveThisMember && onRemoveMember && (
                          <button
                            onClick={async () => {
                              const confirmed = window.confirm(`Remove ${member.name} from this group?`)
                              if (!confirmed) return
                              setMembersMenuMessage(null)
                              try {
                                await onRemoveMember(String(member.id), member.name)
                                setMembersMenuMessage(`${member.name} was removed.`)
                              } catch (error) {
                                const message = error instanceof Error ? error.message : 'Failed to remove member.'
                                setMembersMenuMessage(message)
                              }
                            }}
                            className="rounded-full border border-red-700/50 bg-red-900/20 px-2 py-0.5 text-xs text-red-200 hover:bg-red-900/40"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </header>

      <div className="mb-4 h-[60vh] overflow-auto p-3 space-y-3 bg-[#07101a] rounded-lg border border-slate-800">
        {messages.length === 0 && (
          <div className="rounded-lg border border-slate-800 bg-[#0b1521] px-3 py-4 text-center text-sm text-slate-400">
            No messages yet. Start the conversation.
          </div>
        )}
        {messages.map(m => {
          const isCurrentUser = m.author === currentUser.name
          const highlighted = highlightedMessageId !== null && highlightedMessageId !== undefined && String(highlightedMessageId) === String(m.id)
          return (
            <div
              key={m.id}
              ref={node => { messageRefs.current[String(m.id)] = node }}
              className={`flex items-start gap-3 rounded-xl px-2 py-2 transition-colors ${isCurrentUser ? 'flex-row-reverse' : ''} ${highlighted ? 'bg-indigo-500/15 ring-1 ring-indigo-400/60' : ''}`}
            >
              <div className={`w-10 h-10 rounded-full flex items-center justify-center font-semibold flex-shrink-0 overflow-hidden ${isCurrentUser ? 'bg-indigo-600' : 'bg-slate-700'}`}>
                {isCurrentUser && currentUser.avatarUrl ? (
                  <img src={currentUser.avatarUrl} alt={currentUser.name} className="h-full w-full object-cover" />
                ) : (
                  m.author[0]
                )}
              </div>
              <div className={`flex-1 flex flex-col ${isCurrentUser ? 'items-end text-right' : 'items-start'}`}>
                <div className={`flex items-center justify-between text-sm text-slate-300 ${isCurrentUser ? 'flex-row-reverse' : ''}`}>
                  <strong>{m.author}</strong>
                  <span className="text-xs text-slate-500">{m.time}</span>
                </div>
                <p className={`mt-1 inline-block px-3 py-2 rounded-lg ${isCurrentUser ? 'bg-indigo-600' : 'bg-slate-800'}`}>{m.text}</p>
                {m.media && m.media.length > 0 && (
                  <div className={`mt-2 grid grid-cols-2 gap-2 w-full max-w-sm ${isCurrentUser ? 'ml-auto' : ''}`}>
                    {m.media.map((mm, idx) => (
                      <div key={idx} className="rounded overflow-hidden bg-slate-900">
                        {mm.type === 'image' ? (
                          <button onClick={() => m.feedPostId && onOpenMedia && onOpenMedia({ url: mm.url, thumbUrl: mm.thumbUrl, type: 'image' }, 'post', m.feedPostId)} className="block w-full">
                            <img src={mm.thumbUrl || mm.url} alt="chat-media" className="w-full h-24 object-cover" />
                          </button>
                        ) : (
                          <video src={mm.url} controls className="w-full h-24 object-cover" />
                        )}
                      </div>
                    ))}
                  </div>
                )}
                <div className={`mt-2 text-xs text-slate-400 flex gap-3 ${isCurrentUser ? 'justify-end' : ''}`}>
                  <button onClick={() => beginReply(m)} className="hover:underline">Reply</button>
                  {isCurrentUser && onUnsendMessage && (
                    <button onClick={() => setPendingUnsend({ id: m.id, feedPostId: m.feedPostId })} className="hover:underline text-red-300">Unsend</button>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="mb-4 rounded-lg border border-slate-800 bg-[#07101a] p-3">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-200">Open SideNotes in Chat</h3>
          <span className="text-xs text-slate-500">{unresolvedSideNotes.length} open</span>
        </div>
        {unresolvedSideNotes.length === 0 ? (
          <div className="text-sm text-slate-500">All SideNotes are resolved.</div>
        ) : (
          <div className="space-y-2">
            {unresolvedSideNotes.map(note => {
              const closing = closingSideNoteIds.includes(note.id)
              return (
                <div
                  key={note.id}
                  className={`flex items-center justify-between rounded-lg border border-slate-800 bg-[#0d1724] px-3 py-2 transition-all duration-200 ${closing ? 'opacity-0 scale-[0.98]' : 'opacity-100 scale-100'}`}
                >
                  <button onClick={() => onOpenSideNote(note.id)} className="min-w-0 text-left">
                    <div className="truncate text-sm font-medium text-slate-100">{note.title}</div>
                    <div className="truncate text-xs text-slate-500">{note.createdBy}</div>
                  </button>
                  <button
                    onClick={() => resolveFromChat(note.id)}
                    className="rounded bg-emerald-700 px-2 py-1 text-xs text-white hover:bg-emerald-600"
                  >
                    Resolve
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="mb-2">
        <label className="block text-sm mb-1">📎 Attach photos (optional)</label>
        <input type="file" multiple accept="image/*,video/*" onChange={async e => {
          const files = e.currentTarget?.files
          if (!files || files.length === 0) return
          setUploading(true)
          setUploadError(null)
          try {
            const uploaded = await filesToLocalMedia(files)
            setMedia(prev => [...prev, ...uploaded])
          } catch (err) {
            console.error('Upload failed', err)
            setUploadError(err instanceof Error ? err.message : 'Upload failed')
          } finally {
            setUploading(false)
            if (e.currentTarget) e.currentTarget.value = ''
          }
        }} className="w-full text-sm cursor-pointer" />
        {media.length > 0 && (
          <div className="mt-2 grid grid-cols-3 gap-2">
            {media.map((mItem, i) => (
              <div key={i} className="relative">
                {mItem.type === 'image' ? <img src={mItem.thumbUrl || mItem.url} className="w-full h-20 object-cover rounded" /> : <video src={mItem.url} className="w-full h-20 object-cover rounded" />}
                <button onClick={() => setMedia(prev => prev.filter((_, idx) => idx !== i))} className="absolute top-1 right-1 bg-red-600 text-white px-2 py-1 rounded text-xs">✕</button>
              </div>
            ))}
          </div>
        )}
        {media.length > 0 && (
          <div className="mt-2">
            <label className="block text-sm mb-1">Post title (editable)</label>
            <input value={postTitle} onChange={e => setPostTitle(e.target.value)} placeholder="Title for the SideFeed post" className="w-full p-2 bg-transparent border border-slate-700 rounded" />
          </div>
        )}
        {uploadError && <div className="mt-2 text-sm text-red-400">{uploadError}</div>}
      </div>

      <div className="flex gap-2">
        <input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), sendChat())} placeholder="Message the group" className="flex-1 p-3 bg-[#07111a] rounded-lg border border-slate-800" />
        <button onClick={sendChat} className="bg-indigo-600 px-4 py-2 rounded-lg"><Send size={16} /></button>
        {uploading && <span className="text-sm text-slate-400">Uploading…</span>}
      </div>
      {undoInfo && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#0b0c10] border border-slate-800 p-3 rounded shadow-lg flex items-center gap-3">
          <div className="text-sm">Published to SideFeed</div>
          <button onClick={() => { if (onUndoPublish) onUndoPublish(undoInfo.postId, undoInfo.messageId); setUndoInfo(null) }} className="text-sm bg-slate-700 px-3 py-1 rounded">Undo</button>
        </div>
      )}
      {pendingUnsend !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60" onClick={() => setPendingUnsend(null)} />
          <div className="bg-[#0b0c10] p-4 rounded shadow-lg z-10 w-80 border border-slate-800">
            <div className="mb-2">Remove this message from:</div>
            <div className="text-sm text-slate-400 mb-4">Choose whether to remove only from main chat, or from both main chat and SideFeed.</div>
            <div className="flex flex-col gap-2">
              <button onClick={() => { if (onUnsendMessage) onUnsendMessage(pendingUnsend.id, false); setPendingUnsend(null) }} className="px-3 py-2 rounded bg-slate-700 text-left">Main Chat only</button>
              {pendingUnsend.feedPostId ? (
                <button onClick={() => { if (onUnsendMessage) onUnsendMessage(pendingUnsend.id, true); setPendingUnsend(null) }} className="px-3 py-2 rounded bg-red-700 text-left">Main Chat + SideFeed</button>
              ) : (
                <button disabled className="px-3 py-2 rounded bg-slate-800 text-left text-slate-500 cursor-not-allowed">Main Chat + SideFeed (not available)</button>
              )}
              <button onClick={() => setPendingUnsend(null)} className="px-3 py-1 rounded bg-slate-800 mt-1">Cancel</button>
            </div>
          </div>
        </div>
      )}
      {replyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/65" onClick={cancelReply} />
          <div className="relative z-10 w-[min(640px,92vw)] rounded-xl border border-slate-700 bg-[#0b111b] p-4 shadow-2xl shadow-black/40">
            <h3 className="text-lg font-semibold text-white">Reply as SideNote</h3>
            <p className="mt-1 text-sm text-slate-400">Create a SideNote linked to {replyTarget.author}'s message.</p>
            <div className="mt-4 grid gap-3">
              <label className="text-sm text-slate-300">
                SideNote title
                <input
                  value={replyTitle}
                  readOnly
                  className="mt-1 w-full rounded border border-slate-700 bg-[#07111a] p-2 text-sm text-slate-200"
                  placeholder="Auto-generated title"
                />
              </label>
              <label className="text-sm text-slate-300">
                Reply
                <textarea
                  value={replyBody}
                  onChange={e => setReplyBody(e.target.value)}
                  rows={4}
                  placeholder="Write your reply..."
                  className="mt-1 w-full rounded border border-slate-700 bg-[#07111a] p-2 text-sm"
                />
              </label>
              {replyTarget && (
                <div className="rounded-lg border border-slate-800 bg-black/20 p-3 text-sm text-slate-400">
                  <div className="mb-1 text-xs uppercase tracking-[0.2em] text-slate-500">Source message</div>
                  <div className="font-medium text-slate-200">{replyTarget.author}</div>
                  <div className="mt-1 whitespace-pre-wrap">{replyTarget.text}</div>
                </div>
              )}
            </div>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button onClick={cancelReply} className="rounded bg-slate-700 px-3 py-2 text-sm text-white hover:bg-slate-600">Cancel</button>
              <button onClick={submitReplyAsSideNote} className="rounded bg-indigo-600 px-3 py-2 text-sm text-white hover:bg-indigo-500">Create SideNote</button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
