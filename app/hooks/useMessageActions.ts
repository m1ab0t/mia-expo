import { useCallback, useMemo } from 'react'
import { Share } from 'react-native'
import Clipboard from '@react-native-clipboard/clipboard'

import { hapticLight, hapticSuccess, hapticWarning } from '../components'
import type { ToastRef } from '../components'
import type {
  TimelineEntry,
  ToolCallMetadata,
  ToolResultMetadata
} from '../components/TimelineTypes'
import { parseMetadata } from '../components/TimelineTypes'
import type { AppSettings } from './useSettings'

// ─── Helpers ──────────────────────────────────────────────────────────

/**
 * Returns the most meaningful text to copy/share for a given timeline entry.
 *
 * `tool_call` and `tool_result` entries store only the tool name in `content`
 * — the actual command and output live in `metadata`. Using `.content` raw
 * would give the user "BashTool" instead of the command or its output.
 */
function getShareableText(entry: TimelineEntry): string {
  if (entry.type === 'tool_call') {
    const meta = parseMetadata<ToolCallMetadata>(entry)
    if (meta?.command) return meta.command
    if (meta?.toolInput) return meta.toolInput
    return entry.content
  }
  if (entry.type === 'tool_result') {
    const meta = parseMetadata<ToolResultMetadata>(entry)
    if (meta?.toolResult) return meta.toolResult
    return entry.content
  }
  return entry.content
}

/**
 * Strip markdown formatting to produce clean plain text for the OS share sheet.
 *
 * Handles: fenced code blocks, inline code, images, links, bold/italic,
 * strikethrough, headings, blockquotes, horizontal rules, and list markers.
 * Intentionally lightweight — no AST parsing, just regex passes.
 */
