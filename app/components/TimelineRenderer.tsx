import React, {
  useMemo,
  useState,
  useCallback,
  useRef,
  useEffect,
  type FC
} from 'react'
import {
  View,
  Text,
  Animated,
  StyleSheet,
  Pressable,
  type LayoutChangeEvent
} from 'react-native'
import Clipboard from '@react-native-clipboard/clipboard'
import {
  Info,
  AlertCircle,
  Bookmark,
  Check,
  ChevronDown
} from 'lucide-react-native'
import Reanimated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  interpolate,
  Easing
} from 'react-native-reanimated'
import {
  C,
  FontSize,
  Spacing,
  BorderRadius,
  FontWeight,
  getDensity,
  type LayoutDensityOption
} from './Colors'
import {
  hapticLight,
  hapticSuccess,
  hapticWarning,
  useDoubleTap,
  COPY_FEEDBACK_DURATION
} from './Utils'
import type {
  TimelineEntry,
  ToolCallMetadata,
  ToolResultMetadata
} from './TimelineTypes'
import { parseMetadata } from './TimelineTypes'
import type { ToolExecution } from './Types'
import { UserMessageBubble } from './UserMessageBubble'
import { AssistantTextEntry } from './AssistantTextEntry'
import type { FontSizeOption } from './MarkdownStyles'
import { HighlightedText } from './HighlightedText'
import { ToolSegment } from './CollapsibleToolBatch'

interface TimelineRendererProps {
  entries: TimelineEntry[]
  onEntryLongPress?: (entry: TimelineEntry) => void
  selectedEntryId?: string | null
  fontSize?: FontSizeOption
  /** Layout density — controls vertical spacing between entries. */
  density?: LayoutDensityOption
  /** IDs of timeline entries that match the current in-chat search query. */
  searchMatchIds?: ReadonlySet<string>
  /** ID of the currently focused search match (cycled with prev/next). */
  focusedSearchMatchId?: string
  /**
   * Called with the y-offset (relative to the scroll content) of the newly
   * focused match so the parent ScrollView can scroll it into view.
   */
  onScrollToMatch?: (y: number) => void
  /** The raw in-chat search query string — passed to text entries for inline
   *  substring highlighting within message content. */
  searchQuery?: string
  /** IDs of bookmarked timeline entries. */
  bookmarkedIds?: ReadonlySet<string>
  /** ID of an entry to scroll into view (e.g. from bookmark navigation). */
  scrollToEntryId?: string
  /** Called with the y-offset of the target entry for scroll-to-entry. */
  onScrollToEntry?: (y: number) => void
  /** Called when the user taps retry on a failed user message. */
  onRetrySend?: (entry: TimelineEntry) => void
}

// ── Date helpers ─────────────────────────────────────────────────────

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

function toDateKey(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

function formatDateLabel(ts: number): string {
  const d = new Date(ts)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)

  if (isSameDay(d, today)) return 'Today'
  if (isSameDay(d, yesterday)) return 'Yesterday'

  const opts: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  }
  if (d.getFullYear() !== today.getFullYear()) {
    opts.year = 'numeric'
  }
  return d.toLocaleDateString(undefined, opts)
}

// ── Tool result map ───────────────────────────────────────────────────

/**
 * Build a map from toolCallId → tool_result entry for pairing.
 */
function buildToolResultMap(
  entries: TimelineEntry[]
): Map<string, TimelineEntry> {
  const map = new Map<string, TimelineEntry>()
  for (const entry of entries) {
    if (entry.type !== 'tool_result') continue
    const meta = parseMetadata<ToolResultMetadata>(entry)
    if (meta?.toolCallId) {
      map.set(meta.toolCallId, entry)
    }
  }
  return map
}

/**
 * Fallback: find the next unconsumed tool_result with the same toolName
 * when toolCallId matching fails (e.g. empty id from history).
 */
function findResultByName(
  toolName: string,
  startIdx: number,
  entries: TimelineEntry[],
  consumedIds: Set<string>
): TimelineEntry | undefined {
  for (let j = startIdx + 1; j < entries.length; j++) {
    const e = entries[j]
    if (e.type !== 'tool_result') continue
    if (consumedIds.has(e.id)) continue
    const meta = parseMetadata<ToolResultMetadata>(e)
    if ((meta?.toolName || '').toLowerCase() === toolName.toLowerCase()) {
      consumedIds.add(e.id)
      return e
    }
  }
  return undefined
}

