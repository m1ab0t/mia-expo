import { useState, useMemo, useCallback, useRef } from 'react'
import type {
  TimelineEntry,
  ToolCallMetadata,
  ToolResultMetadata
} from '../components/TimelineTypes'
import { parseMetadata } from '../components/TimelineTypes'

// ── Types ─────────────────────────────────────────────────────────────

export type InChatSearchState = {
  /** Whether the search bar is currently visible. */
  isOpen: boolean
  /** The current search query string. */
  query: string
  /** IDs of timeline entries whose content matches the query. */
  matchIds: ReadonlySet<string>
  /** Index (0-based) into matchIds array of the currently focused match. */
  focusIndex: number
  /** Total number of matching entries. */
  matchCount: number
  /** ID of the currently focused match entry, or null. */
  focusedMatchId: string | null
}

export type InChatSearchActions = {
  openSearch: () => void
  closeSearch: () => void
  setQuery: (q: string) => void
  goToNext: () => void
  goToPrev: () => void
  /** Call with a ScrollView ref's scrollTo to jump to the focused match. */
  scrollToFocused: (scrollToEntry: (id: string) => void) => void
}

// ── Helpers ───────────────────────────────────────────────────────────

/** Entries whose text content is searchable. */
const SEARCHABLE_TYPES = new Set([
  'user_message',
  'assistant_text',
  'thinking',
  'tool_call',
  'tool_result',
  'status',
  'error'
])

/**
 * Returns all searchable text for an entry.  For tool_call and tool_result
 * entries the meaningful content lives in metadata (command, toolInput,
 * toolResult, filePath), not in `.content` which is just the tool name.
 */
function getSearchableText(entry: TimelineEntry): string {
  if (entry.type === 'tool_call') {
    const meta = parseMetadata<ToolCallMetadata>(entry)
    if (!meta) return entry.content
    return [
      meta.toolName,
      meta.command,
      meta.toolInput,
      meta.filePath,
      meta.description
    ]
      .filter(Boolean)
      .join('\n')
  }
  if (entry.type === 'tool_result') {
    const meta = parseMetadata<ToolResultMetadata>(entry)
    if (!meta) return entry.content
    return [meta.toolName, meta.toolResult].filter(Boolean).join('\n')
  }
  return entry.content
}

function entryMatchesQuery(entry: TimelineEntry, query: string): boolean {
  if (!SEARCHABLE_TYPES.has(entry.type)) return false
  return getSearchableText(entry).toLowerCase().includes(query.toLowerCase())
}

// ── Hook ─────────────────────────────────────────────────────────────

export function useInChatSearch(
  timeline: TimelineEntry[]
): InChatSearchState & InChatSearchActions {
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQueryState] = useState('')
  const [focusIndex, setFocusIndex] = useState(0)

  // Ordered list of matching entry IDs, stable across renders when timeline/query unchanged
  const matchIdList = useMemo<string[]>(() => {
    if (!query.trim()) return []
    return timeline
      .filter((e) => entryMatchesQuery(e, query.trim()))
      .map((e) => e.id)
  }, [timeline, query])

  const matchIds = useMemo<ReadonlySet<string>>(
    () => new Set(matchIdList),
    [matchIdList]
  )

  const matchCount = matchIdList.length

  // Clamp focusIndex when matches change
  const clampedFocusIndex =
    matchCount > 0 ? Math.min(focusIndex, matchCount - 1) : 0

  const focusedMatchId: string | null =
    matchCount > 0 ? (matchIdList[clampedFocusIndex] ?? null) : null

  // Keep a ref so scroll callback doesn't need state in its closure
  const focusedMatchIdRef = useRef<string | null>(null)
  focusedMatchIdRef.current = focusedMatchId

  const openSearch = useCallback(() => {
    setIsOpen(true)
    setFocusIndex(0)
  }, [])

  const closeSearch = useCallback(() => {
    setIsOpen(false)
    setQueryState('')
    setFocusIndex(0)
  }, [])

  const setQuery = useCallback((q: string) => {
    setQueryState(q)
    setFocusIndex(0)
  }, [])

  const goToNext = useCallback(() => {
    if (matchCount === 0) return
    setFocusIndex((prev) => (prev + 1) % matchCount)
  }, [matchCount])

  const goToPrev = useCallback(() => {
    if (matchCount === 0) return
    setFocusIndex((prev) => (prev - 1 + matchCount) % matchCount)
  }, [matchCount])

  const scrollToFocused = useCallback((scrollToEntry: (id: string) => void) => {
    const id = focusedMatchIdRef.current
    if (id) scrollToEntry(id)
  }, [])

  return {
    isOpen,
    query,
    matchIds,
    focusIndex: clampedFocusIndex,
    matchCount,
    focusedMatchId,
    openSearch,
    closeSearch,
    setQuery,
    goToNext,
    goToPrev,
    scrollToFocused
  }
}
