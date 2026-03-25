import { useState, useCallback } from 'react'
import RPC from 'bare-rpc'
import { RPC_MESSAGE } from '../../rpc-commands.mjs'
import type { Conversation } from '../components/Types'

export interface ConversationManager {
  // State
  conversations: Conversation[]

  /**
   * True from when the worklet RPC is established until the first
   * `conversations` response arrives from the daemon.  Use this to show a
   * loading skeleton in the Sidebar instead of the "No conversations yet"
   * empty state while waiting for the initial list.
   */
  isLoadingConversations: boolean

  // Setters (for external updates from RPC)
  /** Record the incoming conversation list and clear the loading flag. */
  setConversations: (conversations: Conversation[]) => void

  /**
   * Reset the conversation list and the loading flag back to their initial
   * values.  Call this on disconnect so the Sidebar shows the correct
   * loading skeleton (not the empty state) the next time we reconnect.
   */
  resetConversations: () => void

  // Operations
  renameConversation: (convId: string, title: string) => void
}

interface UseConversationManagerOptions {
  workletRPC: RPC | null
}

/**
 * Manages conversation list state and CRUD operations.
 * Message/timeline state is now handled by useTimeline.
 */
export function useConversationManager({
  workletRPC
}: UseConversationManagerOptions): ConversationManager {
  const [conversations, setConversationsState] = useState<Conversation[]>([])

  /**
   * Whether the daemon has sent at least one `conversations` message since
   * the last connect.  Starts false; becomes true on first setConversations
   * call; resets to false via resetConversations (called on disconnect).
   */
  const [hasReceivedConversations, setHasReceivedConversations] =
    useState(false)

  /**
   * Show the loading skeleton when we have an active worklet RPC but haven't
   * yet received the conversation list from the daemon.
   */
  const isLoadingConversations =
    workletRPC !== null && !hasReceivedConversations

  /** Called when the daemon sends a `conversations` message. */
  const setConversations = useCallback((convs: Conversation[]) => {
    setConversationsState(convs)
    setHasReceivedConversations(true)
  }, [])

  /**
   * Called on disconnect: clears the list and resets the received flag so
   * the next reconnect shows the loading skeleton rather than the empty state.
   */
  const resetConversations = useCallback(() => {
    setConversationsState([])
    setHasReceivedConversations(false)
  }, [])

  const renameConversation = useCallback(
    (convId: string, title: string): void => {
      if (!workletRPC) return

      // Optimistic: update local state immediately so the UI reflects the new
      // title without waiting for the daemon round-trip.  The daemon's next
      // `conversations` response will overwrite this with the authoritative
      // value, silently correcting if the rename failed server-side.
      setConversationsState((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, title } : c))
      )

      const req = workletRPC.request(RPC_MESSAGE)
      req.send(
        JSON.stringify({
          type: 'rename_conversation',
          conversationId: convId,
          title
        })
      )
    },
    [workletRPC]
  )

  return {
    conversations,
    isLoadingConversations,
    setConversations,
    resetConversations,
    renameConversation
  }
}