/**
 * Normalise plugin-specific tool names to canonical types so the rendering
 * switch statements (icons, labels, expanded content) handle them correctly.
 *
 * Codex:  shell, apply_patch, create_file
 * Gemini: run_shell_command, replace, read_file, write_file
 * OpenCode: camelCase variants handled elsewhere (toolInput keys)
 */
const TOOL_NAME_ALIASES: Record<string, string> = {
  // Codex
  shell: 'bash',
  apply_patch: 'edit',
  create_file: 'write',
  patch: 'edit',
  // Gemini
  run_shell_command: 'bash',
  replace: 'edit',
  read_file: 'read',
  write_file: 'write',
  insert: 'edit'
}

function normalizeToolType(raw: string): string {
  const lower = raw.toLowerCase()
  return TOOL_NAME_ALIASES[lower] || lower
}

/**
 * Convert a tool_call TimelineEntry + optional tool_result into a ToolExecution
 * for the existing CompactToolExecution component.
 */
function toToolExecution(
  callEntry: TimelineEntry,
  resultEntry?: TimelineEntry
): ToolExecution {
  const callMeta = parseMetadata<ToolCallMetadata>(callEntry)
  const resultMeta = resultEntry
    ? parseMetadata<ToolResultMetadata>(resultEntry)
    : null

  return {
    id: callMeta?.toolCallId || callEntry.id,
    type: normalizeToolType(
      callMeta?.toolName || callEntry.content || 'unknown'
    ),
    status: resultMeta?.status || 'running',
    startTime: callEntry.timestamp,
    endTime: resultEntry?.timestamp,
    filePath: callMeta?.filePath,
    command: callMeta?.command,
    duration: resultMeta?.duration,
    exitCode: resultMeta?.exitCode,
    truncated: resultMeta?.truncated,
    toolInput: callMeta?.toolInput,
    toolResult: resultMeta?.toolResult
  }
}

// ── Segments ─────────────────────────────────────────────────────────

type RenderSegment =
  | { kind: 'entry'; entry: TimelineEntry }
  | { kind: 'tools'; tools: ToolExecution[]; startTime: number }
  | { kind: 'date'; label: string }
  | { kind: 'time_gap'; minutes: number }

/**
 * Group consecutive tool_call entries and render them together.
 * Returns segments of entries to render. route_info entries are silently
 * consumed (they carry metadata used elsewhere, not UI-visible content).
 */
function segmentEntries(
  entries: TimelineEntry[],
  toolResultMap: Map<string, TimelineEntry>
): RenderSegment[] {
  const segments: RenderSegment[] = []
  let pendingTools: ToolExecution[] = []
  let pendingToolsStartTime = 0
  // Track tool_result entries consumed via name-fallback to avoid double-use
  const consumedByName = new Set<string>()

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]

    // Skip tool_result entries — consumed by tool_call rendering
    if (entry.type === 'tool_result') continue

    // Skip route_info entries — metadata only, no UI representation
    if (entry.type === 'route_info') {
      // Still flush pending tools so they appear before any subsequent content
      if (pendingTools.length > 0) {
        segments.push({
          kind: 'tools',
          tools: pendingTools,
          startTime: pendingToolsStartTime
        })
        pendingTools = []
        pendingToolsStartTime = 0
      }
      continue
    }

    if (entry.type === 'tool_call') {
      const callMeta = parseMetadata<ToolCallMetadata>(entry)

      // Primary: match by toolCallId
      let resultEntry: TimelineEntry | undefined = callMeta?.toolCallId
        ? toolResultMap.get(callMeta.toolCallId)
        : undefined

      // Fallback: match sequentially by toolName when id is missing or unresolved
      if (!resultEntry && callMeta?.toolName) {
        resultEntry = findResultByName(
          callMeta.toolName,
          i,
          entries,
          consumedByName
        )
      }

      if (pendingTools.length === 0) {
        pendingToolsStartTime = entry.timestamp
      }
      pendingTools.push(toToolExecution(entry, resultEntry))
      continue
    }

    // Flush pending tools before this non-tool entry
    if (pendingTools.length > 0) {
      segments.push({
        kind: 'tools',
        tools: pendingTools,
        startTime: pendingToolsStartTime
      })
      pendingTools = []
      pendingToolsStartTime = 0
    }

    segments.push({ kind: 'entry', entry })
  }

  // Flush remaining tools
  if (pendingTools.length > 0) {
    segments.push({
      kind: 'tools',
      tools: pendingTools,
      startTime: pendingToolsStartTime
    })
  }

  return segments
}

