import React, {
  useState,
  useCallback,
  useEffect,
  useRef,
  useMemo,
  type FC
} from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  Modal,
  StyleSheet,
  Platform,
  StatusBar,
  RefreshControl,
  KeyboardAvoidingView
} from 'react-native'
import {
  Clock,
  Plus,
  X,
  AlertCircle,
  RotateCcw
} from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Reanimated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { C } from './Colors'
import { hapticLight, hapticWarning } from './Utils'
import type { ScheduledTask } from './Types'
import type RPC from 'bare-rpc'
import { RPC_MESSAGE } from '../../rpc-commands.mjs'
import { TaskCard, TaskCardSkeleton } from './scheduler/TaskCard'
import { EditTaskDialog } from './scheduler/EditTaskDialog'
import { CreateTaskForm } from './scheduler/CreateTaskForm'

// ── Props ─────────────────────────────────────────────────────────────

type SchedulerModalProps = {
  visible: boolean
  onClose: () => void
  tasks: ScheduledTask[]
  workletRPC: RPC | null
}

// ── RPC helper ────────────────────────────────────────────────────────

function sendSchedulerMessage(
  workletRPC: RPC | null,
  payload: Record<string, unknown>
): void {
  if (!workletRPC) return
  const req = workletRPC.request(RPC_MESSAGE)
  req.send(JSON.stringify(payload))
}

// ── Main Modal ────────────────────────────────────────────────────────

/** ms before we give up waiting for a scheduler_list_request response */
const TASK_LOAD_TIMEOUT_MS = 8000

