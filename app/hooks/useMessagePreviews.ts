/**
 * useMessagePreviews
 *
 * Persists the last message preview text per conversation to the filesystem.
 * Loads on mount and exposes a read-only map of { conversationId → preview }.
 *
 * Previews are captured from timeline entries (user_message / assistant_text)
 * as messages arrive or when conversation history is loaded.  The hook stores
 * a role prefix ("You: …" / "Mia: …") so the sidebar can show context at a
 * glance — exactly like iMessage or WhatsApp.
 */

import { useState, useRef, useCallback, useEffect } from 'react'
import * as FileSystem from 'expo-file-system/legacy'
import { DOCUMENT_DIR } from '../components/Utils'

const PREVIEWS_PATH =
  (FileSystem.documentDirectory ?? DOCUMENT_DIR) + 'message-previews.json'

/** Max characters stored per preview (truncated on write). */
const MAX_PREVIEW_LENGTH = 120

/** Debounce interval for flushing to disk (ms). */
const FLUSH_DEBOUNCE = 1_000

export interface MessagePreview {
  /** Display text, e.g. "You: fix the auth bug" or "Mia: Done — pushed to main". */
  text: string
  /** Epoch ms of the previewed message. */
  timestamp: number
}

type PreviewMap = Record<string, MessagePreview>

export interface UseMessagePreviewsReturn {
  /** Read-only map of conversationId → preview. */
  previews: Readonly<PreviewMap>
  /** Call when a new user or assistant message lands for a conversation. */
  updatePreview: (
    conversationId: string,
    role: 'user' | 'assistant',
    content: string,
    timestamp: number
  ) => void
  /** Remove preview for a deleted conversation. */
  removePreview: (conversationId: string) => void
  /** Remove previews for multiple deleted conversations. */
  removePreviews: (conversationIds: string[]) => void
}

function truncate(text: string, max: number): string {
  const oneLine = text.replace(/\n/g, ' ').trim()
  if (oneLine.length <= max) return oneLine
  return oneLine.slice(0, max - 1) + '…'
}

export function useMessagePreviews(): UseMessagePreviewsReturn {
  const mapRef = useRef<PreviewMap>({})
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [previews, setPreviews] = useState<PreviewMap>({})

  // ── Load from disk on mount ──────────────────────────────────────
  useEffect(() => {
    FileSystem.readAsStringAsync(PREVIEWS_PATH)
      .then((data) => {
        try {
          const parsed = JSON.parse(data) as PreviewMap
          mapRef.current = parsed
          setPreviews({ ...parsed })
        } catch (e) {
          console.warn('[useMessagePreviews] Failed to parse previews file:', e)
        }
      })
      .catch((e) => {
        console.warn('[useMessagePreviews] Failed to read previews file:', e)
      })
  }, [])

  // ── Flush helper (debounced) ─────────────────────────────────────
  const scheduleFlush = useCallback(() => {
    if (flushTimerRef.current) clearTimeout(flushTimerRef.current)
    flushTimerRef.current = setTimeout(() => {
      FileSystem.writeAsStringAsync(
        PREVIEWS_PATH,
        JSON.stringify(mapRef.current)
      ).catch((e) =>
        console.warn('[useMessagePreviews] Failed to write previews file:', e)
      )
    }, FLUSH_DEBOUNCE)
  }, [])

  // ── Public API ───────────────────────────────────────────────────

  const updatePreview = useCallback(
    (
      conversationId: string,
      role: 'user' | 'assistant',
      content: string,
      timestamp: number
    ) => {
      if (!conversationId || !content.trim()) return

      const prefix = role === 'user' ? 'You: ' : 'Mia: '
      const preview: MessagePreview = {
        text: prefix + truncate(content, MAX_PREVIEW_LENGTH - prefix.length),
        timestamp
      }

      mapRef.current[conversationId] = preview
      setPreviews({ ...mapRef.current })
      scheduleFlush()
    },
    [scheduleFlush]
  )

  const removePreview = useCallback(
    (conversationId: string) => {
      delete mapRef.current[conversationId]
      setPreviews({ ...mapRef.current })
      scheduleFlush()
    },
    [scheduleFlush]
  )

  const removePreviews = useCallback(
    (conversationIds: string[]) => {
      for (const id of conversationIds) {
        delete mapRef.current[id]
      }
      setPreviews({ ...mapRef.current })
      scheduleFlush()
    },
    [scheduleFlush]
  )

  return { previews, updatePreview, removePreview, removePreviews }
}