/**
 * Post-process segments to inject date separators at day boundaries.
 */
function injectDateSeparators(segments: RenderSegment[]): RenderSegment[] {
  const result: RenderSegment[] = []
  let lastDateKey = ''

  for (const seg of segments) {
    let ts: number | null = null

    if (seg.kind === 'entry') {
      ts = seg.entry.timestamp
    } else if (seg.kind === 'tools') {
      ts = seg.startTime > 0 ? seg.startTime : null
    }

    if (ts !== null && ts > 0) {
      const key = toDateKey(ts)
      if (key !== lastDateKey) {
        lastDateKey = key
        result.push({ kind: 'date', label: formatDateLabel(ts) })
      }
    }

    result.push(seg)
  }

  return result
}

// ── Time gap detection ───────────────────────────────────────────────

/**
 * Minimum silence (in ms) between adjacent entries before a time-gap
 * separator is inserted.  15 minutes strikes a balance: short enough to
 * surface meaningful pauses, long enough to avoid cluttering dense
 * tool-call sequences.
 */
const TIME_GAP_THRESHOLD_MS = 15 * 60 * 1000

/**
 * Human-readable duration string for a gap in minutes.
 *   < 60 → "45m"   |   exact hours → "2h"   |   mixed → "1h 30m"
 */
function formatGapDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  const remaining = minutes % 60
  if (remaining === 0) return `${hours}h`
  return `${hours}h ${remaining}m`
}

/** Extract the representative timestamp from a render segment (if any). */
function segmentTimestamp(seg: RenderSegment): number | null {
  if (seg.kind === 'entry') return seg.entry.timestamp
  if (seg.kind === 'tools') return seg.startTime > 0 ? seg.startTime : null
  return null
}

/**
 * Post-process segments to insert time-gap markers between entries that are
 * separated by ≥15 minutes within the same day.  Date separators already
 * signal day boundaries, so we reset tracking after them to avoid a
 * redundant gap indicator right below a date label.
 */
function injectTimeGaps(segments: RenderSegment[]): RenderSegment[] {
  const result: RenderSegment[] = []
  let lastTs: number | null = null

  for (const seg of segments) {
    // Date separators already convey a temporal boundary — reset tracking.
    if (seg.kind === 'date') {
      result.push(seg)
      lastTs = null
      continue
    }

    const currentTs = segmentTimestamp(seg)

    if (currentTs !== null && lastTs !== null) {
      const gapMs = currentTs - lastTs
      if (gapMs >= TIME_GAP_THRESHOLD_MS) {
        const minutes = Math.round(gapMs / 60_000)
        result.push({ kind: 'time_gap', minutes })
      }
    }

    result.push(seg)

    if (currentTs !== null && currentTs > 0) {
      lastTs = currentTs
    }
  }

  return result
}

// ── Sub-components ───────────────────────────────────────────────────

// Rough char threshold — thinking blocks longer than this almost certainly
// overflow 3 lines on a mobile screen at FontSize.md (12px).
const THINKING_COLLAPSE_CHARS = 160

/** Collapsed height (px) for thinking blocks — ~3 lines at 18px lineHeight. */
const THINKING_COLLAPSED_HEIGHT = 56

/** Duration (ms) of the thinking expand / collapse height transition. */
const THINKING_ANIM_DURATION = 250

/** Easing curve for thinking height transition — standard ease-out. */
const THINKING_EASING = Easing.bezier(0.25, 0.1, 0.25, 1)

