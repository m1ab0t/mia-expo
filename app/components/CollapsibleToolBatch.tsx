/**
 * CollapsibleToolBatch — wraps a large consecutive run of tool executions in a
 * collapsible card that shows a compact summary header (count, type breakdown,
 * aggregate status & duration) and expands to reveal the individual tool cards.
 *
 * Extracted from TimelineRenderer.tsx to keep that file focused on layout and
 * entry-type dispatch rather than batch-rendering internals.
 */
import React, {
  useState,
  useCallback,
  useMemo,
  useEffect,
  type FC
} from 'react'
import {
  View,
  Text,
  Pressable,
  ActivityIndicator,
  StyleSheet
} from 'react-native'
import { AlertCircle, CheckCircle2, ChevronDown, Layers } from 'lucide-react-native'
import Reanimated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  FadeIn,
  FadeOut
} from 'react-native-reanimated'
import {
  C,
  FontSize,
  Spacing,
  BorderRadius,
  FontWeight
} from './Colors'
import { hapticLight } from './Utils'
import type { ToolExecution } from './Types'
import {
  CompactToolExecution,
  ToolExecutionGroup,
  groupConsecutiveTools,
  getToolColor
} from './CompactToolExecution'

// ── Minimum tool count to trigger the collapsible batch wrapper ──────────────

/**
 * Minimum tools in a segment to trigger the collapsible batch wrapper.
 * Below this, tools render individually as before.
 */
export const BATCH_COLLAPSE_THRESHOLD = 6

// ── Helper types ──────────────────────────────────────────────────────────────

type TypeCount = { type: string; count: number }

// ── Pure helper functions ─────────────────────────────────────────────────────

function buildTypeBreakdown(tools: ToolExecution[]): TypeCount[] {
  const counts = new Map<string, number>()
  for (const t of tools) {
    counts.set(t.type, (counts.get(t.type) || 0) + 1)
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([type, count]) => ({ type, count }))
}

function batchStatus(
  tools: ToolExecution[]
): 'running' | 'error' | 'completed' {
  if (tools.some((t) => t.status === 'running')) return 'running'
  if (tools.some((t) => t.status === 'error')) return 'error'
  return 'completed'
}

function batchDuration(tools: ToolExecution[]): string {
  let total = 0
  for (const t of tools) {
    if (t.status === 'running') return '…'
    const d = t.duration ?? (t.endTime ? t.endTime - t.startTime : 0)
    total += d
  }
  return `${(total / 1000).toFixed(1)}s`
}

/**
 * Semantic equality for tool lists.  `toToolExecution()` creates fresh
 * objects every render so default shallow comparison always fails.
 * Comparing id + status is sufficient: status is the only field that
 * changes over a tool's lifetime (running → completed/error).
 */
export function areToolListEqual(
  prev: { tools: ToolExecution[] },
  next: { tools: ToolExecution[] }
): boolean {
  const a = prev.tools
  const b = next.tools
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i].id !== b[i].id || a[i].status !== b[i].status) return false
  }
  return true
}

// ── ToolGroupList ─────────────────────────────────────────────────────────────

/**
 * Renders the individual tool groups inside a batch. Shared between
 * CollapsibleToolBatch expanded view and the normal ToolSegment.
 * Memoized to avoid re-renders during token streaming.
 */
export const ToolGroupList = React.memo<{ tools: ToolExecution[] }>(
  function ToolGroupList({ tools }) {
    const groups = groupConsecutiveTools(tools)
    return (
      <>
        {groups.map((group, i) =>
          group.tools.length === 1 ? (
            <CompactToolExecution
              key={group.tools[0].id}
              tool={group.tools[0]}
            />
          ) : (
            <ToolExecutionGroup
              key={`group-${group.type}-${i}`}
              type={group.type}
              tools={group.tools}
            />
          )
        )}
      </>
    )
  },
  areToolListEqual
)

// ── CollapsibleToolBatch ──────────────────────────────────────────────────────

/**
 * Wraps a large batch of consecutive tool executions in a collapsible card.
 * Shows a compact summary header (tool count, type breakdown, aggregate status
 * & duration) that expands to reveal the individual tool cards on tap.
 */
