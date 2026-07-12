const admin = require('firebase-admin')
const { onDocumentCreated, onDocumentUpdated } = require('firebase-functions/v2/firestore')
const { logger } = require('firebase-functions')

admin.initializeApp()

const db = admin.firestore()

function normalizeString(value) {
  return String(value || '').trim()
}

function buildPreview(prefix, text, max = 140) {
  const compact = normalizeString(text).replace(/\s+/g, ' ')
  const joined = compact ? `${prefix}${compact}` : prefix
  if (joined.length <= max) return joined
  return `${joined.slice(0, max - 1).trimEnd()}...`
}

function parseMentionUsernames(text) {
  const matches = String(text || '').match(/@([a-zA-Z0-9._-]{2,32})/g) || []
  return Array.from(new Set(matches.map(item => item.slice(1).toLowerCase())))
}

async function getGroup(groupId) {
  const snap = await db.doc(`groups/${groupId}`).get()
  if (!snap.exists) return null
  const data = snap.data() || {}
  const memberIds = Array.from(new Set((data.memberIds || []).map(id => String(id)).filter(Boolean)))
  return {
    id: snap.id,
    name: data.name || 'Group',
    memberIds
  }
}

async function getUsernamesByUid(userIds) {
  const map = new Map()
  if (!Array.isArray(userIds) || userIds.length === 0) return map

  const refs = userIds.map(uid => db.doc(`users/${uid}`))
  const snaps = await db.getAll(...refs)
  snaps.forEach(snap => {
    if (!snap.exists) return
    const data = snap.data() || {}
    map.set(snap.id, String(data.username || '').toLowerCase())
  })
  return map
}

async function fanOutNotifications({
  sourceKey,
  baseType,
  groupId,
  actorId,
  actorName,
  actorAvatarUrl,
  preview,
  mentionText,
  references
}) {
  if (!sourceKey || !groupId || !actorId) return

  const group = await getGroup(groupId)
  if (!group) return

  if (!group.memberIds.includes(actorId)) {
    logger.warn('Skipping notification fan-out: actor is not a group member', { sourceKey, groupId, actorId })
    return
  }

  const recipients = group.memberIds.filter(uid => uid !== actorId)
  if (recipients.length === 0) return

  const usernamesByUid = await getUsernamesByUid(group.memberIds)
  const mentionedUsernames = parseMentionUsernames(mentionText || preview)
  const mentionedRecipientIds = new Set(
    recipients.filter(uid => {
      const username = usernamesByUid.get(uid)
      return username && mentionedUsernames.includes(username)
    })
  )

  const batch = db.batch()
  const now = admin.firestore.FieldValue.serverTimestamp()

  recipients.forEach(recipientId => {
    const notificationId = `${sourceKey}_${recipientId}`
    const type = mentionedRecipientIds.has(recipientId) ? 'mention' : baseType
    const ref = db.doc(`users/${recipientId}/notifications/${notificationId}`)
    batch.set(ref, {
      id: notificationId,
      recipientId,
      actorId,
      actorName: actorName || 'A member',
      actorAvatarUrl: actorAvatarUrl || '',
      type,
      category:
        baseType === 'chat_message'
          ? 'chat'
          : (baseType.startsWith('sidefeed') ? 'sidefeed' : 'sidenote'),
      groupId,
      groupName: group.name,
      preview,
      sourceKey,
      isRead: false,
      createdAt: now,
      updatedAt: now,
      messageId: references.messageId || '',
      postId: references.postId || '',
      commentId: references.commentId || '',
      sidenoteId: references.sidenoteId || ''
    }, { merge: true })
  })

  await batch.commit()
}

exports.onMessageCreatedFanOut = onDocumentCreated('messages/{messageId}', async event => {
  const message = event.data?.data()
  if (!message) return

  await fanOutNotifications({
    sourceKey: `chat_message:${event.params.messageId}`,
    baseType: 'chat_message',
    groupId: normalizeString(message.groupId),
    actorId: normalizeString(message.senderId),
    actorName: normalizeString(message.senderName) || 'A member',
    actorAvatarUrl: normalizeString(message.senderPhotoURL),
    preview: buildPreview(`${normalizeString(message.senderName) || 'A member'}: `, message.text || 'Sent a message'),
    mentionText: message.text || '',
    references: {
      messageId: event.params.messageId
    }
  })
})