const ThinkingEntry = React.memo(function ThinkingEntry({
  entry,
  onLongPress,
  isSelected,
  isBookmarked,
  searchQuery
}: {
  entry: TimelineEntry
  onLongPress?: (entry: TimelineEntry) => void
  isSelected?: boolean
  isBookmarked?: boolean
  searchQuery?: string
}) {
  const canExpand = entry.content.length > THINKING_COLLAPSE_CHARS
  const [expanded, setExpanded] = useState(false)
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const [isPressed, setIsPressed] = useState(false)
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // ── Collapse / expand animation ──────────────────────────────────
  // collapseAnim: 1 = fully collapsed, 0 = fully expanded.
  const collapseAnim = useSharedValue(1)
  // Natural (unconstrained) height of the thinking text so we can
  // animate maxHeight between THINKING_COLLAPSED_HEIGHT and the real value.
  const measuredHeight = useSharedValue(0)

  const handleContentLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const h = e.nativeEvent.layout.height
      if (h > THINKING_COLLAPSED_HEIGHT) {
        measuredHeight.value = h
      }
    },
    [measuredHeight]
  )

  // Animated clip style — smoothly interpolates maxHeight.
  const clipAnimatedStyle = useAnimatedStyle(() => {
    const mh = measuredHeight.value
    if (mh === 0 || mh <= THINKING_COLLAPSED_HEIGHT) return {}
    return {
      maxHeight: interpolate(
        collapseAnim.value,
        [0, 1],
        [mh, THINKING_COLLAPSED_HEIGHT]
      ),
      overflow: 'hidden' as const
    }
  })

  // Smooth 0° → 180° rotation for the chevron icon.
  const chevronAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      {
        rotate: `${interpolate(collapseAnim.value, [0, 1], [180, 0])}deg`
      }
    ]
  }))

  const handlePress = useCallback(() => {
    if (!canExpand) return
    hapticLight()
    setExpanded((prev) => {
      const next = !prev
      collapseAnim.value = withTiming(next ? 0 : 1, {
        duration: THINKING_ANIM_DURATION,
        easing: THINKING_EASING
      })
      return next
    })
  }, [canExpand, collapseAnim])

  const handleLongPress = useCallback(() => {
    hapticLight()
    if (onLongPress) {
      // Delegate to the action bar for full copy/share/quote/bookmark support.
      onLongPress(entry)
    } else {
      // Fallback: local clipboard copy when action bar is not wired up.
      try {
        Clipboard.setString(entry.content)
        hapticSuccess()
        setCopied(true)
        if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current)
        copyTimeoutRef.current = setTimeout(
          () => setCopied(false),
          COPY_FEEDBACK_DURATION
        )
      } catch {
        hapticWarning()
        setCopyFailed(true)
        setTimeout(() => setCopyFailed(false), COPY_FEEDBACK_DURATION)
      }
    }
  }, [entry, onLongPress])

  const handlePressIn = useCallback(() => setIsPressed(true), [])
  const handlePressOut = useCallback(() => setIsPressed(false), [])

  return (
    <Pressable
      onPress={handlePress}
      onLongPress={handleLongPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      delayLongPress={500}
    >
      <Animated.View
        style={[
          thinkingStyles.container,
          isPressed && thinkingStyles.containerPressed,
          isSelected && thinkingStyles.containerSelected,
          {
            opacity: entry.fadeAnim,
            transform: [
              {
                translateY: entry.slideAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [8, 0]
                })
              }
            ]
          }
        ]}
      >
        <View style={thinkingStyles.bar} />
        <View style={thinkingStyles.body}>
          {/* Content — smoothly clipped when collapsed */}
          <Reanimated.View
            style={[
              canExpand && !expanded
                ? thinkingStyles.contentClipped
                : undefined,
              clipAnimatedStyle
            ]}
          >
            <View onLayout={canExpand ? handleContentLayout : undefined}>
              {searchQuery ? (
                <HighlightedText
                  text={entry.content}
                  query={searchQuery}
                  style={thinkingStyles.text}
                  highlightStyle={inlineHighlightStyles.match}
                />
              ) : (
                <Text style={thinkingStyles.text}>{entry.content}</Text>
              )}
            </View>
          </Reanimated.View>
          <View style={thinkingStyles.footer}>
            {canExpand && (
              <Pressable
                onPress={handlePress}
                style={thinkingStyles.expandButton}
                hitSlop={8}
                accessibilityRole='button'
                accessibilityLabel={
                  expanded ? 'Collapse thinking' : 'Expand thinking'
                }
              >
                <Reanimated.View style={chevronAnimatedStyle}>
                  <ChevronDown size={11} color={C.accentDim} strokeWidth={2} />
                </Reanimated.View>
                <Text style={thinkingStyles.expandHint}>
                  {expanded ? 'less' : 'more'}
                </Text>
              </Pressable>
            )}
            {copied && (
              <View style={thinkingStyles.copiedBadge}>
                <Check size={10} color={C.thinking} strokeWidth={2.5} />
                <Text style={thinkingStyles.copiedText}>Copied</Text>
              </View>
            )}
            {copyFailed && (
              <View style={thinkingStyles.copyFailedBadge}>
                <AlertCircle size={10} color={C.error} strokeWidth={2.5} />
                <Text style={thinkingStyles.copyFailedText}>Failed</Text>
              </View>
            )}
            {isBookmarked && (
              <Bookmark
                size={10}
                color={C.warning}
                fill={C.warning}
                strokeWidth={2}
              />
            )}
          </View>
        </View>
      </Animated.View>
    </Pressable>
  )
})

