import React, { useMemo, useState, useCallback } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
  ActivityIndicator
} from 'react-native'
import Reanimated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { useChevronAnimation } from '../hooks/useChevronAnimation'
import {
  ChevronDown,
  CheckCircle2,
  AlertCircle,
  Check
} from 'lucide-react-native'
import { C } from './Colors'
import { hapticLight } from './Utils'
import type { ToolExecution } from './Types'
import { parseTodos } from './TodoToolExecution'
import { getToolDetails } from './tool-details'
import {
  parseToolInput,
  parseXMLToolResult,
  getToolColor,
  getToolSummary,
  ToolIconBox
} from './tool-utils'
import { getToolMetrics, ToolMetricBadges } from './tool-metrics'
import { useCopyFeedback } from '../hooks/useCopyFeedback'

// ── Helpers ──────────────────────────────────────────────────────────
// basename, parseToolInput, parseXMLToolResult re-exported from tool-utils
export { basename, parseToolInput, parseXMLToolResult } from './tool-utils'

/**
 * Extract the most useful copyable text from a tool execution.
 * Prioritises output (toolResult) but falls back to input for tools
 * where the input is the interesting part (edit diffs, write content).
 */
function getCopyableContent(tool: ToolExecution): string | null {
  const input = parseToolInput(tool.toolInput)

  switch (tool.type) {
    case 'bash': {
      const cmd = tool.command || (input?.command as string) || ''
      const out = tool.toolResult || ''
      if (cmd && out) return `$ ${cmd}\n${out}`
      return out || cmd || null
    }
    case 'read': {
      const xmlResult = tool.toolResult
        ? parseXMLToolResult(tool.toolResult)
        : null
      return xmlResult?.content ?? tool.toolResult ?? null
    }
    case 'write':
      return (input?.content as string) || tool.toolResult || null
    case 'edit':
    case 'multiedit': {
      // For edits, the diff/patch is the most useful copyable content
      const oldStr =
        (input?.old_string as string) ?? (input?.oldString as string) ?? ''
      const newStr =
        (input?.new_string as string) ?? (input?.newString as string) ?? ''
      if (oldStr || newStr) {
        const parts: string[] = []
        if (oldStr) parts.push(`- ${oldStr}`)
        if (newStr) parts.push(`+ ${newStr}`)
        return parts.join('\n')
      }
      return tool.toolResult || tool.toolInput || null
    }
    case 'glob':
    case 'grep':
    case 'ls':
      return tool.toolResult || null
    case 'webfetch': {
      // Prefer the fetched content; fall back to the URL so the user always
      // gets something meaningful rather than raw JSON toolInput.
      if (tool.toolResult) return tool.toolResult
      return (input?.url as string) || null
    }
    case 'websearch': {
      // Prefer the search result body; fall back to the query string.
      if (tool.toolResult) return tool.toolResult
      return (input?.query as string) || null
    }
    case 'todowrite': {
      const todos = parseTodos(tool.toolInput)
      if (todos.length === 0) return tool.toolInput || null
      return todos
        .map((t) => {
          const mark =
            t.status === 'completed'
              ? '✓'
              : t.status === 'in_progress'
                ? '▶'
                : '○'
          return `${mark} ${t.content}`
        })
        .join('\n')
    }
    default:
      return tool.toolResult || tool.toolInput || null
  }
}

// getToolColor, getToolIcon, ToolIconBox, getToolSummary live in tool-utils
export { getToolColor, getToolIcon, getToolSummary } from './tool-utils'

function getToolLabel(type: string): string {
  switch (type) {
    case 'bash':
      return 'Bash'
    case 'read':
      return 'Read'
    case 'write':
      return 'Write'
    case 'edit':
      return 'Edit'
    case 'multiedit':
      return 'MultiEdit'
    case 'glob':
      return 'Glob'
    case 'grep':
      return 'Grep'
    case 'ls':
      return 'LS'
    case 'todowrite':
      return 'Tasks'
    case 'webfetch':
      return 'Fetch'
    case 'websearch':
      return 'Search'
    case 'task':
      return 'Agent'
    case 'notebookedit':
      return 'Notebook'
    default:
      return type.charAt(0).toUpperCase() + type.slice(1)
  }
}

