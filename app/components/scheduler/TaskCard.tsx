import React, { useState, useEffect, useRef, type FC } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Switch,
  Platform
} from 'react-native'
import Reanimated, {
  FadeIn,
  FadeOut,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat
} from 'react-native-reanimated'
import { Clock, Trash2, Play, Check, Pencil } from 'lucide-react-native'
import { C } from '../Colors'
import { hapticLight, hapticMedium, hapticSuccess } from '../Utils'
import type { ScheduledTask } from '../Types'
import {
  describeCron,
  formatRelativeTime,
  formatNextRunTime
} from './cron-utils'

// ── Task Card ─────────────────────────────────────────────────────────

export type TaskCardProps = {
  task: ScheduledTask
  onToggle: (id: string) => void
  onDelete: (id: string) => void
  onRun: (id: string) => void
  onEditPress: (task: ScheduledTask) => void
}

const RUN_FEEDBACK_DURATION = 1500 as const

export const TaskCard: FC<TaskCardProps> = ({
  task,
  onToggle,
  onDelete,
  onRun,
  onEditPress
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [isRunning, setIsRunning] = useState(false)
  const runFeedbackRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Clean up any pending feedback timer on unmount
  useEffect(() => {
    return () => {
      if (runFeedbackRef.current) clearTimeout(runFeedbackRef.current)
    }
  }, [])

  const timeoutLabel =
    task.timeoutMs !== undefined
      ? `${Math.round(task.timeoutMs / 60000)}m timeout`
      : null

  return (
    <View style={[styles.taskCard, !task.enabled && styles.taskCardDisabled]}>
      {/* Header row */}
      <View style={styles.taskHeader}>
        <View style={styles.taskTitleRow}>
          <Clock
            size={14}
            color={task.enabled ? C.accent : C.textMuted}
            strokeWidth={2}
          />
          <Text
            style={[styles.taskName, !task.enabled && styles.taskNameDisabled]}
            numberOfLines={1}
          >
            {task.name}
          </Text>
        </View>
        <Switch
          value={task.enabled}
          onValueChange={() => {
            hapticLight()
            onToggle(task.id)
          }}
          trackColor={{ false: C.surfaceLight, true: C.accentDim }}
          thumbColor={task.enabled ? C.accent : C.textMuted}
          ios_backgroundColor={C.surfaceLight}
          style={styles.taskSwitch}
        />
      </View>

      {/* Schedule */}
      <Text style={styles.taskSchedule}>
        {describeCron(task.cronExpression)}
      </Text>
      <Text style={styles.taskCron}>{task.cronExpression}</Text>

      {/* Task preview */}
      <Text style={styles.taskPrompt} numberOfLines={2}>
        {task.task}
      </Text>

      {/* Per-task config badges */}
      {timeoutLabel && (
        <View style={styles.taskBadges}>
          <View style={styles.taskBadge}>
            <Text style={styles.taskBadgeText}>{timeoutLabel}</Text>
          </View>
        </View>
      )}

      {/* Stats row */}
      <View style={styles.taskStats}>
        <View style={styles.taskStat}>
          <Text style={styles.taskStatLabel}>LAST RUN</Text>
          <Text style={styles.taskStatValue}>
            {formatRelativeTime(task.lastRun)}
          </Text>
        </View>
        <View style={styles.taskStat}>
          <Text style={styles.taskStatLabel}>RUN COUNT</Text>
          <Text style={styles.taskStatValue}>{task.runCount}</Text>
        </View>
        {(task.nextRunMs || task.nextRun) && (
          <View style={styles.taskStat}>
            <Text style={styles.taskStatLabel}>NEXT RUN</Text>
            <Text style={styles.taskStatValue}>
              {formatNextRunTime(task.nextRunMs, task.nextRun)}
            </Text>
          </View>
        )}
      </View>

      {/* Actions */}
      <View style={styles.taskActions}>
        <TouchableOpacity
          style={[
            styles.taskRunButton,
            isRunning && styles.taskRunButtonDispatched
          ]}
          onPress={() => {
            if (isRunning) return
            hapticSuccess()
            onRun(task.id)
            setIsRunning(true)
            if (runFeedbackRef.current) clearTimeout(runFeedbackRef.current)
            runFeedbackRef.current = setTimeout(
              () => setIsRunning(false),
              RUN_FEEDBACK_DURATION
            )
          }}
          activeOpacity={0.7}
          disabled={isRunning}
        >
          {isRunning ? (
            <>
              <Check size={13} color={C.statusSuccess} strokeWidth={2.5} />
              <Text style={[styles.taskRunText, styles.taskRunTextDispatched]}>
                Dispatched
              </Text>
            </>
          ) : (
            <>
              <Play
                size={13}
                color={C.accent}
                strokeWidth={2}
                fill={C.accent}
              />
              <Text style={styles.taskRunText}>Run now</Text>
            </>
          )}
        </TouchableOpacity>

        <View style={styles.taskSecondaryActions}>
          <TouchableOpacity
            style={styles.taskEditButton}
            onPress={() => {
              hapticLight()
              onEditPress(task)
            }}
            activeOpacity={0.7}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            accessibilityLabel={`Edit task: ${task.name}`}
            accessibilityRole='button'
          >
            <Pencil size={14} color={C.textSecondary} strokeWidth={2} />
          </TouchableOpacity>

          {confirmDelete ? (
            <Reanimated.View
              entering={FadeIn.duration(150)}
              exiting={FadeOut.duration(100)}
              style={styles.deleteConfirmRow}
            >
              <TouchableOpacity
                style={styles.deleteConfirmCancel}
                onPress={() => {
                  hapticLight()
                  setConfirmDelete(false)
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.deleteConfirmCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.deleteConfirmButton}
                onPress={() => {
                  hapticMedium()
                  onDelete(task.id)
                  setConfirmDelete(false)
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.deleteConfirmButtonText}>
                  Confirm delete
                </Text>
              </TouchableOpacity>
            </Reanimated.View>
          ) : (
            <Reanimated.View
              entering={FadeIn.duration(150)}
              exiting={FadeOut.duration(100)}
            >
              <TouchableOpacity
                style={styles.taskDeleteButton}
                onPress={() => {
                  hapticLight()
                  setConfirmDelete(true)
                }}
                activeOpacity={0.7}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                accessibilityLabel={`Delete task: ${task.name}`}
                accessibilityRole='button'
              >
                <Trash2 size={14} color={C.error} strokeWidth={2} />
              </TouchableOpacity>
            </Reanimated.View>
          )}
        </View>
      </View>
    </View>
  )
}

// ── Task Card Skeleton ────────────────────────────────────────────────

export const TaskCardSkeleton: FC = () => {
  const opacity = useSharedValue(0.3)

  useEffect(() => {
    opacity.value = withRepeat(withTiming(0.65, { duration: 800 }), -1, true)
  }, [opacity])

  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value }))

  return (
    <Reanimated.View style={[styles.taskCard, animStyle]}>
      <View style={styles.skeletonHeader}>
        <View style={styles.skeletonTitle} />
        <View style={styles.skeletonToggle} />
      </View>
      <View style={styles.skeletonSchedule} />
      <View style={styles.skeletonLine} />
      <View style={[styles.skeletonLine, { width: '55%', marginBottom: 0 }]} />
    </Reanimated.View>
  )
}

