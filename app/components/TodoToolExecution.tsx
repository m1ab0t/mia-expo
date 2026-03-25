import React, { useEffect, useRef } from 'react'
import { View, Text, Animated, StyleSheet, Platform } from 'react-native'
import Reanimated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  cancelAnimation,
  Easing
} from 'react-native-reanimated'
import { CheckCircle2, Circle } from 'lucide-react-native'
import { C, FontSize, BorderRadius } from './Colors'

// ── Types ────────────────────────────────────────────────────────────

export type TodoStatus = 'pending' | 'in_progress' | 'completed'

export interface TodoItem {
  content: string
  activeForm?: string
  status: TodoStatus
}

// ── Parsing ──────────────────────────────────────────────────────────

export function parseTodos(toolInput?: string): TodoItem[] {
  if (!toolInput) return []
  try {
    const parsed = JSON.parse(toolInput)
    if (!Array.isArray(parsed?.todos)) return []
    return parsed.todos.filter(
      (t: unknown): t is TodoItem =>
        typeof (t as TodoItem)?.content === 'string' &&
        typeof (t as TodoItem)?.status === 'string'
    )
  } catch {
    return []
  }
}

export function getTodoProgress(todos: TodoItem[]): {
  completed: number
  total: number
} {
  return {
    completed: todos.filter((t) => t.status === 'completed').length,
    total: todos.length
  }
}

// ── Animated icons ───────────────────────────────────────────────────

/** Static yellow indicator for in_progress items — no spinning */
const YellowDot: React.FC = () => <View style={s.yellowIndicator} />

/** Soft pulsing dot shown in the footer while a task is running */
const PulsingDot: React.FC = () => {
  const opacity = useSharedValue(0.5)

  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 700, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.3, { duration: 700, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    )
    return () => {
      cancelAnimation(opacity)
    }
  }, [])

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }))

  return <Reanimated.View style={[s.dot, animatedStyle]} />
}

// ── Progress bar ─────────────────────────────────────────────────────

const ProgressBar: React.FC<{ pct: number }> = ({ pct }) => {
  const widthAnim = useRef(new Animated.Value(Math.min(pct, 100))).current

  useEffect(() => {
    Animated.timing(widthAnim, {
      toValue: Math.min(pct, 100),
      duration: 300,
      useNativeDriver: false
    }).start()
  }, [pct, widthAnim])

  return (
    <View style={s.trackWrap}>
      <Animated.View
        style={[
          s.trackFill,
          {
            width: widthAnim.interpolate({
              inputRange: [0, 100],
              outputRange: ['0%', '100%']
            })
          }
        ]}
      />
    </View>
  )
}

// ── Single todo row ──────────────────────────────────────────────────

const TodoItemRow: React.FC<{
  todo: TodoItem
  isLast: boolean
  isToolComplete?: boolean
}> = ({ todo, isLast, isToolComplete = false }) => {
  // If the tool has finished, any item stuck in_progress should show as completed
  const effectiveStatus: TodoStatus =
    isToolComplete && todo.status === 'in_progress' ? 'completed' : todo.status

  const isCompleted = effectiveStatus === 'completed'
  const isInProgress = effectiveStatus === 'in_progress'
  const displayText =
    isInProgress && todo.activeForm ? todo.activeForm : todo.content

  return (
    <View style={[s.item, !isLast && s.itemBorder]}>
      {/* Status icon */}
      <View style={s.iconCol}>
        {isCompleted ? (
          <CheckCircle2 size={13} color={C.success} strokeWidth={2} />
        ) : isInProgress ? (
          <YellowDot />
        ) : (
          <Circle size={13} color={C.textMuted} strokeWidth={1.5} />
        )}
      </View>

      {/* Label */}
      <Text
        style={[
          s.label,
          isCompleted && s.labelDone,
          isInProgress && s.labelActive
        ]}
        numberOfLines={2}
      >
        {displayText}
      </Text>

      {/* Completed badge */}
      {isCompleted && (
        <View style={s.doneBadge}>
          <Text style={s.doneBadgeText}>done</Text>
        </View>
      )}
    </View>
  )
}