/**
 * Lightweight check for whether a tool type has expandable content,
 * WITHOUT building any JSX.  Used to show/hide the chevron and decide
 * whether to mount the lazy ToolExpandedContent component.
 */
function toolHasExpandedContent(tool: ToolExecution): boolean {
  switch (tool.type) {
    case 'bash':
    case 'read':
    case 'write':
    case 'edit':
    case 'multiedit':
    case 'webfetch':
    case 'websearch':
    case 'task':
    case 'notebookedit':
      return true
    case 'glob':
    case 'grep':
    case 'ls':
      return !!tool.toolResult
    case 'todowrite':
      return parseTodos(tool.toolInput).length > 0
    default:
      return !!(tool.toolInput || tool.toolResult)
  }
}

function formatDuration(tool: ToolExecution): string {
  if (tool.duration) return `${(tool.duration / 1000).toFixed(2)}s`
  if (tool.endTime)
    return `${((tool.endTime - tool.startTime) / 1000).toFixed(2)}s`
  return 'Running...'
}


function getAggregateStatus(
  tools: ToolExecution[]
): 'running' | 'error' | 'completed' {
  if (tools.some((t) => t.status === 'running')) return 'running'
  if (tools.some((t) => t.status === 'error')) return 'error'
  return 'completed'
}

function getAggregateDuration(tools: ToolExecution[]): string {
  let total = 0
  let anyRunning = false
  for (const t of tools) {
    if (t.status === 'running') {
      anyRunning = true
      break
    }
    const d = t.duration ?? (t.endTime ? t.endTime - t.startTime : 0)
    total += d
  }
  if (anyRunning) return 'Running...'
  return `${(total / 1000).toFixed(2)}s`
}

function StatusIcon({
  status,
  color
}: {
  status: 'running' | 'completed' | 'error'
  color?: string
}) {
  switch (status) {
    case 'completed':
      return <CheckCircle2 size={13} color={C.success} strokeWidth={2.5} />
    case 'error':
      return <AlertCircle size={13} color={C.error} strokeWidth={2.5} />
    case 'running':
      return <ActivityIndicator size={10} color={color ?? C.accent} />
    default:
      return null
  }
}

// ── Grouping logic ───────────────────────────────────────────────────

export type ToolGroup = { type: string; tools: ToolExecution[] }

export function groupConsecutiveTools(tools: ToolExecution[]): ToolGroup[] {
  if (tools.length === 0) return []
  const groups: ToolGroup[] = []
  let current: ToolGroup = { type: tools[0].type, tools: [tools[0]] }
  for (let i = 1; i < tools.length; i++) {
    if (tools[i].type === current.type) {
      current.tools.push(tools[i])
    } else {
      groups.push(current)
      current = { type: tools[i].type, tools: [tools[i]] }
    }
  }
  groups.push(current)
  return groups
}

// ── Memoization comparators ──────────────────────────────────────────
// `toToolExecution()` creates fresh objects every render, so default
// shallow comparison always fails.  Comparing id + status is sufficient:
// status is the only field that changes over a tool's lifetime
// (running → completed/error).

function areToolPropsEqual(
  prev: { tool: ToolExecution },
  next: { tool: ToolExecution }
): boolean {
  return prev.tool.id === next.tool.id && prev.tool.status === next.tool.status
}

function areGroupPropsEqual(
  prev: { type: string; tools: ToolExecution[] },
  next: { type: string; tools: ToolExecution[] }
): boolean {
  if (prev.type !== next.type) return false
  const a = prev.tools
  const b = next.tools
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i].id !== b[i].id || a[i].status !== b[i].status) return false
  }
  return true
}

/**
 * Lazy expanded content — only builds the heavy JSX (DiffBlock,
 * FileTreeView, GrepResultView, SyntaxCodeBlock, etc.) when the
 * tool card is actually expanded.  This avoids creating and throwing
 * away JSX for every collapsed card on every streaming tick.
 */
