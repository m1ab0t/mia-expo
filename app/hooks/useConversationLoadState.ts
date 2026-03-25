import { useState, useRef, useCallback } from 'react'

/**
 * Timeout duration for history loads and pull-to-refresh operations.
 * If the server never responds within this window, the loading state is
 * cleared and an error flag is set so the UI can show a retry prompt.
 */
const HISTORY_TIMEOUT_MS = 10_000

export interface UseConversationLoadStateReturn {
  /** True while a history request is in-flight and the server has not responded. */
  historyLoadError: boolean
  setHistoryLoadError: (v: boolean) => void
  /** True during the gap between requesting a conversation and receiving its history. */
  isLoadingConversation: boolean
  setIsLoadingConversation: (v: boolean) => void
  /** Cancel the in-flight history timeout (no-op if none is armed). */
  cancelHistoryTimeout: () => void
  /** Cancel the in-flight refresh timeout (no-op if none is armed). */
  cancelRefreshTimeout: () => void
  /**
   * Cancel any existing history timeout then arm a new one.
   * `onTimeout` is called if HISTORY_TIMEOUT_MS elapses with no response.
   */
  startHistoryTimeout: (onTimeout: () => void) => void
  /**
   * Cancel any existing refresh timeout then arm a new one.
   * `onTimeout` is called if HISTORY_TIMEOUT_MS elapses with no response.
   */
  startRefreshTimeout: (onTimeout: () => void) => void
}

/**
 * Manages conversation-load state: the loading flag, error flag, and the
 * safety timeouts that prevent the skeleton/spinner from spinning forever
 * when the server never responds to a history or reload request.
 */
export function useConversationLoadState(): UseConversationLoadStateReturn {
  const historyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const refreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [historyLoadError, setHistoryLoadError] = useState(false)
  const [isLoadingConversation, setIsLoadingConversation] = useState(false)

  const cancelHistoryTimeout = useCallback(() => {
    if (historyTimeoutRef.current) {
      clearTimeout(historyTimeoutRef.current)
      historyTimeoutRef.current = null
    }
  }, [])

  const cancelRefreshTimeout = useCallback(() => {
    if (refreshTimeoutRef.current) {
      clearTimeout(refreshTimeoutRef.current)
      refreshTimeoutRef.current = null
    }
  }, [])

  const startHistoryTimeout = useCallback(
    (onTimeout: () => void) => {
      cancelHistoryTimeout()
      historyTimeoutRef.current = setTimeout(() => {
        historyTimeoutRef.current = null
        onTimeout()
      }, HISTORY_TIMEOUT_MS)
    },
    [cancelHistoryTimeout]
  )

  const startRefreshTimeout = useCallback(
    (onTimeout: () => void) => {
      cancelRefreshTimeout()
      refreshTimeoutRef.current = setTimeout(() => {
        refreshTimeoutRef.current = null
        onTimeout()
      }, HISTORY_TIMEOUT_MS)
    },
    [cancelRefreshTimeout]
  )

  return {
    historyLoadError,
    setHistoryLoadError,
    isLoadingConversation,
    setIsLoadingConversation,
    cancelHistoryTimeout,
    cancelRefreshTimeout,
    startHistoryTimeout,
    startRefreshTimeout
  }
}
