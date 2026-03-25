import { useState, useCallback } from 'react'

import type { TimelineEntry } from '../components/TimelineTypes'
import type { UIState } from './useUIState'

// ─── Types ──────────────────────────────────────────────────────────────

export interface UseModalsReturn {
  // ── Message detail sheets ───────────────────────────────────────────
  infoSheetEntry: TimelineEntry | null
  rawSheetEntry: TimelineEntry | null
  openInfoSheet: (entry: TimelineEntry) => void
  openRawSheet: (entry: TimelineEntry) => void
  closeInfoSheet: () => void
  closeRawSheet: () => void

  // ── Conversation info ───────────────────────────────────────────────
  showConversationInfo: boolean
  openConversationInfo: () => void
  closeConversationInfo: () => void

  // ── Bookmarks ───────────────────────────────────────────────────────
  showBookmarks: boolean
  openBookmarks: () => void
  closeBookmarks: () => void
  scrollToEntryId: string | undefined
  navigateToBookmark: (entryId: string) => void

  // ── UIState-backed modals (pass-through) ────────────────────────────
  showSuggestionsSheet: boolean
  openSuggestionsSheet: () => void
  closeSuggestionsSheet: () => void

  showSettings: boolean
  openSettings: () => void
  closeSettings: () => void

  showScheduler: boolean
  openScheduler: () => void
  closeScheduler: () => void

  showConnectionOverlay: boolean
  dismissConnectionOverlay: () => void

  showQRScanner: boolean
  openQRScanner: () => void
  closeQRScanner: () => void
}

// ─── Hook ───────────────────────────────────────────────────────────────

export function useModals(ui: UIState): UseModalsReturn {
  // ── Local modal state ───────────────────────────────────────────────
  const [infoSheetEntry, setInfoSheetEntry] = useState<TimelineEntry | null>(
    null
  )
  const [rawSheetEntry, setRawSheetEntry] = useState<TimelineEntry | null>(null)
  const [showConversationInfo, setShowConversationInfo] = useState(false)
  const [showBookmarks, setShowBookmarks] = useState(false)
  const [scrollToEntryId, setScrollToEntryId] = useState<string | undefined>()

  // ── Message detail sheets ───────────────────────────────────────────
  const openInfoSheet = useCallback(
    (entry: TimelineEntry) => setInfoSheetEntry(entry),
    []
  )
  const openRawSheet = useCallback(
    (entry: TimelineEntry) => setRawSheetEntry(entry),
    []
  )
  const closeInfoSheet = useCallback(() => setInfoSheetEntry(null), [])
  const closeRawSheet = useCallback(() => setRawSheetEntry(null), [])

  // ── Conversation info ───────────────────────────────────────────────
  const openConversationInfo = useCallback(
    () => setShowConversationInfo(true),
    []
  )
  const closeConversationInfo = useCallback(
    () => setShowConversationInfo(false),
    []
  )

  // ── Bookmarks ───────────────────────────────────────────────────────
  const openBookmarks = useCallback(() => setShowBookmarks(true), [])
  const closeBookmarks = useCallback(() => setShowBookmarks(false), [])
  const navigateToBookmark = useCallback((entryId: string): void => {
    setScrollToEntryId(entryId)
    // Clear after a tick so re-tapping the same bookmark works
    setTimeout(() => setScrollToEntryId(undefined), 100)
  }, [])

  // ── UIState pass-throughs ───────────────────────────────────────────
  const openSuggestionsSheet = useCallback(
    () => ui.setShowSuggestionsSheet(true),
    [ui]
  )
  const closeSuggestionsSheet = useCallback(
    () => ui.setShowSuggestionsSheet(false),
    [ui]
  )

  const openSettings = useCallback(() => ui.setShowSettings(true), [ui])
  const closeSettings = useCallback(() => ui.setShowSettings(false), [ui])

  const openScheduler = useCallback(() => ui.setShowScheduler(true), [ui])
  const closeScheduler = useCallback(() => ui.setShowScheduler(false), [ui])

  const dismissConnectionOverlay = useCallback(() => {
    ui.setShowConnectionOverlay(false)
    ui.showConnectionOverlayRef.current = false
  }, [ui])

  const openQRScanner = useCallback(() => ui.setShowQRScanner(true), [ui])
  const closeQRScanner = useCallback(() => ui.setShowQRScanner(false), [ui])

  return {
    infoSheetEntry,
    rawSheetEntry,
    openInfoSheet,
    openRawSheet,
    closeInfoSheet,
    closeRawSheet,

    showConversationInfo,
    openConversationInfo,
    closeConversationInfo,

    showBookmarks,
    openBookmarks,
    closeBookmarks,
    scrollToEntryId,
    navigateToBookmark,

    showSuggestionsSheet: ui.showSuggestionsSheet,
    openSuggestionsSheet,
    closeSuggestionsSheet,

    showSettings: ui.showSettings,
    openSettings,
    closeSettings,

    showScheduler: ui.showScheduler,
    openScheduler,
    closeScheduler,

    showConnectionOverlay: ui.showConnectionOverlay,
    dismissConnectionOverlay,

    showQRScanner: ui.showQRScanner,
    openQRScanner,
    closeQRScanner
  }
}