// ── Styles ────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  taskCard: {
    backgroundColor: C.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    padding: 16,
    marginBottom: 12
  },
  taskCardDisabled: {
    opacity: 0.6
  },
  taskHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8
  },
  taskTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    marginRight: 8
  },
  taskName: {
    fontSize: 15,
    fontWeight: '700',
    color: C.textPrimary,
    flex: 1,
    letterSpacing: 0.1
  },
  taskNameDisabled: {
    color: C.textSecondary
  },
  taskSwitch: {
    transform: [{ scaleX: 0.85 }, { scaleY: 0.85 }]
  },
  taskSchedule: {
    fontSize: 12,
    fontWeight: '600',
    color: C.accent,
    marginBottom: 2,
    letterSpacing: 0.3
  },
  taskCron: {
    fontSize: 10,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    color: C.textMuted,
    marginBottom: 10,
    letterSpacing: 0.5
  },
  taskPrompt: {
    fontSize: 12,
    color: C.textSecondary,
    lineHeight: 18,
    marginBottom: 8
  },
  taskBadges: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 10
  },
  taskBadge: {
    backgroundColor: C.surfaceLight,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: C.border
  },
  taskBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: C.textMuted,
    letterSpacing: 0.3
  },
  taskStats: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border
  },
  taskStat: {
    flex: 1
  },
  taskStatLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: C.textMuted,
    letterSpacing: 1.2,
    marginBottom: 2
  },
  taskStatValue: {
    fontSize: 12,
    fontWeight: '600',
    color: C.textSecondary
  },
  taskActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  taskSecondaryActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  taskEditButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  taskRunButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: C.accentGlow,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: C.accentGlow2
  },
  taskRunButtonDispatched: {
    backgroundColor: C.statusSuccess + '18',
    borderColor: C.statusSuccess + '44'
  },
  taskRunText: {
    fontSize: 12,
    fontWeight: '600',
    color: C.accent
  },
  taskRunTextDispatched: {
    color: C.statusSuccess
  },
  taskDeleteButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: C.errorDim,
    alignItems: 'center',
    justifyContent: 'center'
  },
  deleteConfirmRow: {
    flexDirection: 'row',
    gap: 8
  },
  deleteConfirmCancel: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  deleteConfirmCancelText: {
    fontSize: 12,
    fontWeight: '600',
    color: C.textSecondary
  },
  deleteConfirmButton: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: C.error
  },
  deleteConfirmButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff'
  },

  // Skeleton
  skeletonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12
  },
  skeletonTitle: {
    height: 14,
    width: '55%',
    backgroundColor: C.border,
    borderRadius: 6
  },
  skeletonToggle: {
    height: 22,
    width: 42,
    backgroundColor: C.border,
    borderRadius: 11
  },
  skeletonSchedule: {
    height: 11,
    width: '38%',
    backgroundColor: C.border,
    borderRadius: 5,
    marginBottom: 10
  },
  skeletonLine: {
    height: 11,
    width: '80%',
    backgroundColor: C.border,
    borderRadius: 5,
    marginBottom: 6
  }
})