export const CollapsibleToolBatch: FC<{ tools: ToolExecution[] }> =
  React.memo(function CollapsibleToolBatch({ tools }) {
    const [collapsed, setCollapsed] = useState(true)
    const chevronProgress = useSharedValue(0)

    useEffect(() => {
      chevronProgress.value = withSpring(collapsed ? 0 : 1, {
        damping: 14,
        stiffness: 180
      })
    }, [collapsed, chevronProgress])

    const chevronStyle = useAnimatedStyle(() => ({
      transform: [{ rotate: `${chevronProgress.value * 180}deg` }]
    }))

    const breakdown = useMemo(() => buildTypeBreakdown(tools), [tools])
    const status = batchStatus(tools)
    const duration = batchDuration(tools)

    const handlePress = useCallback(() => {
      hapticLight()
      setCollapsed((prev) => !prev)
    }, [])

    return (
      <View style={batchStyles.wrapper}>
        <Pressable
          style={[
            batchStyles.header,
            status === 'error' && batchStyles.headerError
          ]}
          onPress={handlePress}
        >
          {/* Accent bar */}
          <View
            style={[
              batchStyles.accentBar,
              status === 'error' && batchStyles.accentBarError
            ]}
          />

          {/* Icon */}
          <View style={batchStyles.iconBox}>
            <Layers size={12} color={C.accent} strokeWidth={2} />
          </View>

          {/* Count + type breakdown */}
          <View style={batchStyles.content}>
            <Text style={batchStyles.title}>{tools.length} tools</Text>
            <View style={batchStyles.breakdownRow}>
              {breakdown.slice(0, 4).map(({ type, count }) => (
                <View key={type} style={batchStyles.pill}>
                  <Text
                    style={[batchStyles.pillText, { color: getToolColor(type) }]}
                  >
                    {count}× {type}
                  </Text>
                </View>
              ))}
              {breakdown.length > 4 && (
                <Text style={batchStyles.moreText}>+{breakdown.length - 4}</Text>
              )}
            </View>
          </View>

          {/* Status + duration + chevron */}
          <View style={batchStyles.rightCol}>
            {status === 'running' ? (
              <ActivityIndicator size={10} color={C.accent} />
            ) : status === 'error' ? (
              <AlertCircle size={12} color={C.error} strokeWidth={2} />
            ) : (
              <CheckCircle2 size={12} color={C.statusSuccess} strokeWidth={2} />
            )}
            <Text style={batchStyles.duration}>{duration}</Text>
            <Reanimated.View style={chevronStyle}>
              <ChevronDown size={13} color={C.textMuted} strokeWidth={2} />
            </Reanimated.View>
          </View>
        </Pressable>

        {!collapsed && (
          <Reanimated.View
            style={batchStyles.expanded}
            entering={FadeIn.duration(200)}
            exiting={FadeOut.duration(150)}
          >
            <ToolGroupList tools={tools} />
          </Reanimated.View>
        )}
      </View>
    )
  })

// ── ToolSegment ───────────────────────────────────────────────────────────────

/**
 * Renders a segment of consecutive tool executions. Uses CollapsibleToolBatch
 * when the count meets the threshold, otherwise renders tools individually.
 */
export const ToolSegment = React.memo<{ tools: ToolExecution[] }>(
  function ToolSegment({ tools }) {
    if (tools.length >= BATCH_COLLAPSE_THRESHOLD) {
      return (
        <View style={toolSegmentStyles.container}>
          <CollapsibleToolBatch tools={tools} />
        </View>
      )
    }

    return (
      <View style={toolSegmentStyles.container}>
        <ToolGroupList tools={tools} />
      </View>
    )
  },
  areToolListEqual
)

// ── Styles ────────────────────────────────────────────────────────────────────

const toolSegmentStyles = StyleSheet.create({
  container: {
    marginVertical: 2
  }
})

const batchStyles = StyleSheet.create({
  wrapper: {
    borderRadius: BorderRadius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: C.border,
    backgroundColor: C.surface,
    overflow: 'hidden'
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingRight: 10,
    gap: 8
  },
  headerError: {
    borderColor: `${C.error}38`
  },
  accentBar: {
    width: 3,
    alignSelf: 'stretch',
    backgroundColor: C.accent,
    borderTopLeftRadius: BorderRadius.sm,
    borderBottomLeftRadius: BorderRadius.sm
  },
  accentBarError: {
    backgroundColor: C.error
  },
  iconBox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    backgroundColor: `${C.accent}14`,
    alignItems: 'center',
    justifyContent: 'center'
  },
  content: {
    flex: 1,
    gap: 3
  },
  title: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: C.textPrimary,
    letterSpacing: 0.2
  },
  breakdownRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4
  },
  pill: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: BorderRadius.xs,
    backgroundColor: C.surfaceLight,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: C.border
  },
  pillText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.medium,
    letterSpacing: 0.3
  },
  moreText: {
    fontSize: FontSize.xs,
    color: C.textMuted,
    letterSpacing: 0.3
  },
  rightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5
  },
  duration: {
    fontSize: FontSize.sm,
    color: C.textMuted,
    fontWeight: FontWeight.medium,
    letterSpacing: 0.3
  },
  expanded: {
    paddingHorizontal: 6,
    paddingBottom: 6,
    gap: 2
  }
})