const ToolExpandedContent: React.FC<{ tool: ToolExecution }> = ({ tool }) => {
  const { expandedContent } = getToolDetails(tool)
  return <>{expandedContent}</>
}

// ── Single tool pill ──────────────────────────────────────────────────
// Expanded content is outside the TouchableOpacity so inner buttons
// (copy, expand) don't bubble up and toggle collapse.

export const CompactToolExecution = React.memo<{ tool: ToolExecution }>(
  function CompactToolExecution({ tool }) {
    // TodoWrite cards start expanded — the list IS the content
    const [expanded, setExpanded] = useState(() => tool.type === 'todowrite')
    const { copied, copyFailed, handleLongPress: handleCopyLongPress } = useCopyFeedback()
    const { chevronStyle } = useChevronAnimation(expanded)

    const summaryLine = getToolSummary(tool)
    const hasExpandedContent = toolHasExpandedContent(tool)
    const toolColor = getToolColor(tool.type)
    const barColor = tool.status === 'error' ? C.error : toolColor
    const cardBorderColor =
      tool.status === 'running'
        ? `${toolColor}38`
        : tool.status === 'error'
          ? `${C.error}38`
          : C.border

    const metrics = useMemo(() => getToolMetrics(tool), [tool])

    const handleLongPress = useCallback(() => {
      handleCopyLongPress(() => getCopyableContent(tool))
    }, [tool, handleCopyLongPress])

    return (
      <View style={[styles.card, { borderColor: cardBorderColor }]}>
        <View style={styles.cardRow}>
          {/* Coloured left bar */}
          <View style={[styles.accentBar, { backgroundColor: barColor }]} />

          {/* Main content */}
          <View style={styles.cardContent}>
            <TouchableOpacity
              style={styles.header}
              onPress={() => {
                if (hasExpandedContent) {
                  hapticLight()
                  setExpanded(!expanded)
                }
              }}
              onLongPress={handleLongPress}
              delayLongPress={500}
              activeOpacity={hasExpandedContent ? 0.65 : 1}
              accessibilityLabel={`${getToolLabel(tool.type)}: ${summaryLine}`}
              accessibilityHint='Long press to copy output'
            >
              {/* Icon in tinted box */}
              <ToolIconBox type={tool.type} />

              {/* Type label + summary stacked */}
              <View style={styles.labelWrap}>
                <Text style={[styles.typeLabel, { color: toolColor }]}>
                  {getToolLabel(tool.type).toUpperCase()}
                </Text>
                <Text style={styles.summaryText} numberOfLines={1}>
                  {summaryLine}
                </Text>
              </View>

              {/* Metric badges (diff stats, line counts, exit codes) */}
              <ToolMetricBadges metrics={metrics} />

              {/* Right: duration + status + chevron + copied/failed badge */}
              <View style={styles.rightCol}>
                {copied ? (
                  <View style={styles.copiedBadge}>
                    <Check size={9} color={C.statusSuccess} strokeWidth={2.5} />
                    <Text style={styles.copiedText}>Copied</Text>
                  </View>
                ) : copyFailed ? (
                  <View style={styles.failedBadge}>
                    <AlertCircle size={9} color={C.error} strokeWidth={2.5} />
                    <Text style={styles.failedText}>{copyFailed}</Text>
                  </View>
                ) : (
                  <>
                    <StatusIcon status={tool.status} color={toolColor} />
                    <Text style={styles.duration}>
                      {tool.status === 'running' ? '…' : formatDuration(tool)}
                    </Text>
                  </>
                )}
                {hasExpandedContent && (
                  <Reanimated.View style={chevronStyle}>
                    <ChevronDown
                      size={13}
                      color={C.textMuted}
                      strokeWidth={2}
                    />
                  </Reanimated.View>
                )}
              </View>
            </TouchableOpacity>

            {expanded && (
              <Reanimated.View
                entering={FadeIn.duration(200)}
                exiting={FadeOut.duration(150)}
              >
                <ToolExpandedContent tool={tool} />
              </Reanimated.View>
            )}
          </View>
        </View>
      </View>
    )
  },
  areToolPropsEqual
)

