import { markChatAsRead, markSidefeedAsRead, markSidenoteAsRead } from '../services/firebase/notificationService'

export function useChatReadState(groupId: string | null) {
  return {
    markAsRead: async () => {
      if (!groupId) return
      await markChatAsRead(groupId)
    }
  }
}

export function useSidefeedReadState(groupId: string | null) {
  return {
    markAsRead: async () => {
      if (!groupId) return
      await markSidefeedAsRead(groupId)
    }
  }
}

export function useSidenoteReadState(groupId: string | null) {
  return {
    markAsRead: async () => {
      if (!groupId) return
      await markSidenoteAsRead(groupId)
    }
  }
}