const StatusEntry = React.memo(function StatusEntry({
  entry,
  searchQuery
}: {
  entry: TimelineEntry
  searchQuery?: string
}) {
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleLongPress = useCallback(() => {
    // Two-phase haptic: light click on press, success confirmation after write.
    hapticLight()
    try {
      Clipboard.setString(entry.content)
      hapticSuccess()
      setCopied(true)
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current)
      copyTimeoutRef.current = setTimeout(
        () => setCopied(false),
        COPY_FEEDBACK_DURATION
      )
    } catch {
      hapticWarning()
      setCopyFailed(true)
      setTimeout(() => setCopyFailed(false), COPY_FEEDBACK_DURATION)
    }
  }, [entry.content])

  return (
    <Pressable onLongPress={handleLongPress} delayLongPress={500}>
      <Animated.View
        style={[
          statusStyles.container,
          {
            opacity: entry.fadeAnim,
            transform: [
              {
                translateY: entry.slideAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [6, 0]
                })
              }
            ]
          }
        ]}
      >
        <View style={statusStyles.pill}>
          <Info size={11} color={C.textMuted} strokeWidth={2} />
          {searchQuery ? (
            <HighlightedText
              text={entry.content}
              query={searchQuery}
              style={statusStyles.text}
              highlightStyle={inlineHighlightStyles.match}
            />
          ) : (
            <Text style={statusStyles.text}>{entry.content}</Text>
          )}
          {copied && (
            <View style={statusStyles.copiedBadge}>
              <Check size={9} color={C.textMuted} strokeWidth={2.5} />
              <Text style={statusStyles.copiedText}>Copied</Text>
            </View>
          )}
          {copyFailed && (
            <View style={statusStyles.copyFailedBadge}>
              <AlertCircle size={9} color={C.error} strokeWidth={2.5} />
              <Text style={statusStyles.copyFailedText}>Failed</Text>
            </View>
          )}
        </View>
      </Animated.View>
    </Pressable>
  )
})

const ErrorEntry = React.memo(function ErrorEntry({
  entry,
  onLongPress,
  isSelected,
  searchQuery,
  isBookmarked
}: {
  entry: TimelineEntry
  onLongPress?: (entry: TimelineEntry) => void
  isSelected?: boolean
  searchQuery?: string
  isBookmarked?: boolean
}) {
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const [isPressed, setIsPressed] = useState(false)
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleCopy = useCallback(() => {
    hapticLight()
    try {
      Clipboard.setString(entry.content)
      hapticSuccess()
      setCopied(true)
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current)
      copyTimeoutRef.current = setTimeout(
        () => setCopied(false),
        COPY_FEEDBACK_DURATION
      )
    } catch {
      hapticWarning()
      setCopyFailed(true)
      setTimeout(() => setCopyFailed(false), COPY_FEEDBACK_DURATION)
    }
  }, [entry.content])

  const handleLongPress = useCallback(() => {
    hapticLight()
    onLongPress?.(entry)
  }, [entry, onLongPress])

  const handlePress = useDoubleTap(handleCopy)
  const handlePressIn = useCallback(() => setIsPressed(true), [])
  const handlePressOut = useCallback(() => setIsPressed(false), [])

  return (
    <Pressable
      onPress={handlePress}
      onLongPress={handleLongPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      delayLongPress={500}
    >
      <Animated.View
        style={[
          errorStyles.container,
          isPressed && errorStyles.containerPressed,
          isSelected && errorStyles.containerSelected,
          {
            opacity: entry.fadeAnim,
            transform: [
              {
                translateY: entry.slideAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [8, 0]
                })
              }
            ]
          }
        ]}
      >
        <AlertCircle size={14} color={C.error} strokeWidth={2} />
        {searchQuery ? (
          <HighlightedText
            text={entry.content}
            query={searchQuery}
            style={errorStyles.text}
            highlightStyle={inlineHighlightStyles.matchError}
          />
        ) : (
          <Text style={errorStyles.text}>{entry.content}</Text>
        )}
        {copied && (
          <View style={errorStyles.copiedBadge}>
            <Check size={10} color={C.error} strokeWidth={2.5} />
            <Text style={errorStyles.copiedText}>Copied</Text>
          </View>
        )}
        {copyFailed && (
          <View style={errorStyles.copyFailedBadge}>
            <AlertCircle size={10} color={C.error} strokeWidth={2.5} />
            <Text style={errorStyles.copyFailedText}>Failed</Text>
          </View>
        )}
        {isBookmarked && (
          <Bookmark
            size={10}
            color={C.warning}
            fill={C.warning}
            strokeWidth={2}
          />
        )}
      </Animated.View>
    </Pressable>
  )
})