exports.onPostCreatedFanOut = onDocumentCreated('posts/{postId}', async event => {
  const post = event.data?.data()
  if (!post) return

  const baseText = normalizeString(post.title) || normalizeString(post.body) || 'New sidefeed post'
  await fanOutNotifications({
    sourceKey: `sidefeed_post:${event.params.postId}`,
    baseType: 'sidefeed_post',
    groupId: normalizeString(post.groupId),
    actorId: normalizeString(post.authorId),
    actorName: normalizeString(post.authorName) || 'A member',
    actorAvatarUrl: normalizeString(post.authorPhotoURL),
    preview: buildPreview(`${normalizeString(post.authorName) || 'A member'} posted: `, baseText),
    mentionText: `${normalizeString(post.title)} ${normalizeString(post.body)}`,
    references: {
      postId: event.params.postId
    }
  })
})

exports.onPostCommentCreatedFanOut = onDocumentCreated('postComments/{commentId}', async event => {
  const comment = event.data?.data()
  if (!comment) return

  await fanOutNotifications({
    sourceKey: `sidefeed_comment:${event.params.commentId}`,
    baseType: 'sidefeed_comment',
    groupId: normalizeString(comment.groupId),
    actorId: normalizeString(comment.authorId),
    actorName: normalizeString(comment.authorName) || 'A member',
    actorAvatarUrl: normalizeString(comment.authorPhotoURL),
    preview: buildPreview(`${normalizeString(comment.authorName) || 'A member'} commented: `, comment.text),
    mentionText: comment.text || '',
    references: {
      postId: normalizeString(comment.postId),
      commentId: event.params.commentId
    }
  })
})

exports.onSideNoteCreatedFanOut = onDocumentCreated('sideNotes/{sidenoteId}', async event => {
  const note = event.data?.data()
  if (!note) return

  await fanOutNotifications({
    sourceKey: `sidenote_created:${event.params.sidenoteId}`,
    baseType: 'sidenote_created',
    groupId: normalizeString(note.groupId),
    actorId: normalizeString(note.createdBy),
    actorName: normalizeString(note.createdByName) || 'A member',
    actorAvatarUrl: normalizeString(note.createdByPhotoURL),
    preview: buildPreview(`${normalizeString(note.createdByName) || 'A member'} created SideNote: `, note.title),
    mentionText: `${normalizeString(note.title)} ${normalizeString(note.body)}`,
    references: {
      sidenoteId: event.params.sidenoteId
    }
  })
})

exports.onSideNoteUpdatedFanOut = onDocumentUpdated('sideNotes/{sidenoteId}', async event => {
  const before = event.data?.before?.data()
  const after = event.data?.after?.data()
  if (!before || !after) return

  const groupId = normalizeString(after.groupId)
  const sidenoteId = event.params.sidenoteId

  if (before.status === 'resolved' && after.status === 'unresolved') {
    await fanOutNotifications({
      sourceKey: `sidenote_message:reopen:${sidenoteId}`,
      baseType: 'sidenote_message',
      groupId,
      actorId: normalizeString(after.createdBy),
      actorName: normalizeString(after.createdByName) || 'A member',
      actorAvatarUrl: normalizeString(after.createdByPhotoURL),
      preview: buildPreview(`${normalizeString(after.createdByName) || 'A member'} reopened SideNote: `, after.title),
      mentionText: `${normalizeString(after.title)} ${normalizeString(after.body)}`,
      references: {
        sidenoteId
      }
    })
  }

  const beforeComments = Array.isArray(before.comments) ? before.comments : []
  const afterComments = Array.isArray(after.comments) ? after.comments : []
  if (afterComments.length <= beforeComments.length) return

  const beforeIds = new Set(beforeComments.map(comment => String(comment?.id || '')))
  const newComments = afterComments.filter(comment => !beforeIds.has(String(comment?.id || '')))

  for (const comment of newComments) {
    const actorId = normalizeString(comment?.authorId) || normalizeString(after.createdBy)
    const actorName = normalizeString(comment?.author) || normalizeString(after.createdByName) || 'A member'
    await fanOutNotifications({
      sourceKey: `sidenote_reply:${sidenoteId}:${String(comment?.id || Date.now())}`,
      baseType: 'sidenote_reply',
      groupId,
      actorId,
      actorName,
      actorAvatarUrl: '',
      preview: buildPreview(`${actorName} replied in SideNote: `, after.title),
      mentionText: normalizeString(comment?.text),
      references: {
        sidenoteId
      }
    })
  }
})