export const SchedulerModal: FC<SchedulerModalProps> = ({
  visible,
  onClose,
  tasks,
  workletRPC
}) => {
  const insets = useSafeAreaInsets()
  const [showCreate, setShowCreate] = useState(false)
  const [isCreating, setIsCreating] = useState(false)
  const [editingTask, setEditingTask] = useState<ScheduledTask | null>(null)
  const [isLoadingTasks, setIsLoadingTasks] = useState(false)
  const [isTimedOut, setIsTimedOut] = useState(false)
  const loadTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [pendingToggles, setPendingToggles] = useState<Record<string, boolean>>(
    {}
  )

  // Clear loading state (and any pending timeout) once the task list response arrives.
  // Also clear any optimistic toggles that have now been confirmed by the daemon.
  useEffect(() => {
    if (isLoadingTasks) {
      if (loadTimeoutRef.current !== null) {
        clearTimeout(loadTimeoutRef.current)
        loadTimeoutRef.current = null
      }
      setIsLoadingTasks(false)
      setIsTimedOut(false)
    }
    setPendingToggles({})
  }, [tasks])

  // Clean up timeout on unmount
  useEffect(() => {
    return () => {
      if (loadTimeoutRef.current !== null) {
        clearTimeout(loadTimeoutRef.current)
      }
    }
  }, [])

  const safePaddingTop =
    Platform.OS === 'android'
      ? Math.max(insets.top, StatusBar.currentHeight || 0)
      : insets.top

  const handleToggle = useCallback(
    (id: string) => {
      const task = tasks.find((t) => t.id === id)
      if (task) {
        setPendingToggles((prev) => ({ ...prev, [id]: !task.enabled }))
      }
      sendSchedulerMessage(workletRPC, { type: 'scheduler_toggle', id })
    },
    [workletRPC, tasks]
  )

  const handleDelete = useCallback(
    (id: string) => {
      sendSchedulerMessage(workletRPC, { type: 'scheduler_delete', id })
    },
    [workletRPC]
  )

  const handleRun = useCallback(
    (id: string) => {
      sendSchedulerMessage(workletRPC, { type: 'scheduler_run', id })
    },
    [workletRPC]
  )

  const handleEdit = useCallback(
    (
      id: string,
      name: string,
      taskPrompt: string,
      cronExpression: string,
      timeoutMs?: number
    ) => {
      sendSchedulerMessage(workletRPC, {
        type: 'scheduler_update',
        id,
        name,
        taskPrompt,
        cronExpression,
        ...(timeoutMs !== undefined && { timeoutMs })
      })
      setEditingTask(null)
    },
    [workletRPC]
  )

  const handleCreate = useCallback(
    (
      name: string,
      cronExpression: string,
      taskPrompt: string,
      timeoutMs?: number
    ) => {
      setIsCreating(true)
      sendSchedulerMessage(workletRPC, {
        type: 'scheduler_create',
        name,
        cronExpression,
        taskPrompt,
        ...(timeoutMs !== undefined && { timeoutMs })
      })
      // Reset form after a short delay (response will update task list)
      setTimeout(() => {
        setIsCreating(false)
        setShowCreate(false)
      }, 800)
    },
    [workletRPC]
  )

  // Request task list when modal opens
  const handleOpen = useCallback(() => {
    // Clear any previous timeout before starting a new request
    if (loadTimeoutRef.current !== null) {
      clearTimeout(loadTimeoutRef.current)
    }

    if (workletRPC) {
      sendSchedulerMessage(workletRPC, { type: 'scheduler_list_request' })
      setIsLoadingTasks(true)
      setIsTimedOut(false)

      // If the daemon doesn't respond in time, drop the skeleton and show
      // a timeout state so the user can retry instead of staring at loaders
      loadTimeoutRef.current = setTimeout(() => {
        loadTimeoutRef.current = null
        setIsLoadingTasks(false)
        setIsTimedOut(true)
        hapticWarning()
      }, TASK_LOAD_TIMEOUT_MS)
    }
    setShowCreate(false)
    setIsCreating(false)
  }, [workletRPC])

  const displayTasks = useMemo(
    () =>
      Object.keys(pendingToggles).length === 0
        ? tasks
        : tasks.map((t) =>
            t.id in pendingToggles ? { ...t, enabled: pendingToggles[t.id] } : t
          ),
    [tasks, pendingToggles]
  )

  const renderTask = useCallback(
    ({ item }: { item: ScheduledTask }) => (
      <TaskCard
        task={item}
        onToggle={handleToggle}
        onDelete={handleDelete}
        onRun={handleRun}
        onEditPress={setEditingTask}
      />
    ),
    [handleToggle, handleDelete, handleRun]
  )

  return (
    <>
      <EditTaskDialog
        task={editingTask}
        onSave={handleEdit}
        onCancel={() => setEditingTask(null)}
      />
      <Modal
        visible={visible}
        animationType={Platform.OS === 'android' ? 'fade' : 'slide'}
        presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : undefined}
        transparent={Platform.OS === 'android'}
        onRequestClose={() => {
          hapticLight()
          onClose()
        }}
        onShow={handleOpen}
      >
        <KeyboardAvoidingView
          style={[
            styles.root,
            { paddingTop: safePaddingTop, paddingBottom: 10 }
          ]}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Clock size={18} color={C.accent} strokeWidth={2} />
              <Text style={styles.headerTitle}>Scheduled Tasks</Text>
              {tasks.length > 0 && (
                <View style={styles.countBadge}>
                  <Text style={styles.countBadgeText}>{tasks.length}</Text>
                </View>
              )}
            </View>
            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => {
                hapticLight()
                onClose()
              }}
              activeOpacity={0.7}
            >
              <X size={20} color={C.textSecondary} strokeWidth={2} />
            </TouchableOpacity>
          </View>

          {/* Content */}
          {showCreate ? (
            <Reanimated.View
              entering={FadeIn.duration(150)}
              exiting={FadeOut.duration(100)}
              style={styles.contentFlex}
            >
              <CreateTaskForm
                onSubmit={handleCreate}
                onCancel={() => setShowCreate(false)}
                isLoading={isCreating}
              />
            </Reanimated.View>
          ) : (
            <>
              {isLoadingTasks ? (
                <Reanimated.View
                  entering={FadeIn.duration(150)}
                  exiting={FadeOut.duration(100)}
                  style={styles.taskList}
                >
                  <TaskCardSkeleton />
                  <TaskCardSkeleton />
                  <TaskCardSkeleton />
                </Reanimated.View>
              ) : isTimedOut ? (
                <Reanimated.View
                  entering={FadeIn.duration(150)}
                  exiting={FadeOut.duration(100)}
                  style={styles.emptyState}
                >
                  <AlertCircle size={36} color={C.warning} strokeWidth={1.5} />
                  <Text style={styles.emptyTitle}>No response from daemon</Text>
                  <Text style={styles.emptySubtitle}>
                    Check that Mia is running and connected.
                  </Text>
                  <TouchableOpacity
                    style={styles.retryButton}
                    onPress={() => {
                      hapticLight()
                      handleOpen()
                    }}
                    activeOpacity={0.7}
                  >
                    <RotateCcw size={14} color={C.accent} strokeWidth={2.5} />
                    <Text style={styles.retryButtonText}>Retry</Text>
                  </TouchableOpacity>
                </Reanimated.View>
              ) : tasks.length === 0 ? (
                <Reanimated.View
                  entering={FadeIn.duration(150)}
                  exiting={FadeOut.duration(100)}
                  style={styles.emptyState}
                >
                  <Clock size={36} color={C.textMuted} strokeWidth={1.5} />
                  <Text style={styles.emptyTitle}>No scheduled tasks</Text>
                  <Text style={styles.emptySubtitle}>
                    Create tasks to let Mia work autonomously on a schedule.
                  </Text>
                </Reanimated.View>
              ) : (
                <Reanimated.View
                  entering={FadeIn.duration(150)}
                  exiting={FadeOut.duration(100)}
                  style={styles.contentFlex}
                >
                  <FlatList
                    data={displayTasks}
                    keyExtractor={(item) => item.id}
                    renderItem={renderTask}
                    contentContainerStyle={styles.taskList}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps='handled'
                    refreshControl={
                      <RefreshControl
                        refreshing={isLoadingTasks}
                        onRefresh={handleOpen}
                        tintColor={C.textMuted}
                      />
                    }
                  />
                </Reanimated.View>
              )}

              {/* Create button */}
              <View
                style={[
                  styles.footer,
                  { paddingBottom: Math.max(insets.bottom, 20) }
                ]}
              >
                <TouchableOpacity
                  style={styles.createTaskButton}
                  onPress={() => {
                    hapticLight()
                    setShowCreate(true)
                  }}
                  activeOpacity={0.7}
                >
                  <Plus size={16} color={C.bg} strokeWidth={2.5} />
                  <Text style={styles.createTaskButtonText}>Create Task</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </KeyboardAvoidingView>
      </Modal>
    </>
  )
}

// ── Styles ────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: C.bg
  },
  contentFlex: {
    flex: 1
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: C.border
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: C.textPrimary,
    letterSpacing: 0.2
  },
  countBadge: {
    backgroundColor: C.surfaceLight,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: C.border
  },
  countBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: C.textMuted
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center'
  },

  // Task list
  taskList: {
    padding: 16,
    paddingBottom: 8
  },

  // Empty state
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    gap: 12
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: C.textSecondary,
    letterSpacing: 0.2
  },
  emptySubtitle: {
    fontSize: 13,
    color: C.textMuted,
    textAlign: 'center',
    lineHeight: 20
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  retryButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: C.accent
  },

  // Footer
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: C.border
  },
  createTaskButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: C.accent,
    borderRadius: 12,
    paddingVertical: 14
  },
  createTaskButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: C.bg,
    letterSpacing: 0.2
  },

})
