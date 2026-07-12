import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Timestamp } from 'firebase/firestore'
import { useAuth } from './context/AuthContext'
import LoginPage from './components/LoginPage'
import SignupPage from './components/SignupPage'
import Sidebar from './components/Sidebar'
import ChatView from './components/ChatView'
import FeedView from './components/FeedView'
import SideNotesView from './components/SideNotesView'
import MembersView from './components/MembersView'
import SettingsPage from './components/SettingsPage'
import GroupsView from './components/GroupsView'
import FriendsView from './components/FriendsView'
import type { ChatMessage, FeedPost, SideNote, ID } from './types'
import PhotoModal from './components/PhotoModal'
import NotificationBell from './components/NotificationBell'
import UnreadBadge from './components/UnreadBadge'
import { useGroups } from './context/GroupContext'
import { useProfile } from './context/ProfileContext'
import { useFriends } from './context/FriendsContext'
import { useUnreadCounts } from './hooks/useUnreadCounts'
import { useNotifications } from './hooks/useNotifications'
import { useChatReadState, useSidefeedReadState, useSidenoteReadState } from './hooks/useReadState'
import { Menu, LogOut } from 'lucide-react'
import { ensureDefaultGroupForUser } from './services/firebase/groupsService'
import type { AppNotification } from './services/firebase/notificationService'
import {
  deleteMessage,
  listenToGroupMessages,
  sendMessage,
  sendMessageWithMedia,
  type FirestoreMessage
} from './services/firebase/messagesService'
import {
  addPostComment,
  createPost,
  deletePost,
  likePost,
  listenToGroupPostComments,
  listenToGroupPosts,
  pinPost,
  unlikePost,
  unpinPost,
  type FirestorePost,
  type FirestorePostComment
} from './services/firebase/postsService'
import {
  addSideNoteComment,
  createSideNote,
  createSideNoteFromMessage,
  deleteSideNote,
  listenToGroupSideNotes,
  reopenSideNote,
  resolveSideNote,
  setSideNotePinned,
  type FirestoreSideNote
} from './services/firebase/sideNotesService'

type AuthPage = 'login' | 'signup'

const STORAGE_KEYS = {
  active: (userId: string) => `sidefeed-active-${userId}`
}

function loadFromStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback
  try {
    const value = window.localStorage.getItem(key)
    return value ? (JSON.parse(value) as T) : fallback
  } catch {
    return fallback
  }
}

function toClock(value: unknown): string {
  if (!value) return 'Just now'
  if (value instanceof Timestamp) return value.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  if (typeof value === 'string') return value
  return 'Just now'
}

function toFriendlyGroupError(error: unknown): string {
  if (error instanceof Error) {
    const message = error.message.toLowerCase()
    if (message.includes('no longer exists')) return 'This group no longer exists.'
    if (message.includes('no longer a member')) return 'You are no longer a member of this group.'
    if (message.includes('administrator')) return error.message
    if (message.includes('already')) return error.message
    return error.message
  }
  return 'Something went wrong. Please try again.'
}

