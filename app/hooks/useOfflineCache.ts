/**
 * useOfflineCache
 *
 * Persists conversations and timeline entries to the filesystem so the app
 * can display cached data when offline or on cold launch before connecting.
 *
 * Follows the same debounced-flush pattern used by useMessagePreviews.
 */

import { useRef, useCallback } from 'react'
import { Animated } from 'react-native'
import * as FileSystem from 'expo-file-system/legacy'
import { DOCUMENT_DIR } from '../components/Utils'
import type { TimelineEntry } from '../components/TimelineTypes'
import type { Conversation } from '../components/Types'

// ─── Paths ────────────────────────────────────────────────────────────

const BASE_DIR = (FileSystem.documentDirectory ?? DOCUMENT_DIR) + 'cache/'
const CONVERSATIONS_PATH = BASE_DIR + 'conversations.json'
const META_PATH = BASE_DIR + 'meta.json'
const TIMELINE_DIR = BASE_DIR + 'timeline/'

// ─── Limits ───────────────────────────────────────────────────────────

const MAX_TIMELINE_ENTRIES = 200
const MAX_METADATA_LENGTH = 2000
const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000 // 7 days
const FLUSH_DEBOUNCE = 1_000

// ─── Types ────────────────────────────────────────────────────────────

/** On-disk timeline entry — Animated.Value fields stripped. */
export type CacheableTimelineEntry = Omit<
  TimelineEntry,
  'fadeAnim' | 'slideAnim'
>

export interface CacheMeta {
  lastSyncTimestamp: number
  currentConversationId: string | null
}

export interface UseOfflineCacheReturn {
  loadCachedConversations: () => Promise<Conversation[] | null>
  loadCachedTimeline: (convId: string) => Promise<TimelineEntry[] | null>
  loadCacheMeta: () => Promise<CacheMeta | null>
  cacheConversations: (convs: Conversation[]) => void
  cacheTimeline: (convId: string, entries: TimelineEntry[]) => void
  cacheMeta: (meta: CacheMeta) => void
  pruneOldTimelines: (activeConversationIds: string[]) => void
}

// ─── Helpers ──────────────────────────────────────────────────────────

async function ensureDir(dir: string): Promise<void> {
  const info = await FileSystem.getInfoAsync(dir)
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true })
  }
}

function stripAnimValues(entry: TimelineEntry): CacheableTimelineEntry {
  const { fadeAnim: _f, slideAnim: _s, ...rest } = entry
  // Truncate metadata to bound file size
  if (rest.metadata && rest.metadata.length > MAX_METADATA_LENGTH) {
    rest.metadata = rest.metadata.slice(0, MAX_METADATA_LENGTH)
  }
  return rest
}

function hydrateEntry(cached: CacheableTimelineEntry): TimelineEntry {
  return {
    ...cached,
    fadeAnim: new Animated.Value(1),
    slideAnim: new Animated.Value(1)
  }
}

// ─── Hook ─────────────────────────────────────────────────────────────

export function useOfflineCache(): UseOfflineCacheReturn {
  const convFlushRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const metaFlushRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const timelineFlushRefs = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  )

  // ── Reads ─────────────────────────────────────────────────────────

  const loadCachedConversations = useCallback(async (): Promise<
    Conversation[] | null
  > => {
    try {
      const data = await FileSystem.readAsStringAsync(CONVERSATIONS_PATH)
      return JSON.parse(data) as Conversation[]
    } catch {
      return null
    }
  }, [])

  const loadCachedTimeline = useCallback(
    async (convId: string): Promise<TimelineEntry[] | null> => {
      try {
        const path = TIMELINE_DIR + convId + '.json'
        const data = await FileSystem.readAsStringAsync(path)
        const cached = JSON.parse(data) as CacheableTimelineEntry[]
        return cached.map(hydrateEntry)
      } catch {
        return null
      }
    },
    []
  )

  const loadCacheMeta = useCallback(async (): Promise<CacheMeta | null> => {
    try {
      const data = await FileSystem.readAsStringAsync(META_PATH)
      const meta = JSON.parse(data) as CacheMeta
      // Check staleness
      if (Date.now() - meta.lastSyncTimestamp > CACHE_MAX_AGE_MS) {
        return null
      }
      return meta
    } catch {
      return null
    }
  }, [])

  // ── Writes (debounced) ────────────────────────────────────────────

  const cacheConversations = useCallback((convs: Conversation[]) => {
    if (convFlushRef.current) clearTimeout(convFlushRef.current)
    convFlushRef.current = setTimeout(async () => {
      try {
        await ensureDir(BASE_DIR)
        await FileSystem.writeAsStringAsync(
          CONVERSATIONS_PATH,
          JSON.stringify(convs)
        )
      } catch (e) {
        console.warn('[useOfflineCache] Failed to cache conversations:', e)
      }
    }, FLUSH_DEBOUNCE)
  }, [])

  const cacheTimeline = useCallback(
    (convId: string, entries: TimelineEntry[]) => {
      const existing = timelineFlushRefs.current.get(convId)
      if (existing) clearTimeout(existing)
      timelineFlushRefs.current.set(
        convId,
        setTimeout(async () => {
          timelineFlushRefs.current.delete(convId)
          try {
            await ensureDir(TIMELINE_DIR)
            const trimmed = entries.slice(-MAX_TIMELINE_ENTRIES)
            const serializable = trimmed.map(stripAnimValues)
            await FileSystem.writeAsStringAsync(
              TIMELINE_DIR + convId + '.json',
              JSON.stringify(serializable)
            )
          } catch (e) {
            console.warn('[useOfflineCache] Failed to cache timeline:', e)
          }
        }, FLUSH_DEBOUNCE)
      )
    },
    []
  )

  const cacheMeta = useCallback((meta: CacheMeta) => {
    if (metaFlushRef.current) clearTimeout(metaFlushRef.current)
    metaFlushRef.current = setTimeout(async () => {
      try {
        await ensureDir(BASE_DIR)
        await FileSystem.writeAsStringAsync(META_PATH, JSON.stringify(meta))
      } catch (e) {
        console.warn('[useOfflineCache] Failed to cache meta:', e)
      }
    }, FLUSH_DEBOUNCE)
  }, [])

  // ── Cleanup ───────────────────────────────────────────────────────

  const pruneOldTimelines = useCallback((activeConversationIds: string[]) => {
    ;(async () => {
      try {
        const dirInfo = await FileSystem.getInfoAsync(TIMELINE_DIR)
        if (!dirInfo.exists) return
        const files = await FileSystem.readDirectoryAsync(TIMELINE_DIR)
        const activeSet = new Set(activeConversationIds)
        for (const file of files) {
          const convId = file.replace('.json', '')
          if (!activeSet.has(convId)) {
            await FileSystem.deleteAsync(TIMELINE_DIR + file, {
              idempotent: true
            }).catch(() => {})
          }
        }
      } catch {
        // Silent — pruning is best-effort
      }
    })()
  }, [])

  return {
    loadCachedConversations,
    loadCachedTimeline,
    loadCacheMeta,
    cacheConversations,
    cacheTimeline,
    cacheMeta,
    pruneOldTimelines
  }
}
