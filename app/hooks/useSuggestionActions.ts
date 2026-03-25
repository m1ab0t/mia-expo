/**
 * Suggestion action handlers hook
 *
 * Owns suggestion-related state (full store, timeout guard) and all
 * suggestion CRUD callbacks: start, dismiss, restore, delete, refresh,
 * request-full-store, and clear-history.
 *
 * Extracted from app/index.tsx to keep the root component focused on
 * orchestration rather than feature-specific business logic.
 */

import { useState, useRef, useEffect, useCallback } from 'react'
import { RPC_MESSAGE } from '../../rpc-commands.mjs'
import { hapticWarning } from '../components'
import type { Suggestion, ToastRef } from '../components'
import type { SuggestionsFullStore } from '../components/SuggestionsSheet'
import type { UIState } from './useUIState'
import type { UseTimelineReturn } from './useTimeline'

// ── Timeout for daemon suggestions_refresh responses ──────────────
const SUGGESTIONS_TIMEOUT_MS = 12_000

export interface UseSuggestionActionsParams {
  ui: UIState
  tl: UseTimelineReturn
  newConversation: () => void
  closeSuggestionsSheet: () => void
  toastRef: React.RefObject<ToastRef | null>
}

export interface UseSuggestionActionsReturn {
  suggestionsFullStore: SuggestionsFullStore | null
  setSuggestionsFullStore: React.Dispatch<
    React.SetStateAction<SuggestionsFullStore | null>
  >
  handleSuggestionStartTask: (suggestion: Suggestion) => void
  handleSuggestionDismiss: (suggestion: Suggestion) => void
  handleSuggestionRestore: (suggestion: Suggestion) => void
  handleSuggestionDelete: (suggestion: Suggestion) => void
  handleRefreshSuggestions: () => void
  handleRequestFullStore: () => void
  handleClearHistory: () => void
}