function AppContent() {
  const { profile, asUser } = useProfile()
  const { groups, currentGroup, allUsers, createGroup, joinGroup, leaveGroup, switchGroup, generateInviteLink, inviteMemberToGroup, addPeopleToGroup, removeMember, transferAdmin, updateGroup } = useGroups()
  const { isFriend, friendIds } = useFriends()
  const { user, logout } = useAuth()
  const { byGroupId, unreadByGroup, totals } = useUnreadCounts()
  const {
    notifications,
    unreadCount,
    loading: notificationsLoading,
    loadingMore: notificationsLoadingMore,
    hasMore: notificationsHasMore,
    error: notificationsError,
    prefs: notificationPrefs,
    markOneAsRead,
    markEverythingAsRead,
    loadMore: loadMoreNotifications,
    updatePreferences: updateNotificationPreferences
  } = useNotifications()

  const [active, setActive] = useState<'groups' | 'friends' | 'chat' | 'feed' | 'sidenotes' | 'members' | 'settings'>(() => user ? loadFromStorage(STORAGE_KEYS.active(user.uid), 'chat') : 'chat')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [posts, setPosts] = useState<FeedPost[]>([])
  const [postComments, setPostComments] = useState<FirestorePostComment[]>([])
  const [sideNotes, setSideNotes] = useState<SideNote[]>([])
  const [likedPostIds, setLikedPostIds] = useState<string[]>([])
  const [activeSideNoteId, setActiveSideNoteId] = useState<ID | null>(null)
  const [highlightedMessageId, setHighlightedMessageId] = useState<ID | null>(null)
  const [mediaModalOpen, setMediaModalOpen] = useState(false)
  const [mediaModalSelection, setMediaModalSelection] = useState<{ url: string; thumbUrl?: string; type: 'image' | 'video'; caption?: string } | null>(null)
  const [mediaModalParent, setMediaModalParent] = useState<{ kind: 'post' | 'sidenote'; id: ID } | null>(null)
  const [showMenu, setShowMenu] = useState(false)
  const [uiError, setUiError] = useState<string | null>(null)
  const previousDisplayNameRef = useRef(profile.displayName)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const seenNotificationIdsRef = useRef<Set<string>>(new Set())

  const chatReadState = useChatReadState(currentGroup?.id || null)
  const sidefeedReadState = useSidefeedReadState(currentGroup?.id || null)
  const sidenoteReadState = useSidenoteReadState(currentGroup?.id || null)

  useEffect(() => {
    if (user) {
      window.localStorage.setItem(STORAGE_KEYS.active(user.uid), JSON.stringify(active))
    }
  }, [active, user])

  useEffect(() => {
    if (!user || !currentGroup) {
      setMessages([])
      setPosts([])
      setPostComments([])
      setSideNotes([])
      return
    }

    const unsubMessages = listenToGroupMessages(currentGroup.id, next => {
      const mapped = next.map((msg: FirestoreMessage) => ({
        id: msg.id || '',
        groupId: msg.groupId,
        author: msg.senderName,
        text: msg.text,
        time: toClock(msg.createdAt),
        media: msg.media || [],
        feedPostId: msg.feedPostId
      }))
      setMessages(mapped)
    })

    const unsubPosts = listenToGroupPosts(currentGroup.id, next => {
      const mapped = next.map((post: FirestorePost) => ({
        id: post.id || '',
        groupId: post.groupId,
        author: post.authorName,
        time: toClock(post.createdAt),
        title: post.title || '',
        body: post.body || '',
        media: post.media || [],
        likes: Array.isArray(post.likes) ? post.likes.length : 0,
        pinned: Boolean(post.pinned),
        comments: []
      }))
      setPosts(mapped)
    })

    const unsubComments = listenToGroupPostComments(currentGroup.id, next => {
      setPostComments(next)
    })

    const unsubSideNotes = listenToGroupSideNotes(currentGroup.id, next => {
      const mapped: SideNote[] = next.map((note: FirestoreSideNote) => ({
        id: note.id || '',
        groupId: note.groupId,
        title: note.title,
        body: note.body,
        createdBy: note.createdByName,
        sourceMessageId: note.sourceMessageId,
        sourceMessageText: note.sourceMessageText,
        sourceMessageAuthor: note.sourceMessageAuthor,
        originalMessage: note.sourceMessageText,
        status: note.status === 'resolved' ? 'Resolved' : (note.pinned ? 'Pinned' : 'Open') as SideNote['status'],
        pinned: Boolean(note.pinned),
        resolved: note.status === 'resolved',
        isResolved: note.status === 'resolved',
        comments: note.comments || [],
        time: toClock(note.createdAt),
        media: note.media || []
      }))
      setSideNotes(mapped)
    })

    return () => {
      unsubMessages()
      unsubPosts()
      unsubComments()
      unsubSideNotes()
    }
  }, [user, currentGroup])

  useEffect(() => {
    if (!highlightedMessageId) return
    if (active !== 'chat') {
      setActive('chat')
    }
  }, [highlightedMessageId, active])

  useEffect(() => {
    if (!showMenu) return

    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowMenu(false)
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowMenu(false)
      }
    }

    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [showMenu])

  useEffect(() => {
    const previousName = previousDisplayNameRef.current
    const nextName = profile.displayName.trim()
    if (!nextName || previousName === nextName) return
    previousDisplayNameRef.current = nextName
  }, [profile.displayName])

  useEffect(() => {
    if (!notificationPrefs.browserNotifications) return
    if (typeof window === 'undefined' || !('Notification' in window)) return
    if (Notification.permission !== 'granted') return

    notifications.forEach(item => {
      if (item.isRead) return
      if (item.actorId === String(asUser.id)) return
      if (seenNotificationIdsRef.current.has(item.id)) return

      seenNotificationIdsRef.current.add(item.id)
      const body = notificationPrefs.showMessagePreviews ? item.preview : 'New activity in your group.'
      const browserNotification = new Notification(item.groupName || 'SideFeed', {
        body,
        tag: item.id
      })

      browserNotification.onclick = () => {
        window.focus()
        openNotificationTarget(item)
      }

      if (notificationPrefs.notificationSounds && document.visibilityState !== 'visible') {
        try {
          const context = new (window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext || AudioContext)()
          const oscillator = context.createOscillator()
          const gain = context.createGain()
          oscillator.type = 'sine'
          oscillator.frequency.value = 820
          gain.gain.value = 0.0001
          oscillator.connect(gain)
          gain.connect(context.destination)
          oscillator.start()
          gain.gain.exponentialRampToValueAtTime(0.03, context.currentTime + 0.01)
          gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.18)
          oscillator.stop(context.currentTime + 0.2)
        } catch {
          // Ignore sound playback failures due to autoplay restrictions.
        }
      }
    })
  }, [notifications, notificationPrefs.browserNotifications, notificationPrefs.notificationSounds, notificationPrefs.showMessagePreviews, asUser.id])

  const groupMessages = useMemo(() => currentGroup ? messages.filter(m => m.groupId === currentGroup.id) : [], [messages, currentGroup])

  const groupPosts = useMemo(() => {
    if (!currentGroup) return []
    return posts
      .filter(post => post.groupId === currentGroup.id)
      .map(post => ({
        ...post,
        comments: postComments
          .filter(comment => comment.postId === post.id)
          .map(comment => ({
            id: comment.id || '',
            author: comment.authorName,
            text: comment.text,
            time: toClock(comment.createdAt)
          }))
      }))
  }, [posts, postComments, currentGroup])

  const groupSideNotes = useMemo(() => currentGroup ? sideNotes.filter(n => n.groupId === currentGroup.id) : [], [sideNotes, currentGroup])

  useEffect(() => {
    if (!currentGroup) return
    if (active !== 'chat') return
    if (document.visibilityState !== 'visible') return

    chatReadState.markAsRead().catch(() => undefined)
  }, [active, currentGroup, groupMessages.length])

  useEffect(() => {
    if (!currentGroup) return
    if (active !== 'feed') return
    if (document.visibilityState !== 'visible') return

    sidefeedReadState.markAsRead().catch(() => undefined)
  }, [active, currentGroup, groupPosts.length, postComments.length])

  useEffect(() => {
    if (!currentGroup) return
    if (active !== 'sidenotes') return
    if (document.visibilityState !== 'visible') return

    sidenoteReadState.markAsRead().catch(() => undefined)
  }, [active, currentGroup, groupSideNotes.length])

  const currentMembers = useMemo(() => {
    if (!currentGroup) return []
    const adminId = String(currentGroup.adminId || currentGroup.ownerId)
    return currentGroup.memberIds.map(memberId => {
      const member = allUsers.find(u => String(u.id) === String(memberId)) || { id: memberId, name: `User ${memberId}` }
      const groupRole: 'owner' | 'admin' | 'member' = String(memberId) === String(currentGroup.ownerId)
        ? 'owner'
        : String(memberId) === adminId
          ? 'admin'
          : 'member'
      return { ...member, groupRole }
    })
  }, [currentGroup, allUsers])

  async function sendMessageHandler(text: string, media?: { type: 'image' | 'video'; url: string; thumbUrl?: string }[], title?: string) {
    if (!currentGroup) return undefined
    if (!text.trim() && (!media || media.length === 0)) return undefined

    try {
      if (media && media.length > 0) {
        const postId = await createPost({
          groupId: currentGroup.id,
          authorName: profile.displayName,
          authorPhotoURL: profile.avatarUrl,
          title: title?.trim() ? title.trim() : (text?.trim() ? text.trim() : 'Photo from chat'),
          body: text || '',
          media
        })

        const messageId = await sendMessageWithMedia({
          groupId: currentGroup.id,
          senderName: profile.displayName,
          senderPhotoURL: profile.avatarUrl,
          text: text || '',
          media,
          feedPostId: postId
        })

        return { postId, messageId }
      }

      const messageId = await sendMessage({
        groupId: currentGroup.id,
        senderName: profile.displayName,
        senderPhotoURL: profile.avatarUrl,
        text
      })
      return { messageId }
    } catch (error) {
      setUiError(error instanceof Error ? error.message : 'Failed to send message.')
      return undefined
    }
  }

  async function undoPublish(postId: any, messageId?: any) {
    try {
      if (messageId) {
        await deleteMessage(String(messageId))
      }
      await deletePost(String(postId))
    } catch (error) {
      setUiError(error instanceof Error ? error.message : 'Failed to undo publish.')
    }
  }

  async function unsendMessage(messageId: ID, removeFromFeed?: boolean) {
    try {
      const target = messages.find(m => String(m.id) === String(messageId))
      await deleteMessage(String(messageId))
      if (removeFromFeed && target?.feedPostId) {
        await deletePost(String(target.feedPostId))
      }
    } catch (error) {
      setUiError(error instanceof Error ? error.message : 'Failed to unsend message.')
    }
  }

  async function addPostHandler(post: Partial<FeedPost>) {
    if (!currentGroup) return
    try {
      await createPost({
        groupId: currentGroup.id,
        authorName: profile.displayName,
        authorPhotoURL: profile.avatarUrl,
        title: post.title,
        body: post.body,
        media: post.media
      })
      setActive('feed')
    } catch (error) {
      setUiError(error instanceof Error ? error.message : 'Failed to create post.')
    }
  }

  async function addCommentToPost(postId: any, text: string) {
    if (!text.trim() || !currentGroup) return
    try {
      await addPostComment({
        postId: String(postId),
        groupId: currentGroup.id,
        authorName: profile.displayName,
        authorPhotoURL: profile.avatarUrl,
        text: text.trim()
      })
    } catch (error) {
      setUiError(error instanceof Error ? error.message : 'Failed to add comment.')
    }
  }

  async function likePostHandler(postId: any) {
    try {
      const key = String(postId)
      if (likedPostIds.includes(key)) {
        await unlikePost(key)
        setLikedPostIds(prev => prev.filter(id => id !== key))
      } else {
        await likePost(key)
        setLikedPostIds(prev => [...prev, key])
      }
    } catch (error) {
      setUiError(error instanceof Error ? error.message : 'Failed to update like.')
    }
  }

  async function togglePinPost(postId: any) {
    try {
      const target = posts.find(post => String(post.id) === String(postId))
      if (!target) return
      if (target.pinned) await unpinPost(String(postId))
      else await pinPost(String(postId))
    } catch (error) {
      setUiError(error instanceof Error ? error.message : 'Failed to update pin state.')
    }
  }

  async function deletePostHandler(postId: any) {
    try {
      await deletePost(String(postId))
    } catch (error) {
      setUiError(error instanceof Error ? error.message : 'Failed to delete post.')
    }
  }

  async function createSideNoteHandler(from: { title?: string; body?: string; originalMessage?: string; media?: { type: 'image' | 'video'; url: string; thumbUrl?: string }[]; sourceMessageId?: ID; sourceMessageText?: string; sourceMessageAuthor?: string } | null) {
    if (!currentGroup) return
    try {
      const sourceMessageText = from?.sourceMessageText || from?.originalMessage || ''
      const replyBody = from?.body || from?.originalMessage || ''

      let noteId = ''
      if (from?.sourceMessageId !== undefined) {
        noteId = await createSideNoteFromMessage({
          groupId: currentGroup.id,
          title: from?.title || 'New SideNote',
          body: replyBody,
          sourceMessageId: String(from.sourceMessageId),
          sourceMessageText,
          sourceMessageAuthor: from?.sourceMessageAuthor || '',
          createdByName: profile.displayName,
          createdByPhotoURL: profile.avatarUrl,
          media: from?.media
        })
      } else {
        noteId = await createSideNote({
          groupId: currentGroup.id,
          title: from?.title || 'New SideNote',
          body: replyBody,
          createdByName: profile.displayName,
          createdByPhotoURL: profile.avatarUrl,
          media: from?.media
        })
      }

      setActive('sidenotes')
      setActiveSideNoteId(noteId)
    } catch (error) {
      setUiError(error instanceof Error ? error.message : 'Failed to create SideNote.')
    }
  }

  function openSideNote(noteId: ID) {
    setActive('sidenotes')
    setActiveSideNoteId(noteId)
  }

  async function addCommentToSideNoteHandler(noteId: any, text: string) {
    if (!text.trim()) return
    try {
      await addSideNoteComment(String(noteId), {
        id: Date.now(),
        author: profile.displayName,
        authorId: String(profile.id),
        text: text.trim(),
        time: 'Just now'
      })
    } catch (error) {
      setUiError(error instanceof Error ? error.message : 'Failed to add SideNote comment.')
    }
  }

  async function toggleResolve(noteId: any) {
    try {
      const target = sideNotes.find(note => String(note.id) === String(noteId))
      if (!target) return
      if (target.resolved || target.isResolved) await reopenSideNote(String(noteId))
      else await resolveSideNote(String(noteId))
    } catch (error) {
      setUiError(error instanceof Error ? error.message : 'Failed to update SideNote status.')
    }
  }

  async function togglePin(noteId: any) {
    try {
      const target = sideNotes.find(note => String(note.id) === String(noteId))
      if (!target) return
      await setSideNotePinned(String(noteId), !target.pinned)
    } catch (error) {
      setUiError(error instanceof Error ? error.message : 'Failed to update SideNote pin.')
    }
  }

  async function deleteSideNoteHandler(noteId: any) {
    try {
      await deleteSideNote(String(noteId))
    } catch (error) {
      setUiError(error instanceof Error ? error.message : 'Failed to delete SideNote.')
    }
  }

  function openSourceChatMessage(messageId: ID) {
    setActive('chat')
    setHighlightedMessageId(messageId)
  }

  function openMediaViewer(media: { url: string; thumbUrl?: string; type: 'image' | 'video' }, parentKind: 'post' | 'sidenote', parentId: ID, caption?: string) {
    setMediaModalSelection({ url: media.url, thumbUrl: media.thumbUrl, type: media.type, caption })
    setMediaModalParent({ kind: parentKind, id: parentId })
    setMediaModalOpen(true)
    setActive(parentKind === 'post' ? 'feed' : 'sidenotes')
  }

  function submitCommentFromModal(text: string) {
    if (!text.trim() || !mediaModalParent) return
    if (mediaModalParent.kind === 'post') {
      addCommentToPost(mediaModalParent.id, text)
    } else {
      addCommentToSideNoteHandler(mediaModalParent.id, text)
    }
  }

  const currentModalPost = mediaModalParent?.kind === 'post' ? groupPosts.find(p => p.id === mediaModalParent.id) : undefined
  const currentModalSideNote = mediaModalParent?.kind === 'sidenote' ? groupSideNotes.find(n => n.id === mediaModalParent.id) : undefined

  const getInviteLink = async (groupId: string) => {
    const targetGroup = groups.find(group => group.id === groupId)
    if (targetGroup?.inviteCode) {
      return `${window.location.origin}/join/${targetGroup.inviteCode}`
    }
    return generateInviteLink(groupId)
  }

  const inviteFriendToGroup = async (groupId: string, invitedUserId: string) => {
    if (!isFriend(String(invitedUserId))) return false
    return inviteMemberToGroup(groupId, invitedUserId)
  }

  const navigationItems: Array<{ key: typeof active; label: string }> = [
    { key: 'groups', label: 'Groups' },
    { key: 'friends', label: 'Friends' },
    { key: 'settings', label: 'Settings' }
  ]

  const groupActivityById = useMemo(() => {
    const map: Record<string, { unreadChatCount: number; latestChatPreview?: string; latestChatSenderName?: string; latestChatAt?: unknown }> = {}
    Object.entries(byGroupId).forEach(([groupId, state]) => {
      const unread = unreadByGroup[groupId]
      map[groupId] = {
        unreadChatCount: Number(unread?.chat || 0),
        latestChatPreview: unread?.latestChatPreview || state.latestChatPreview,
        latestChatSenderName: unread?.latestChatSenderName || state.latestChatSenderName,
        latestChatAt: unread?.latestChatAt || state.latestChatAt
      }
    })
    Object.entries(unreadByGroup).forEach(([groupId, unread]) => {
      if (map[groupId]) return
      map[groupId] = {
        unreadChatCount: Number(unread.chat || 0),
        latestChatPreview: unread.latestChatPreview,
        latestChatSenderName: unread.latestChatSenderName,
        latestChatAt: unread.latestChatAt
      }
    })
    return map
  }, [byGroupId, unreadByGroup])

  const requestBrowserNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setUiError('Browser notifications are not supported on this device.')
      return
    }

    const permission = await Notification.requestPermission()
    if (permission === 'granted') {
      await updateNotificationPreferences({ browserNotifications: true })
      setUiError(null)
      return
    }

    setUiError('Notification permission was denied. You can enable it later in browser settings.')
  }

  const openNotificationTarget = (notification: AppNotification) => {
    if (notification.groupId) switchGroup(notification.groupId)

    if (notification.category === 'chat' || notification.messageId) {
      setActive('chat')
      if (notification.messageId) setHighlightedMessageId(notification.messageId)
    } else if (notification.category === 'sidefeed') {
      setActive('feed')
    } else if (notification.category === 'sidenote') {
      setActive('sidenotes')
      if (notification.sidenoteId) setActiveSideNoteId(notification.sidenoteId)
    }

    markOneAsRead(notification.id).catch(() => undefined)
  }

  if (groups.length === 0 || !currentGroup) {
    return (
      <div className="min-h-screen bg-[#07080b] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full card text-center">
          <h2 className="text-3xl font-bold">No groups yet</h2>
          <p className="text-slate-400 mt-2">Create your first group to begin collaborating.</p>
          <button
            onClick={async () => {
              try {
                await ensureDefaultGroupForUser()
              } catch (error) {
                setUiError(error instanceof Error ? error.message : 'Failed to create your first group.')
              }
            }}
            className="mt-4 bg-indigo-600 hover:bg-indigo-500 px-4 py-2 rounded"
          >
            Create Group
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-[#07080b] text-white">
      <Sidebar
        groups={groups}
        currentGroup={currentGroup}
        recentActivityCount={groupMessages.length + groupPosts.length + groupSideNotes.length}
        active={active}
        setActive={setActive}
        onCreateSideNote={() => createSideNoteHandler(null)}
        onCreateGroup={createGroup}
        onSwitchGroup={switchGroup}
        onJoinGroup={joinGroup}
        onLeaveCurrentGroup={() => currentGroup && leaveGroup(currentGroup.id)}
        groupActivityById={groupActivityById}
      />
      <main className="flex-1 container mx-auto p-6">
        <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <img src="/sidefeed-logo.png" alt="SideFeed logo" className="h-16 w-auto" />
            <div>
              <h1 className="text-2xl font-semibold">SideFeed</h1>
              <p className="text-sm text-slate-400">{currentGroup.name} · {currentGroup.memberIds.length} members</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {[
              { key: 'chat' as const, label: 'Chat' },
              { key: 'feed' as const, label: 'SideFeed' },
              { key: 'sidenotes' as const, label: 'SideNotes' }
            ].map(item => (
              <button
                key={item.key}
                onClick={() => setActive(item.key)}
                className={`rounded-xl px-4 py-2 text-sm font-medium transition inline-flex items-center gap-2 ${active === item.key ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-900/30' : 'bg-[#0d1724] text-slate-300 hover:bg-[#132031] hover:text-white'}`}
              >
                <span>{item.label}</span>
                <UnreadBadge count={item.key === 'chat' ? totals.chat : item.key === 'feed' ? totals.sidefeed : totals.sidenote} />
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            {!notificationPrefs.browserNotifications && (
              <button
                onClick={requestBrowserNotificationPermission}
                className="rounded-xl border border-slate-700 bg-[#0d1724] px-3 py-2 text-xs text-slate-200 hover:border-indigo-500 hover:bg-[#132031]"
              >
                Enable browser alerts
              </button>
            )}
            <NotificationBell
              unreadCount={unreadCount}
              notifications={notifications}
              loading={notificationsLoading}
              loadingMore={notificationsLoadingMore}
              hasMore={notificationsHasMore}
              error={notificationsError}
              onLoadMore={loadMoreNotifications}
              onMarkAllRead={markEverythingAsRead}
              onOpenNotification={openNotificationTarget}
            />
            <div ref={menuRef} className="relative">
            <button
              onClick={() => setShowMenu(prev => !prev)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#0d1724] px-4 py-2 text-sm font-medium text-white transition hover:border-indigo-500 hover:bg-[#132031]"
            >
              <Menu size={16} />
              Menu
            </button>
            {showMenu && (
              <div className="absolute right-0 top-full z-40 mt-2 w-56 overflow-hidden rounded-2xl border border-slate-700 bg-[#0b111b] shadow-2xl shadow-black/40">
                <div className="border-b border-slate-800 px-4 py-3 text-xs uppercase tracking-[0.2em] text-slate-500">Navigate</div>
                <div className="p-2">
                  {navigationItems.map(item => (
                    <button
                      key={item.key}
                      onClick={() => {
                        setActive(item.key)
                        setShowMenu(false)
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition ${active === item.key ? 'bg-indigo-500/20 text-indigo-200' : 'text-slate-200 hover:bg-slate-800'}`}
                    >
                      <span>{item.label}</span>
                      {active === item.key && <span className="text-xs text-indigo-300">Current</span>}
                    </button>
                  ))}
                  <button
                    onClick={() => { logout(); setShowMenu(false) }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-red-200 hover:bg-red-900/20 mt-2 border-t border-slate-700 pt-2"
                  >
                    <LogOut size={16} />
                    Sign Out
                  </button>
                </div>
              </div>
            )}
            </div>
          </div>
        </header>

        {uiError && <div className="mb-4 rounded-lg border border-red-700/40 bg-red-900/20 px-3 py-2 text-sm text-red-200">{uiError}</div>}

        {active === 'chat' && <ChatView messages={groupMessages} sideNotes={groupSideNotes} members={currentMembers} friendIds={friendIds} onSend={sendMessageHandler} onReplyToMessage={createSideNoteHandler} onOpenSideNote={openSideNote} onResolveSideNote={toggleResolve} onOpenMedia={(m, kind, id, caption) => openMediaViewer(m, kind, id, caption)} onUndoPublish={undoPublish} onUnsendMessage={unsendMessage} onAddPerson={() => setActive('members')} onRemoveMember={async memberId => {
          if (!currentGroup) return
          try {
            await removeMember(currentGroup.id, memberId)
          } catch (error) {
            throw new Error(toFriendlyGroupError(error))
          }
        }} currentUser={asUser} highlightedMessageId={highlightedMessageId} onClearHighlightedMessage={() => setHighlightedMessageId(null)} />}
        {active === 'friends' && <FriendsView />}
        {active === 'groups' && <GroupsView groups={groups} currentGroup={currentGroup} allUsers={allUsers} onSwitchGroup={(groupId) => { switchGroup(groupId); setActive('chat') }} onLeaveGroup={leaveGroup} onCreateGroup={createGroup} onCopyInviteLink={getInviteLink} onInviteFriend={inviteFriendToGroup} onUpdateGroup={updateGroup} currentUserId={String(asUser.id)} />}
        {active === 'feed' && <FeedView posts={groupPosts} onAddPost={addPostHandler} onLike={likePostHandler} onOpenMedia={(m, id, caption) => openMediaViewer(m, 'post', id, caption)} onCreateSideNote={(from) => createSideNoteHandler(from)} onTogglePin={(id) => togglePinPost(id)} onDelete={(id) => deletePostHandler(id)} />}
        {active === 'sidenotes' && <SideNotesView notes={groupSideNotes} activeNoteId={activeSideNoteId} onAdd={createSideNoteHandler} onComment={addCommentToSideNoteHandler} onToggleResolve={toggleResolve} onTogglePin={togglePin} onDelete={deleteSideNoteHandler} onOpenMedia={(m, id, caption) => openMediaViewer(m, 'sidenote', id, caption)} onOpenSourceMessage={openSourceChatMessage} />}
        {active === 'members' && currentGroup && (
          <MembersView
            group={currentGroup}
            members={currentMembers}
            searchableUsers={allUsers}
            currentUserId={String(asUser.id)}
            onAddPeople={async userIds => {
              try {
                return await addPeopleToGroup(currentGroup.id, userIds)
              } catch (error) {
                throw new Error(toFriendlyGroupError(error))
              }
            }}
            onRemoveMember={async userId => {
              try {
                await removeMember(currentGroup.id, userId)
              } catch (error) {
                throw new Error(toFriendlyGroupError(error))
              }
            }}
            onLeaveGroup={async () => {
              try {
                await leaveGroup(currentGroup.id)
              } catch (error) {
                throw new Error(toFriendlyGroupError(error))
              }
            }}
            onTransferAdmin={async userId => {
              try {
                await transferAdmin(currentGroup.id, userId)
              } catch (error) {
                throw new Error(toFriendlyGroupError(error))
              }
            }}
            privacy="Invite-only private group"
          />
        )}
        {active === 'settings' && (
          <SettingsPage
            notificationPrefs={notificationPrefs}
            onUpdateNotificationPrefs={updateNotificationPreferences}
            onRequestBrowserPermission={requestBrowserNotificationPermission}
          />
        )}
      </main>

      {mediaModalSelection && (
        <PhotoModal
          open={mediaModalOpen}
          media={mediaModalSelection}
          title={currentModalPost?.title || currentModalSideNote?.title || mediaModalSelection.caption}
          body={currentModalPost?.body || currentModalSideNote?.body || currentModalSideNote?.sourceMessageText}
          likes={currentModalPost?.likes}
          comments={mediaModalParent && mediaModalParent.kind === 'post' ? (currentModalPost?.comments || []) : (currentModalSideNote?.comments || [])}
          onLike={currentModalPost ? () => currentModalPost && likePostHandler(currentModalPost.id) : undefined}
          onClose={() => setMediaModalOpen(false)}
          onSubmitComment={(text: string) => { submitCommentFromModal(text) }}
        />
      )}
    </div>
  )
}

export default function App() {
  const { user, loading } = useAuth()
  const [authPage, setAuthPage] = useState<AuthPage>('login')

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#07080b] to-[#0f1720] flex items-center justify-center">
        <div className="text-white text-center">
          <div className="mb-4">
            <img src="/sidefeed-logo.png" alt="SideFeed" className="h-16 w-16 mx-auto" />
          </div>
          <p className="text-slate-400">Loading...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return authPage === 'login' ? (
      <LoginPage onSignupClick={() => setAuthPage('signup')} />
    ) : (
      <SignupPage onLoginClick={() => setAuthPage('login')} />
    )
  }

  return <AppContent />
}
