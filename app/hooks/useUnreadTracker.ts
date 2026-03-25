/**
 * useUnreadTracker
 *
 * Tracks which conversations have new activity since the user last viewed them.
 * State is in-memory — resets on app restart, which is the expected behaviour
 * for a chat app (fresh launch = clean slate).
 *
 * How it works:
 *  1. On first `syncConversations` call (initial connect), all existing
 *     conversations are marked as "read" with their current `updatedAt`.
 *  2. On subsequent syncs, any conversation whose `updatedAt` exceeds the
 *     stored timestamp — AND isn't the one the user is currently viewing —
 *     is flagged as unread.
 *  3. `markAsRead` clears the unread flag when a conversation is selected.
 */

import { useState, useCallback, useRef } from 'react'
import type { Conversation } from '../components/Types'

export interface UseUnreadTrackerReturn {
  /** Set of conversation IDs that have unseen activity. */
  unreadIds: ReadonlySet<string>
  /** Convenience count — `unreadIds.size`. */
  unreadCount: number
  /** Mark a conversation as read (e.g. when the user opens it). */
  markAsRead: (conversationId: string) => void
  /**
   * Call whenever the conversation list changes.  Compares each
   * conversation's `updatedAt` against the last-read timestamp to
   * determine the new unread set.
   */
  syncConversations: (
    conversations: Conversation[],
    currentConversationId: string | null
  ) => void
  /** Reset all tracking state (call on disconnect). */
  reset: () => void
}

export function useUnreadTracker(): UseUnreadTrackerReturn {
  // Map from conversationId → epoch ms when the user last "saw" it
  const lastReadRef = useRef<Map<string, number>>(new Map())
  const [unreadIds, setUnreadIds] = useState<ReadonlySet<string>>(new Set())
  const initializedRef = useRef(false)

  const markAsRead = useCallback((conversationId: string): void => {
    lastReadRef.current.set(conversationId, Date.now())
    setUnreadIds((prev) => {
      if (!prev.has(conversationId)) return prev
      const next = new Set(prev)
      next.delete(conversationId)
      return next
    })
  }, [])

  const syncConversations = useCallback(
    (
      conversations: Conversation[],
      currentConversationId: string | null
    ): void => {
      // Skip empty list (e.g. during disconnect teardown)
      if (conversations.length === 0) return

      if (!initializedRef.current) {
        // First sync after connect — seed everything as "read"
        for (const conv of conversations) {
          lastReadRef.current.set(conv.id, conv.updatedAt)
        }
        initializedRef.current = true
        return
      }

      const next = new Set<string>()

      for (const conv of conversations) {
        // Currently viewing → always read
        if (conv.id === currentConversationId) {
          lastReadRef.current.set(conv.id, conv.updatedAt)
          continue
        }

        const lastRead = lastReadRef.current.get(conv.id)
        if (lastRead === undefined) {
          // Brand-new conversation we haven't seen → unread
          next.add(conv.id)
        } else if (conv.updatedAt > lastRead) {
          // Updated since we last read it → unread
          next.add(conv.id)
        }
      }

      // Prune entries for deleted conversations
      const currentIds = new Set(conversations.map((c) => c.id))
      for (const id of lastReadRef.current.keys()) {
        if (!currentIds.has(id)) lastReadRef.current.delete(id)
      }

      setUnreadIds(next)
    },
    []
  )

  const reset = useCallback((): void => {
    lastReadRef.current.clear()
    initializedRef.current = false
    setUnreadIds(new Set())
  }, [])

  return {
    unreadIds,
    unreadCount: unreadIds.size,
    markAsRead,
    syncConversations,
    reset
  }
}