export function useSuggestionActions({
  ui,
  tl,
  newConversation,
  closeSuggestionsSheet,
  toastRef
}: UseSuggestionActionsParams): UseSuggestionActionsReturn {
  // ── Full-store state (active / dismissed / completed tabs) ──────
  const [suggestionsFullStore, setSuggestionsFullStore] =
    useState<SuggestionsFullStore | null>(null)

  // ── Timeout guard for suggestions_refresh ──────────────────────
  const suggestionsTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  )

  // Clear suggestions timeout whenever isGeneratingSuggestions flips to false
  // (daemon responded, disconnect, or timeout itself) so we never fire stale.
  useEffect(() => {
    if (!ui.isGeneratingSuggestions && suggestionsTimeoutRef.current) {
      clearTimeout(suggestionsTimeoutRef.current)
      suggestionsTimeoutRef.current = null
    }
  }, [ui.isGeneratingSuggestions])

  // ── Handlers ───────────────────────────────────────────────────

  const handleSuggestionStartTask = useCallback(
    (suggestion: Suggestion): void => {
      ui.setActiveSuggestion(null)
      closeSuggestionsSheet()
      ui.setSidebarOpen(false)
      // Optimistic removal — don't wait for daemon round-trip
      ui.setSuggestions(ui.suggestions.filter((s) => s.id !== suggestion.id))
      if (!ui.workletRPC) return

      // Mark as complete on daemon (triggers background refill)
      const completeReq = ui.workletRPC.request(RPC_MESSAGE)
      completeReq.send(
        JSON.stringify({ type: 'suggestion_complete', id: suggestion.id })
      )

      // Start a new conversation so the task isn't appended to the current one
      newConversation()

      // Send as a user chat message — directly submit like sendMessage does
      const text = suggestion.name + ': ' + suggestion.description
      tl.streamingEntryIdRef.current = null
      ui.setRouteInfo(null)
      tl.appendEntry({
        conversationId: tl.currentConversationId || '',
        type: 'user_message',
        content: text,
        timestamp: Date.now()
      })
      ui.setIsTyping(true)
      const msgReq = ui.workletRPC.request(RPC_MESSAGE)
      msgReq.send(text)
    },
    [ui, tl, newConversation, closeSuggestionsSheet]
  )

  const handleSuggestionDismiss = useCallback(
    (suggestion: Suggestion): void => {
      ui.setActiveSuggestion(null)
      // Optimistic removal from active list
      ui.setSuggestions(ui.suggestions.filter((s) => s.id !== suggestion.id))
      // Optimistic move into dismissed list so the Dismissed tab updates immediately
      setSuggestionsFullStore((prev) => {
        const base = prev ?? { active: [], dismissed: [], completed: [] }
        return {
          ...base,
          active: base.active.filter((s) => s.id !== suggestion.id),
          dismissed: [suggestion, ...base.dismissed]
        }
      })
      if (!ui.workletRPC) return
      const req = ui.workletRPC.request(RPC_MESSAGE)
      req.send(
        JSON.stringify({ type: 'suggestion_dismiss', id: suggestion.id })
      )
    },
    [ui, setSuggestionsFullStore]
  )

  const handleSuggestionRestore = useCallback(
    (suggestion: Suggestion): void => {
      // Optimistic: add back to active list and remove from dismissed
      ui.setSuggestions([...ui.suggestions, suggestion])
      setSuggestionsFullStore((prev) => {
        const base = prev ?? { active: [], dismissed: [], completed: [] }
        return {
          ...base,
          active: [...base.active, suggestion],
          dismissed: base.dismissed.filter((s) => s.id !== suggestion.id)
        }
      })
      if (!ui.workletRPC) return
      const req = ui.workletRPC.request(RPC_MESSAGE)
      req.send(
        JSON.stringify({ type: 'suggestion_restore', id: suggestion.id })
      )
    },
    [ui, setSuggestionsFullStore]
  )

  const handleRefreshSuggestions = useCallback((): void => {
    if (!ui.workletRPC || ui.isGeneratingSuggestions) return
    ui.setIsGeneratingSuggestions(true)
    const req = ui.workletRPC.request(RPC_MESSAGE)
    req.send(JSON.stringify({ type: 'suggestions_refresh' }))

    // Guard against the daemon never responding — reset loading state and
    // surface the failure so the user can retry.
    if (suggestionsTimeoutRef.current) {
      clearTimeout(suggestionsTimeoutRef.current)
    }
    suggestionsTimeoutRef.current = setTimeout(() => {
      suggestionsTimeoutRef.current = null
      ui.setIsGeneratingSuggestions(false)
      hapticWarning()
      toastRef.current?.show(
        'Suggestions timed out — tap to try again',
        'error'
      )
    }, SUGGESTIONS_TIMEOUT_MS)
  }, [ui, toastRef])

  const handleRequestFullStore = useCallback((): void => {
    if (!ui.workletRPC) return
    const req = ui.workletRPC.request(RPC_MESSAGE)
    req.send(JSON.stringify({ type: 'suggestions_full_request' }))
  }, [ui])

  const handleClearHistory = useCallback((): void => {
    if (!ui.workletRPC) return
    const req = ui.workletRPC.request(RPC_MESSAGE)
    req.send(JSON.stringify({ type: 'suggestions_clear_history' }))
    // Optimistic clear
    setSuggestionsFullStore((prev) =>
      prev ? { ...prev, dismissed: [], completed: [] } : null
    )
  }, [ui])

  const handleSuggestionDelete = useCallback(
    (suggestion: Suggestion): void => {
      // Optimistic removal from all lists
      ui.setSuggestions(ui.suggestions.filter((s) => s.id !== suggestion.id))
      setSuggestionsFullStore((prev) => {
        if (!prev) return null
        return {
          active: prev.active.filter((s) => s.id !== suggestion.id),
          dismissed: prev.dismissed.filter((s) => s.id !== suggestion.id),
          completed: prev.completed.filter((s) => s.id !== suggestion.id)
        }
      })
      if (!ui.workletRPC) return
      const req = ui.workletRPC.request(RPC_MESSAGE)
      req.send(JSON.stringify({ type: 'suggestion_delete', id: suggestion.id }))
    },
    [ui]
  )

  return {
    suggestionsFullStore,
    setSuggestionsFullStore,
    handleSuggestionStartTask,
    handleSuggestionDismiss,
    handleSuggestionRestore,
    handleSuggestionDelete,
    handleRefreshSuggestions,
    handleRequestFullStore,
    handleClearHistory
  }
}