// ── Main exported component ──────────────────────────────────────────

export interface TodoListContentProps {
  todos: TodoItem[]
  /** Pass true once the tool_result has arrived — normalises any in_progress items to completed */
  isToolComplete?: boolean
}

export const TodoListContent: React.FC<TodoListContentProps> = ({
  todos,
  isToolComplete = false
}) => {
  if (todos.length === 0) return null

  // Compute progress using effective (normalised) statuses
  const effectiveTodos = isToolComplete
    ? todos.map((t) =>
        t.status === 'in_progress'
          ? { ...t, status: 'completed' as TodoStatus }
          : t
      )
    : todos
  const { completed, total } = getTodoProgress(effectiveTodos)
  const pct = total > 0 ? (completed / total) * 100 : 0
  const hasInProgress = effectiveTodos.some((t) => t.status === 'in_progress')

  return (
    <View style={s.container}>
      {/* Progress bar + fraction */}
      <View style={s.progressRow}>
        <ProgressBar pct={pct} />
        <Text style={s.fraction}>
          {completed}/{total}
        </Text>
      </View>

      {/* Todo list */}
      <View style={s.list}>
        {todos.map((todo, i) => (
          <TodoItemRow
            key={i}
            todo={todo}
            isLast={i === todos.length - 1}
            isToolComplete={isToolComplete}
          />
        ))}
      </View>

      {/* Running footer */}
      {hasInProgress && (
        <View style={s.footer}>
          <PulsingDot />
          <Text style={s.footerText}>Working…</Text>
        </View>
      )}

      {/* All done footer */}
      {!hasInProgress && completed === total && total > 0 && (
        <View style={s.footer}>
          <CheckCircle2 size={10} color={C.success} strokeWidth={2} />
          <Text style={[s.footerText, { color: C.success }]}>All done</Text>
        </View>
      )}
    </View>
  )
}

// ── Styles ───────────────────────────────────────────────────────────

const s = StyleSheet.create({
  // Wrapper (sits below the compact header in the expandedContent slot)
  container: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: C.border,
    gap: 6
  },

  // Progress row
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  trackWrap: {
    flex: 1,
    height: 2,
    backgroundColor: C.border,
    borderRadius: 1,
    overflow: 'hidden'
  },
  trackFill: {
    height: '100%',
    backgroundColor: C.success,
    borderRadius: 1
  },
  fraction: {
    fontSize: FontSize.xs,
    color: C.textMuted,
    fontWeight: '500',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    minWidth: 28,
    textAlign: 'right'
  },

  // List
  list: {
    borderRadius: BorderRadius.sm,
    overflow: 'hidden'
  },

  // Item row
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingVertical: 7,
    paddingHorizontal: 2
  },
  itemBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border
  },

  iconCol: {
    width: 14,
    marginTop: 1,
    alignItems: 'center'
  },

  label: {
    flex: 1,
    fontSize: FontSize.base,
    lineHeight: 18,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    color: C.textSecondary // explicit pending colour
  },
  labelDone: {
    color: C.textMuted,
    textDecorationLine: 'line-through'
  },
  labelActive: {
    color: C.textPrimary,
    fontWeight: '500'
  },

  doneBadge: {
    backgroundColor: `${C.success}18`,
    borderRadius: BorderRadius.xs,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: `${C.success}40`,
    alignSelf: 'flex-start',
    marginTop: 1
  },
  doneBadgeText: {
    fontSize: FontSize.xs,
    color: C.success,
    fontWeight: '500',
    letterSpacing: 0.3
  },

  // Footer
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingTop: 2
  },
  footerText: {
    fontSize: FontSize.xs,
    color: C.textMuted,
    fontStyle: 'italic'
  },

  // Pulsing dot (footer "Working…" indicator)
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: C.warning
  },

  // Static yellow dot for in_progress todo items
  yellowIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: C.warning,
    marginTop: 2
  }
})