const DateSeparator = React.memo(function DateSeparator({
  label
}: {
  label: string
}) {
  return (
    <View style={dateSepStyles.container}>
      <View style={dateSepStyles.line} />
      <Text style={dateSepStyles.label}>{label}</Text>
      <View style={dateSepStyles.line} />
    </View>
  )
})

const TimeGapSeparator = React.memo(function TimeGapSeparator({
  minutes
}: {
  minutes: number
}) {
  return (
    <View style={timeGapStyles.container}>
      <View style={timeGapStyles.dot} />
      <View style={timeGapStyles.dot} />
      <Text style={timeGapStyles.label}>
        {formatGapDuration(minutes)} later
      </Text>
      <View style={timeGapStyles.dot} />
      <View style={timeGapStyles.dot} />
    </View>
  )
})

// ── Search match highlight wrapper ───────────────────────────────────

/**
 * Wraps a timeline entry with a subtle left-border highlight when it
 * matches the current in-chat search query. The focused match gets a
 * brighter, accent-coloured highlight.
 *
 * `onMatchLayout` is called with the entry id and its y-offset whenever the
 * View is laid out, so the parent can track positions for scroll-to-match.
 */
const SearchMatchWrapper = React.memo<{
  entryId: string
  isMatch: boolean
  isFocused: boolean
  /** Whether this entry needs layout tracking (e.g. bookmarked). */
  trackLayout?: boolean
  onMatchLayout: (id: string, y: number) => void
  children: React.ReactNode
}>(function SearchMatchWrapper({
  entryId,
  isMatch,
  isFocused,
  trackLayout = false,
  onMatchLayout,
  children
}) {
  const handleLayout = (e: LayoutChangeEvent): void => {
    onMatchLayout(entryId, e.nativeEvent.layout.y)
  }

  // Track layout without visual search-match styling
  if (!isMatch && trackLayout) {
    return <View onLayout={handleLayout}>{children}</View>
  }

  if (!isMatch) return <>{children}</>

  return (
    <View
      style={[
        searchMatchStyles.wrapper,
        isFocused ? searchMatchStyles.focused : searchMatchStyles.match
      ]}
      onLayout={handleLayout}
    >
      {children}
    </View>
  )
})

const searchMatchStyles = StyleSheet.create({
  wrapper: {
    borderLeftWidth: 2,
    borderRadius: BorderRadius.xs,
    paddingLeft: 4,
    marginLeft: -6,
    marginVertical: 1
  },
  match: {
    borderLeftColor: `${C.accent}60`,
    backgroundColor: `${C.accent}08`
  },
  focused: {
    borderLeftColor: C.accent,
    backgroundColor: `${C.accent}18`
  }
})

// ── Main Renderer ────────────────────────────────────────────────────

