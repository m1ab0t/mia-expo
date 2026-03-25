/**
 * useTimeline
 *
 * Single source of truth for all chronological entries in a conversation.
 * Replaces the old fragmented state: messages[], toolExecutions Map,
 * rawLogEntries[], and the messagesWithTools memo.
 */

import { useState, useRef, useCallback, useMemo } from 'react'
import type { TimelineEntry } from '../components/TimelineTypes'
import {
  generateId,
  createAnimatedMessage,
  animateMessageIn
} from '../components/Utils'

export interface UseTimelineReturn {
  timeline: TimelineEntry[]
  setTimeline: (entries: TimelineEntry[]) => void
  appendEntry: (
    entry: Omit<TimelineEntry, 'id' | 'fadeAnim' | 'slideAnim'>,
    animate?: boolean
  ) => string
  updateEntry: (id: string, updates: Partial<TimelineEntry>) => void
  prependEntries: (entries: TimelineEntry[]) => void
  clearTimeline: () => void

  // Streaming management
  startStreaming: (conversationId: string, reduceMotion: boolean) => string
  updateStreaming: (content: string) => void
  finalizeStreaming: (finalContent?: string) => void
  streamingEntryIdRef: React.MutableRefObject<string | null>

  // Conversation tracking
  currentConversationId: string | null
  setCurrentConversationId: React.Dispatch<React.SetStateAction<string | null>>

  // History pagination
  hasMoreHistory: boolean
  setHasMoreHistory: (v: boolean) => void
  oldestTimestamp: number | null
  setOldestTimestamp: React.Dispatch<React.SetStateAction<number | null>>
  loadingHistory: boolean
  setLoadingHistory: (v: boolean) => void
  loadingHistoryRef: React.MutableRefObject<boolean>
}

export function useTimeline(): UseTimelineReturn {
  const [timeline, setTimelineState] = useState<TimelineEntry[]>([])
  const [currentConversationId, setCurrentConversationId] = useState<
    string | null
  >(null)
  const [hasMoreHistory, setHasMoreHistory] = useState(false)
  const [oldestTimestamp, setOldestTimestamp] = useState<number | null>(null)
  const [loadingHistory, setLoadingHistory] = useState(false)
  const loadingHistoryRef = useRef(false)

  const streamingEntryIdRef = useRef<string | null>(null)
  const lastStreamUpdateRef = useRef<number>(0)
  const reduceMotionRef = useRef(false)

  const setTimeline = useCallback((entries: TimelineEntry[]) => {
    setTimelineState(entries)
  }, [])

  const appendEntry = useCallback(
    (
      entry: Omit<TimelineEntry, 'id' | 'fadeAnim' | 'slideAnim'>,
      animate = true
    ): string => {
      const id = generateId()
      const { fadeAnim, slideAnim } = createAnimatedMessage()
      const full: TimelineEntry = { ...entry, id, fadeAnim, slideAnim }
      setTimelineState((prev) => [...prev, full])
      if (animate) {
        animateMessageIn(fadeAnim, slideAnim, reduceMotionRef.current)
      }
      return id
    },
    []
  )

  const updateEntry = useCallback(
    (id: string, updates: Partial<TimelineEntry>) => {
      setTimelineState((prev) =>
        prev.map((e) => (e.id === id ? { ...e, ...updates } : e))
      )
    },
    []
  )

  const prependEntries = useCallback((entries: TimelineEntry[]) => {
    setTimelineState((prev) => {
      const existingIds = new Set(prev.map((e) => e.id))
      const newEntries = entries.filter((e) => !existingIds.has(e.id))
      return [...newEntries, ...prev]
    })
  }, [])

  const clearTimeline = useCallback(() => {
    setTimelineState([])
    streamingEntryIdRef.current = null
    setHasMoreHistory(false)
    setOldestTimestamp(null)
  }, [])

  // ── Streaming ─────────────────────────────────────────────────────

  const startStreaming = useCallback(
    (conversationId: string, reduceMotion: boolean): string => {
      reduceMotionRef.current = reduceMotion
      const id = generateId()
      const { fadeAnim, slideAnim } = createAnimatedMessage()
      const entry: TimelineEntry = {
        id,
        conversationId,
        type: 'assistant_text',
        content: '',
        timestamp: Date.now(),
        isStreaming: true,
        fadeAnim,
        slideAnim
      }
      streamingEntryIdRef.current = id
      lastStreamUpdateRef.current = Date.now()
      setTimelineState((prev) => [...prev, entry])
      animateMessageIn(fadeAnim, slideAnim, reduceMotion)
      return id
    },
    []
  )

  const updateStreaming = useCallback((content: string) => {
    if (!streamingEntryIdRef.current) return
    const now = Date.now()
    if (now - lastStreamUpdateRef.current < 80) return
    lastStreamUpdateRef.current = now
    const entryId = streamingEntryIdRef.current
    setTimelineState((prev) =>
      prev.map((e) =>
        e.id === entryId ? { ...e, content, isStreaming: true } : e
      )
    )
  }, [])

  const finalizeStreaming = useCallback((finalContent?: string) => {
    if (!streamingEntryIdRef.current) return
    const entryId = streamingEntryIdRef.current
    streamingEntryIdRef.current = null
    setTimelineState((prev) =>
      prev.map((e) => {
        if (e.id !== entryId) return e
        return {
          ...e,
          content: finalContent ?? e.content,
          isStreaming: false
        }
      })
    )
  }, [])

  // Memoize the return object so its reference only changes when actual state
  // changes. Without this, every render of the consumer (AppContent) creates a
  // new object, causing any useCallback/useEffect with [tl] in deps to fire on
  // every render — including handleRPCMessage's dep array in useRPCMessageHandler.
  return useMemo(
    () => ({
      timeline,
      setTimeline,
      appendEntry,
      updateEntry,
      prependEntries,
      clearTimeline,
      startStreaming,
      updateStreaming,
      finalizeStreaming,
      streamingEntryIdRef,
      currentConversationId,
      setCurrentConversationId,
      hasMoreHistory,
      setHasMoreHistory,
      oldestTimestamp,
      setOldestTimestamp,
      loadingHistory,
      setLoadingHistory,
      loadingHistoryRef
    }),
    // Stable callbacks (useCallback []) and refs are intentionally omitted —
    // they never change and including them would defeat the memoization.
    [timeline, currentConversationId, hasMoreHistory, oldestTimestamp, loadingHistory]
  )
}
