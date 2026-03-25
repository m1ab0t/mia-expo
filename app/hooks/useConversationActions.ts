/**
 * useConversationActions
 *
 * All conversation-level CRUD and navigation callbacks that were previously
 * inlined in AppContent. Extracted to keep app/index.tsx focused on wiring
 * and rendering rather than business logic.
 *
 * Covers: clearConversationUI, newConversation, selectConversation,
 * retryLoadConversation, deleteConversation, handleRenameConversation,
 * deleteAllConversations, deleteMultipleConversations.
 */

import { useCallback } from 'react'
import type React from 'react'
import { RPC_MESSAGE } from '../../rpc-commands.mjs'
import { hapticLight, hapticSuccess } from '../components'
import type { ToastRef } from '../components'
import type { UIState } from './useUIState'
import type { UseTimelineReturn } from './useTimeline'

export interface UseConversationActionsParams {
  tl: UseTimelineReturn
  ui: UIState
  toastRef: React.RefObject<ToastRef | null>
  currentConversationIdRef: React.MutableRefObject<string | null>
  pendingNewConversationRef: React.MutableRefObject<boolean>
  restoringPreviousConversationRef: React.MutableRefObject<boolean>
  resetStreamingStateRef: React.MutableRefObject<() => void>
  cancelHistoryTimeout: () => void
  startHistoryTimeout: (onTimeout: () => void) => void
  setIsLoadingConversation: (v: boolean) => void
  setHistoryLoadError: (v: boolean) => void
  markAsRead: (convId: string) => void
  removePreview: (convId: string) => void
  removePreviews: (convIds: string[]) => void
  renameConversation: (convId: string, title: string) => void
}

export interface UseConversationActionsReturn {
  clearConversationUI: () => void
  newConversation: () => void
  selectConversation: (convId: string) => void
  retryLoadConversation: () => void
  deleteConversation: (convId: string) => void
  handleRenameConversation: (convId: string, title: string) => void
  deleteAllConversations: () => void
  deleteMultipleConversations: (conversationIds: string[]) => void
}