export const TimelineRenderer: FC<TimelineRendererProps> = ({
  entries,
  onEntryLongPress,
  selectedEntryId,
  fontSize = 'medium',
  density = 'comfortable',
  searchMatchIds,
  focusedSearchMatchId,
  onScrollToMatch,
  searchQuery,
  bookmarkedIds,
  scrollToEntryId,
  onScrollToEntry,
  onRetrySend
}) => {
  const densityCfg = getDensity(density)
  const toolResultMap = useMemo(() => buildToolResultMap(entries), [entries])
  const segments = useMemo(
    () =>
      injectTimeGaps(
        injectDateSeparators(segmentEntries(entries, toolResultMap))
      ),
    [entries, toolResultMap]
  )

  // ── Layout tracking: y-positions of search matches & bookmarked entries ──
  const matchYRef = useRef<Map<string, number>>(new Map())

  const handleMatchLayout = useCallback((id: string, y: number): void => {
    matchYRef.current.set(id, y)
  }, [])

  useEffect(() => {
    if (!focusedSearchMatchId || !onScrollToMatch) return
    const y = matchYRef.current.get(focusedSearchMatchId)
    if (y !== undefined) onScrollToMatch(y)
  }, [focusedSearchMatchId, onScrollToMatch])

  // ── Scroll-to-entry: navigate to a specific entry (e.g. from bookmarks) ──
  useEffect(() => {
    if (!scrollToEntryId || !onScrollToEntry) return
    const y = matchYRef.current.get(scrollToEntryId)
    if (y !== undefined) onScrollToEntry(y)
  }, [scrollToEntryId, onScrollToEntry])

  return (
    <>
      {segments.map((seg, idx) => {
        if (seg.kind === 'date') {
          return (
            <View
              key={`date-${seg.label}-${idx}`}
              style={{ marginVertical: densityCfg.separatorGap }}
            >
              <DateSeparator label={seg.label} />
            </View>
          )
        }

        if (seg.kind === 'time_gap') {
          return (
            <View
              key={`gap-${seg.minutes}-${idx}`}
              style={{ marginVertical: densityCfg.separatorGap - 2 }}
            >
              <TimeGapSeparator minutes={seg.minutes} />
            </View>
          )
        }

        if (seg.kind === 'tools') {
          return (
            <View
              key={`tools-${idx}`}
              style={{ marginVertical: densityCfg.toolSegmentGap }}
            >
              <ToolSegment tools={seg.tools} />
            </View>
          )
        }

        const entry = seg.entry

        if (!entry.content) {
          return null
        }

        const isSearchMatch = searchMatchIds
          ? searchMatchIds.has(entry.id)
          : false
        const isFocusedMatch = focusedSearchMatchId === entry.id
        const isBookmarked = bookmarkedIds?.has(entry.id) ?? false

        switch (entry.type) {
          case 'user_message':
            return (
              <SearchMatchWrapper
                key={entry.id}
                entryId={entry.id}
                isMatch={isSearchMatch}
                isFocused={isFocusedMatch}
                trackLayout={isBookmarked}
                onMatchLayout={handleMatchLayout}
              >
                <UserMessageBubble
                  entry={entry}
                  onLongPress={onEntryLongPress}
                  isSelected={selectedEntryId === entry.id}
                  fontSize={fontSize}
                  density={density}
                  searchQuery={isSearchMatch ? searchQuery : undefined}
                  isBookmarked={isBookmarked}
                  onRetry={entry.isSendFailed ? onRetrySend : undefined}
                />
              </SearchMatchWrapper>
            )

          case 'assistant_text':
            return (
              <SearchMatchWrapper
                key={entry.id}
                entryId={entry.id}
                isMatch={isSearchMatch}
                isFocused={isFocusedMatch}
                trackLayout={isBookmarked}
                onMatchLayout={handleMatchLayout}
              >
                <AssistantTextEntry
                  entry={entry}
                  onLongPress={onEntryLongPress}
                  isSelected={selectedEntryId === entry.id}
                  fontSize={fontSize}
                  density={density}
                  isBookmarked={isBookmarked}
                />
              </SearchMatchWrapper>
            )

          case 'thinking':
            return (
              <SearchMatchWrapper
                key={entry.id}
                entryId={entry.id}
                isMatch={isSearchMatch}
                isFocused={isFocusedMatch}
                trackLayout={isBookmarked}
                onMatchLayout={handleMatchLayout}
              >
                <ThinkingEntry
                  entry={entry}
                  onLongPress={onEntryLongPress}
                  isSelected={selectedEntryId === entry.id}
                  searchQuery={isSearchMatch ? searchQuery : undefined}
                  isBookmarked={isBookmarked}
                />
              </SearchMatchWrapper>
            )

          case 'status':
            return (
              <SearchMatchWrapper
                key={entry.id}
                entryId={entry.id}
                isMatch={isSearchMatch}
                isFocused={isFocusedMatch}
                onMatchLayout={handleMatchLayout}
              >
                <StatusEntry
                  entry={entry}
                  searchQuery={isSearchMatch ? searchQuery : undefined}
                />
              </SearchMatchWrapper>
            )

          case 'error':
            return (
              <SearchMatchWrapper
                key={entry.id}
                entryId={entry.id}
                isMatch={isSearchMatch}
                isFocused={isFocusedMatch}
                onMatchLayout={handleMatchLayout}
              >
                <ErrorEntry
                  entry={entry}
                  onLongPress={onEntryLongPress}
                  isSelected={selectedEntryId === entry.id}
                  searchQuery={isSearchMatch ? searchQuery : undefined}
                  isBookmarked={bookmarkedIds?.has(entry.id)}
                />
              </SearchMatchWrapper>
            )

          default:
            return null
        }
      })}
    </>
  )
}

