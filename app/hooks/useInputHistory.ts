/**
 * useInputHistory
 *
 * Persists the last N user-sent messages (SecureStore) so users can
 * quickly recall and reuse previous prompts.  Slash-command messages
 * (starting with "/") are excluded — they're already in the picker.
 *
 * Storage key: `mia_input_history`
 * Max items:   30 (FIFO eviction)
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import * as SecureStore from 'expo-secure-store'

const STORAGE_KEY = 'mia_input_history'
const MAX_HISTORY = 30

export interface HistoryItem {
  /** The message text the user sent. */
  text: string
  /** Unix epoch millis when the message was sent. */
  timestamp: number
}

export function useInputHistory() {
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [loaded, setLoaded] = useState(false)
  // Keep a ref so addToHistory always sees the latest list without needing
  // `history` in its dependency array (avoids stale closure on fast sends).
  const historyRef = useRef<HistoryItem[]>([])

  // ── Load on mount ────────────────────────────────────────────────────
  useEffect(() => {
    SecureStore.getItemAsync(STORAGE_KEY)
      .then((raw) => {
        if (raw) {
          try {
            const parsed: HistoryItem[] = JSON.parse(raw)
            setHistory(parsed)
            historyRef.current = parsed
          } catch (e) {
            console.warn('[useInputHistory] Failed to parse stored history:', e)
          }
        }
        setLoaded(true)
      })
      .catch((e) => {
        console.warn('[useInputHistory] SecureStore read failed:', e)
        setLoaded(true)
      })
  }, [])

  // ── Persist helper ───────────────────────────────────────────────────
  const persist = useCallback((items: HistoryItem[]) => {
    setHistory(items)
    historyRef.current = items
    SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(items)).catch((e) =>
      console.warn('[useInputHistory] SecureStore write failed:', e)
    )
  }, [])

  // ── Add a message to history ─────────────────────────────────────────
  const addToHistory = useCallback(
    (text: string): void => {
      const trimmed = text.trim()
      // Skip empty, slash commands, and very short messages (≤2 chars)
      if (!trimmed || trimmed.startsWith('/') || trimmed.length <= 2) return

      const prev = historyRef.current
      // Deduplicate: remove identical previous entry (case-sensitive)
      const deduped = prev.filter((h) => h.text !== trimmed)
      const next: HistoryItem[] = [
        { text: trimmed, timestamp: Date.now() },
        ...deduped
      ].slice(0, MAX_HISTORY)

      persist(next)
    },
    [persist]
  )

  // ── Remove a single entry ────────────────────────────────────────────
  const removeFromHistory = useCallback(
    (timestamp: number): void => {
      const next = historyRef.current.filter((h) => h.timestamp !== timestamp)
      persist(next)
    },
    [persist]
  )

  // ── Clear all ────────────────────────────────────────────────────────
  const clearHistory = useCallback((): void => {
    persist([])
  }, [persist])

  return {
    history,
    loaded,
    addToHistory,
    removeFromHistory,
    clearHistory
  } as const
}