function stripMarkdown(md: string): string {
  return (
    md
      // fenced code blocks → keep inner content
      .replace(/```[\s\S]*?```/g, (block) => {
        const lines = block.split('\n')
        // drop opening ``` line and closing ``` line
        return lines.slice(1, -1).join('\n')
      })
      // inline code
      .replace(/`([^`]+)`/g, '$1')
      // images ![alt](url) → alt
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
      // links [text](url) → text
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      // bold/italic (order matters: bold first)
      .replace(/\*{3}(.+?)\*{3}/g, '$1')
      .replace(/_{3}(.+?)_{3}/g, '$1')
      .replace(/\*{2}(.+?)\*{2}/g, '$1')
      .replace(/_{2}(.+?)_{2}/g, '$1')
      .replace(/\*(.+?)\*/g, '$1')
      .replace(/_(.+?)_/g, '$1')
      // strikethrough
      .replace(/~~(.+?)~~/g, '$1')
      // headings
      .replace(/^#{1,6}\s+/gm, '')
      // blockquotes
      .replace(/^>\s?/gm, '')
      // horizontal rules
      .replace(/^[-*_]{3,}\s*$/gm, '')
      // unordered list markers (preserve indentation)
      .replace(/^(\s*)[-*+]\s+/gm, '$1')
      // ordered list markers
      .replace(/^(\s*)\d+\.\s+/gm, '$1')
      // collapse 3+ blank lines into 2
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  )
}

// ─── Types ────────────────────────────────────────────────────────────

interface UseMessageActionsOptions {
  selectedMessage: TimelineEntry | null
  setSelectedMessage: (msg: TimelineEntry | null) => void
  setInputMessage: React.Dispatch<React.SetStateAction<string>>
  inputRef: React.RefObject<{ focus(): void } | null>
  timeline: TimelineEntry[]
  settings: AppSettings
  updateSetting: <K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K]
  ) => void
  toastRef: React.RefObject<ToastRef | null>
  onShowInfo: (entry: TimelineEntry) => void
  onShowRaw: (entry: TimelineEntry) => void
}

export interface UseMessageActionsReturn {
  /** Set the selected message on long press */
  handleEntryLongPress: (entry: TimelineEntry) => void
  /** Copy selected message text to clipboard */
  handleActionBarCopy: () => Promise<boolean>
  /** Quote selected message into the input field */
  handleActionBarQuote: () => void
  /** Show info sheet for selected message */
  handleActionBarInfo: () => void
  /** Show raw sheet for selected message */
  handleActionBarRaw: () => void
  /** Share selected message via system share sheet */
  handleActionBarShare: () => Promise<void>
  /** Set of bookmarked entry IDs */
  bookmarkedIds: ReadonlySet<string>
  /** Toggle bookmark on the selected message */
  handleToggleBookmark: () => void
  /** Remove bookmark by entry ID (e.g. from BookmarksSheet) */
  handleRemoveBookmark: (entryId: string) => void
  /** Count of bookmarks in the current conversation's timeline */
  currentBookmarkCount: number
}

// ─── Hook ─────────────────────────────────────────────────────────────

export function useMessageActions({
  selectedMessage,
  setSelectedMessage,
  setInputMessage,
  inputRef,
  timeline,
  settings,
  updateSetting,
  toastRef,
  onShowInfo,
  onShowRaw
}: UseMessageActionsOptions): UseMessageActionsReturn {
  // ── Long press ──────────────────────────────────────────────────────
  const handleEntryLongPress = useCallback(
    (entry: TimelineEntry) => setSelectedMessage(entry),
    [setSelectedMessage]
  )

  // ── Copy ────────────────────────────────────────────────────────────
  const handleActionBarCopy = useCallback(async (): Promise<boolean> => {
    if (!selectedMessage) return false
    try {
      await Clipboard.setString(getShareableText(selectedMessage))
      return true
    } catch {
      hapticWarning()
      toastRef.current?.show('Failed to copy — please try again', 'error')
      return false
    }
  }, [selectedMessage, toastRef])

  // ── Quote ───────────────────────────────────────────────────────────
  const handleActionBarQuote = useCallback(() => {
    if (selectedMessage) {
      const quotedText = getShareableText(selectedMessage)
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n')
      setInputMessage((prev) =>
        prev ? `${prev}\n\n${quotedText}\n\n` : `${quotedText}\n\n`
      )
      setSelectedMessage(null)
      setTimeout(() => inputRef.current?.focus(), 50)
    }
  }, [selectedMessage, setInputMessage, setSelectedMessage, inputRef])

  // ── Info ────────────────────────────────────────────────────────────
  const handleActionBarInfo = useCallback(() => {
    if (selectedMessage) {
      onShowInfo(selectedMessage)
      setSelectedMessage(null)
    }
  }, [selectedMessage, onShowInfo, setSelectedMessage])

  // ── Raw ─────────────────────────────────────────────────────────────
  const handleActionBarRaw = useCallback(() => {
    if (selectedMessage) {
      onShowRaw(selectedMessage)
      setSelectedMessage(null)
    }
  }, [selectedMessage, onShowRaw, setSelectedMessage])

  // ── Share ───────────────────────────────────────────────────────────
  const handleActionBarShare = useCallback(async () => {
    if (selectedMessage) {
      try {
        const plain = stripMarkdown(getShareableText(selectedMessage))
        const result = await Share.share({
          message: plain,
          title: 'Share message'
        })
        if (result.action === Share.sharedAction) {
          hapticSuccess()
          toastRef.current?.show('Shared', 'success')
          setSelectedMessage(null)
        }
      } catch {
        hapticWarning()
        toastRef.current?.show('Could not share — please try again', 'error')
      }
    }
  }, [selectedMessage, toastRef, setSelectedMessage])

  // ── Bookmarks ───────────────────────────────────────────────────────
  const bookmarkedIds = useMemo(
    () => new Set(settings.bookmarkedMessageIds ?? []),
    [settings.bookmarkedMessageIds]
  )

  const handleToggleBookmark = useCallback(() => {
    if (!selectedMessage) return
    const id = selectedMessage.id
    const current = settings.bookmarkedMessageIds ?? []
    const wasBookmarked = current.includes(id)
    const next = wasBookmarked
      ? current.filter((b) => b !== id)
      : [...current, id]
    updateSetting('bookmarkedMessageIds', next)
    setSelectedMessage(null)
    toastRef.current?.show(
      wasBookmarked ? 'Bookmark removed' : 'Bookmarked',
      'success'
    )
  }, [
    selectedMessage,
    settings.bookmarkedMessageIds,
    updateSetting,
    setSelectedMessage,
    toastRef
  ])

  const handleRemoveBookmark = useCallback(
    (entryId: string): void => {
      const current = settings.bookmarkedMessageIds ?? []
      updateSetting(
        'bookmarkedMessageIds',
        current.filter((b) => b !== entryId)
      )
      hapticLight()
      toastRef.current?.show('Bookmark removed', 'success')
    },
    [settings.bookmarkedMessageIds, updateSetting, toastRef]
  )

  // Must match BookmarksSheet's bookmarkableTypes so the header badge count
  // reflects ALL bookmarks the sheet will show — not just text messages.
  const BOOKMARKABLE_TYPES = useMemo(
    () =>
      new Set([
        'user_message',
        'assistant_text',
        'thinking',
        'error',
        'tool_call',
        'tool_result'
      ]),
    []
  )

  const currentBookmarkCount = useMemo(() => {
    if (bookmarkedIds.size === 0) return 0
    return timeline.filter(
      (e) => bookmarkedIds.has(e.id) && BOOKMARKABLE_TYPES.has(e.type)
    ).length
  }, [timeline, bookmarkedIds, BOOKMARKABLE_TYPES])

  return {
    handleEntryLongPress,
    handleActionBarCopy,
    handleActionBarQuote,
    handleActionBarInfo,
    handleActionBarRaw,
    handleActionBarShare,
    bookmarkedIds,
    handleToggleBookmark,
    handleRemoveBookmark,
    currentBookmarkCount
  }
}