// ── Grouped tool pill ────────────────────────────────────────────────

export const ToolExecutionGroup = React.memo<{
  type: string
  tools: ToolExecution[]
}>(function ToolExecutionGroup({ type, tools }) {
  const [expanded, setExpanded] = useState(false)
  const { chevronStyle } = useChevronAnimation(expanded)

  const status = getAggregateStatus(tools)
  const totalDuration = getAggregateDuration(tools)
  const toolColor = getToolColor(type)
  const barColor = status === 'error' ? C.error : toolColor
  const cardBorderColor =
    status === 'running'
      ? `${toolColor}38`
      : status === 'error'
        ? `${C.error}38`
        : C.border

  return (
    <View style={[styles.card, { borderColor: cardBorderColor }]}>
      <View style={styles.cardRow}>
        {/* Coloured left bar */}
        <View style={[styles.accentBar, { backgroundColor: barColor }]} />

        <View style={styles.cardContent}>
          <TouchableOpacity
            style={styles.header}
            onPress={() => {
              hapticLight()
              setExpanded(!expanded)
            }}
            activeOpacity={0.65}
          >
            <ToolIconBox type={type} />

            <View style={styles.labelWrap}>
              <Text style={[styles.typeLabel, { color: toolColor }]}>
                {getToolLabel(type).toUpperCase()}
              </Text>
              <View style={styles.groupCountRow}>
                <View
                  style={[styles.countBadge, { borderColor: `${toolColor}30` }]}
                >
                  <Text style={[styles.countText, { color: toolColor }]}>
                    ×{tools.length}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.rightCol}>
              <StatusIcon status={status} color={toolColor} />
              <Text style={styles.duration}>
                {status === 'running' ? '…' : totalDuration}
              </Text>
              <Reanimated.View style={chevronStyle}>
                <ChevronDown size={13} color={C.textMuted} strokeWidth={2} />
              </Reanimated.View>
            </View>
          </TouchableOpacity>

          {expanded && (
            <Reanimated.View
              entering={FadeIn.duration(200)}
              exiting={FadeOut.duration(150)}
            >
              <ScrollView
                style={styles.groupScroll}
                nestedScrollEnabled
                showsVerticalScrollIndicator={false}
              >
                {tools.map((tool) => (
                  <GroupedToolItem key={tool.id} tool={tool} />
                ))}
              </ScrollView>
            </Reanimated.View>
          )}
        </View>
      </View>
    </View>
  )
}, areGroupPropsEqual)

// ── Individual item inside a group ───────────────────────────────────

const GroupedToolItem = React.memo<{ tool: ToolExecution }>(
  function GroupedToolItem({ tool }) {
    const [expanded, setExpanded] = useState(false)
    const { copied, copyFailed, handleLongPress: handleCopyLongPress } = useCopyFeedback()
    const { chevronStyle } = useChevronAnimation(expanded)

    const hasExpandedContent = toolHasExpandedContent(tool)
    const toolColor = getToolColor(tool.type)
    const metrics = useMemo(() => getToolMetrics(tool), [tool])

    const handleLongPress = useCallback(() => {
      handleCopyLongPress(() => getCopyableContent(tool))
    }, [tool, handleCopyLongPress])

    return (
      <View style={styles.groupItem}>
        <TouchableOpacity
          style={styles.groupItemHeader}
          onPress={() => {
            if (hasExpandedContent) {
              hapticLight()
              setExpanded(!expanded)
            }
          }}
          onLongPress={handleLongPress}
          delayLongPress={500}
          activeOpacity={hasExpandedContent ? 0.65 : 1}
          accessibilityLabel={`${getToolLabel(tool.type)}: ${getToolSummary(tool)}`}
          accessibilityHint='Long press to copy output'
        >
          {copied ? (
            <View style={styles.copiedBadge}>
              <Check size={9} color={C.statusSuccess} strokeWidth={2.5} />
              <Text style={styles.copiedText}>Copied</Text>
            </View>
          ) : copyFailed ? (
            <View style={styles.failedBadge}>
              <AlertCircle size={9} color={C.error} strokeWidth={2.5} />
              <Text style={styles.failedText}>{copyFailed}</Text>
            </View>
          ) : (
            <StatusIcon status={tool.status} color={toolColor} />
          )}
          <Text style={styles.groupItemSummary} numberOfLines={1}>
            {getToolSummary(tool)}
          </Text>
          <ToolMetricBadges metrics={metrics} />
          <View style={{ flex: 1 }} />
          <Text style={styles.groupItemDuration}>
            {tool.status === 'running' ? '…' : formatDuration(tool)}
          </Text>
          {hasExpandedContent && (
            <Reanimated.View style={chevronStyle}>
              <ChevronDown size={11} color={C.textMuted} strokeWidth={2} />
            </Reanimated.View>
          )}
        </TouchableOpacity>

        {expanded && (
          <Reanimated.View
            entering={FadeIn.duration(200)}
            exiting={FadeOut.duration(150)}
          >
            <ToolExpandedContent tool={tool} />
          </Reanimated.View>
        )}
      </View>
    )
  },
  areToolPropsEqual
)