export function useConversationActions({
  tl,
  ui,
  toastRef,
  currentConversationIdRef,
  pendingNewConversationRef,
  restoringPreviousConversationRef,
  resetStreamingStateRef,
  cancelHistoryTimeout,
  startHistoryTimeout,
  setIsLoadingConversation,
  setHistoryLoadError,
  markAsRead,
  removePreview,
  removePreviews,
  renameConversation
}: UseConversationActionsParams): UseConversationActionsReturn {
  const clearConversationUI = useCallback((): void => {
    tl.clearTimeline()
    ui.setIsTyping(false)
    ui.setIsGenerating(false)
    ui.setNewMessageCount(0)
    // Reset context window indicator and session cost so stale data from the
    // previous conversation doesn't bleed into the newly selected one.
    ui.setTokenUsage(null)
    ui.setSessionCost({
      totalInputTokens: 0,
      totalOutputTokens: 0,
      totalCachedTokens: 0,
      totalEstimatedCostUsd: 0,
      dispatchCount: 0
    })
    // Reset streaming accumulation state so stale raw-output from the previous
    // conversation's task cannot bleed into whatever conversation is loaded next.
    resetStreamingStateRef.current()

    // Reset scroll position so the next conversation starts at the bottom.
    // Without this, isNearBottomRef stays false if the user was scrolled up in
    // the previous conversation, preventing auto-scroll from kicking in when
    // the new timeline loads (the auto-scroll effect gates on this ref).
    ui.isNearBottomRef.current = true
    ui.scrollViewRef.current?.scrollTo({ y: 0, animated: false })
  }, [])

  const newConversation = useCallback((): void => {
    hapticLight()
    clearConversationUI()
    ui.setViewMode('chat')
    // Cancel any in-flight history load so stale data from the previous
    // conversation never renders after the user taps the new-conversation
    // button (including on close/reopen where the daemon replays history).
    cancelHistoryTimeout()
    tl.setLoadingHistory(false)
    setHistoryLoadError(false)
    // Signal to the RPC message handler that any non-null history arriving
    // from this point forward is stale and should be discarded.
    pendingNewConversationRef.current = true
    // Don't restore the previous conversation on the next conversations update —
    // we're intentionally starting fresh, so the skeleton should not appear.
    restoringPreviousConversationRef.current = false
    // Sync the ref immediately so the event filter sees null before the next
    // render cycle runs the useEffect that normally keeps the ref in sync.
    // Without this there is a one-render window where streaming events from
    // the previous conversation can slip past the filter.
    currentConversationIdRef.current = null
    tl.setCurrentConversationId(null)
    if (ui.workletRPC) {
      const req = ui.workletRPC.request(RPC_MESSAGE)
      req.send(JSON.stringify({ type: 'new_conversation' }))
    }
    setTimeout(() => ui.inputRef.current?.focus(), 300)
  }, [
    ui.workletRPC,
    clearConversationUI,
    tl,
    currentConversationIdRef,
    cancelHistoryTimeout,
    pendingNewConversationRef,
    restoringPreviousConversationRef
  ])

  const selectConversation = useCallback(
    (convId: string): void => {
      if (!ui.workletRPC) return
      clearConversationUI()
      setIsLoadingConversation(true)
      setHistoryLoadError(false)
      // Arm a safety timeout so the skeleton can't spin forever if the server
      // never responds with the conversation history.
      startHistoryTimeout(() => {
        setIsLoadingConversation(false)
        setHistoryLoadError(true)
      })
      // Sync the ref immediately — same reasoning as newConversation above.
      // Switching conversations while a task is streaming would otherwise leak
      // events from the old conversation into the newly selected one.
      currentConversationIdRef.current = convId
      tl.setCurrentConversationId(convId)
      markAsRead(convId)
      ui.setViewMode('chat')
      const req = ui.workletRPC.request(RPC_MESSAGE)
      req.send(
        JSON.stringify({ type: 'load_conversation', conversationId: convId })
      )
    },
    [
      ui.workletRPC,
      clearConversationUI,
      tl,
      currentConversationIdRef,
      markAsRead,
      startHistoryTimeout
    ]
  )

  const retryLoadConversation = useCallback((): void => {
    const convId = tl.currentConversationId
    if (convId) selectConversation(convId)
  }, [tl.currentConversationId, selectConversation])

  const deleteConversation = useCallback(
    (convId: string): void => {
      if (!ui.workletRPC) return
      if (convId === tl.currentConversationId) {
        clearConversationUI()
      }
      removePreview(convId)
      const req = ui.workletRPC.request(RPC_MESSAGE)
      req.send(
        JSON.stringify({ type: 'delete_conversation', conversationId: convId })
      )
      toastRef.current?.show('Conversation deleted', 'success')
    },
    [
      ui.workletRPC,
      tl.currentConversationId,
      clearConversationUI,
      removePreview
    ]
  )

  const handleRenameConversation = useCallback(
    (convId: string, title: string): void => {
      if (!ui.workletRPC) return
      renameConversation(convId, title)
      hapticSuccess()
      toastRef.current?.show('Conversation renamed', 'success')
    },
    [ui.workletRPC, renameConversation]
  )

  const deleteAllConversations = useCallback((): void => {
    if (!ui.workletRPC) return
    clearConversationUI()
    const req = ui.workletRPC.request(RPC_MESSAGE)
    req.send(JSON.stringify({ type: 'delete_all_conversations' }))
    hapticSuccess()
    toastRef.current?.show('All conversations cleared', 'success')
  }, [ui.workletRPC, clearConversationUI])

  const deleteMultipleConversations = useCallback(
    (conversationIds: string[]): void => {
      if (!ui.workletRPC) return
      if (
        tl.currentConversationId &&
        conversationIds.includes(tl.currentConversationId)
      ) {
        clearConversationUI()
      }
      removePreviews(conversationIds)
      const req = ui.workletRPC.request(RPC_MESSAGE)
      req.send(
        JSON.stringify({
          type: 'delete_multiple_conversations',
          conversationIds
        })
      )
      hapticSuccess()
      const n = conversationIds.length
      toastRef.current?.show(
        `${n} conversation${n === 1 ? '' : 's'} deleted`,
        'success'
      )
    },
    [
      ui.workletRPC,
      tl.currentConversationId,
      clearConversationUI,
      removePreviews
    ]
  )

  return {
    clearConversationUI,
    newConversation,
    selectConversation,
    retryLoadConversation,
    deleteConversation,
    handleRenameConversation,
    deleteAllConversations,
    deleteMultipleConversations
  }
}