// ── Styles ───────────────────────────────────────────────────────────

const thinkingStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginVertical: 4,
    paddingHorizontal: 4,
    gap: 8
  },
  containerPressed: {
    opacity: 0.7
  },
  containerSelected: {
    borderRadius: BorderRadius.sm,
    backgroundColor: `${C.thinking}0D`
  },
  bar: {
    width: 3,
    minHeight: 20,
    borderRadius: 2,
    backgroundColor: C.thinking,
    opacity: 0.5,
    marginTop: 2
  },
  body: {
    flex: 1
  },
  // Static fallback keeps text clipped on the first frame before
  // onLayout fires and the animated maxHeight style kicks in.
  contentClipped: {
    maxHeight: THINKING_COLLAPSED_HEIGHT,
    overflow: 'hidden'
  },
  text: {
    fontSize: FontSize.md,
    fontStyle: 'italic',
    color: C.textMuted,
    lineHeight: 18
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2
  },
  expandButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 2,
    alignSelf: 'flex-start'
  },
  expandHint: {
    fontSize: FontSize.sm,
    color: C.accentDim,
    letterSpacing: 0.5
  },
  copiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
    backgroundColor: `${C.thinking}1A`
  },
  copiedText: {
    fontSize: 10,
    fontWeight: FontWeight.semibold,
    color: C.thinking,
    letterSpacing: 0.5
  },
  copyFailedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
    backgroundColor: 'rgba(239, 68, 68, 0.12)'
  },
  copyFailedText: {
    fontSize: 10,
    fontWeight: FontWeight.semibold,
    color: C.error,
    letterSpacing: 0.5
  }
})

const statusStyles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginVertical: Spacing.sm
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: BorderRadius.pill,
    backgroundColor: C.surfaceLight,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: C.border
  },
  text: {
    fontSize: FontSize.base,
    color: C.textMuted,
    letterSpacing: 0.2
  },
  copiedBadge: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
    backgroundColor: C.border
  },
  copiedText: {
    fontSize: 9,
    fontWeight: FontWeight.semibold as '600',
    color: C.textMuted,
    letterSpacing: 0.5
  },
  copyFailedBadge: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
    backgroundColor: 'rgba(239, 68, 68, 0.12)'
  },
  copyFailedText: {
    fontSize: 9,
    fontWeight: FontWeight.semibold as '600',
    color: C.error,
    letterSpacing: 0.5
  }
})

const errorStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginVertical: Spacing.sm,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: BorderRadius.sm,
    backgroundColor: C.errorDim,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: C.error,
    borderLeftWidth: 3
  },
  containerPressed: {
    opacity: 0.7
  },
  containerSelected: {
    borderWidth: 2,
    borderColor: C.error
  },
  text: {
    flex: 1,
    fontSize: FontSize.md,
    color: C.error,
    lineHeight: 18
  },
  copiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
    backgroundColor: `${C.error}1A`
  },
  copiedText: {
    fontSize: 10,
    fontWeight: FontWeight.semibold,
    color: C.error,
    letterSpacing: 0.5
  },
  copyFailedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
    backgroundColor: 'rgba(239, 68, 68, 0.12)'
  },
  copyFailedText: {
    fontSize: 10,
    fontWeight: FontWeight.semibold,
    color: C.error,
    letterSpacing: 0.5
  }
})

const dateSepStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: Spacing.lg,
    gap: Spacing.sm
  },
  line: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: C.border
  },
  label: {
    fontSize: FontSize.base,
    color: C.textMuted,
    letterSpacing: 0.4,
    fontWeight: '500'
  }
})

const timeGapStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing.md,
    gap: 4
  },
  dot: {
    width: 2,
    height: 2,
    borderRadius: 1,
    backgroundColor: C.textMuted,
    opacity: 0.5
  },
  label: {
    fontSize: FontSize.sm,
    color: C.textMuted,
    letterSpacing: 0.4,
    paddingHorizontal: 2
  }
})

// Inline search-match highlight applied to individual text segments.
const inlineHighlightStyles = StyleSheet.create({
  match: {
    backgroundColor: `${C.accent}40`,
    color: C.textPrimary,
    borderRadius: 2
  },
  matchError: {
    backgroundColor: `${C.error}30`,
    color: C.error,
    borderRadius: 2
  }
})