// ── Styles ───────────────────────────────────────────────────────────

const MONO = Platform.OS === 'ios' ? 'Menlo' : 'monospace'

const styles = StyleSheet.create({
  // ── Card shell ──────────────────────────────────────────────────────
  card: {
    borderRadius: 7,
    borderWidth: 1,
    borderColor: C.border,
    overflow: 'hidden',
    marginTop: 5,
    backgroundColor: C.surfaceLight
  },
  cardRow: {
    flexDirection: 'row'
  },
  accentBar: {
    width: 3
  },
  cardContent: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 10
  },

  // ── Header row ──────────────────────────────────────────────────────
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },

  // ── Icon box ────────────────────────────────────────────────────────
  iconBox: {
    width: 24,
    height: 24,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },

  // ── Label + summary ─────────────────────────────────────────────────
  labelWrap: {
    flex: 1,
    gap: 2,
    overflow: 'hidden'
  },
  typeLabel: {
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 0.9,
    fontFamily: MONO
  },
  summaryText: {
    fontSize: 12,
    color: C.textSecondary,
    fontFamily: MONO,
    flexShrink: 1
  },

  // ── Right column (status + duration + chevron) ───────────────────────
  rightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0
  },
  duration: {
    fontSize: 10,
    color: C.textMuted,
    fontFamily: MONO,
    fontWeight: '500'
  },

  // ── Group-specific ───────────────────────────────────────────────────
  groupCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4
  },
  countBadge: {
    backgroundColor: C.bg,
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderWidth: 1,
    borderColor: C.border
  },
  countText: {
    fontSize: 10,
    fontWeight: '700',
    color: C.textMuted,
    fontFamily: MONO
  },

  // ── Group expanded list ──────────────────────────────────────────────
  groupScroll: {
    marginTop: 8,
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border,
    maxHeight: 320
  },
  groupItem: {
    paddingVertical: 7,
    paddingHorizontal: 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border
  },
  groupItemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  groupItemSummary: {
    fontSize: 12,
    color: C.textSecondary,
    fontFamily: MONO,
    flexShrink: 1
  },
  groupItemDuration: {
    fontSize: 10,
    color: C.textMuted,
    fontFamily: MONO,
    fontWeight: '500'
  },

  // ── Long-press copied feedback ──────────────────────────────────────
  copiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: `${C.statusSuccess}18`
  },
  copiedText: {
    fontSize: 9,
    fontWeight: '600',
    color: C.statusSuccess,
    fontFamily: MONO,
    letterSpacing: 0.3
  },

  // ── Long-press copy failure feedback ─────────────────────────────────
  failedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: `${C.error}18`
  },
  failedText: {
    fontSize: 9,
    fontWeight: '600',
    color: C.error,
    fontFamily: MONO,
    letterSpacing: 0.3
  }
})

