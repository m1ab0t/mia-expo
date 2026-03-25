/**
 * ConversationHistoryTab
 *
 * Extracted from Sidebar.tsx — owns all state and logic for the "chats" tab:
 * multi-select mode, sort cycling, schedule/archive collapsible sections,
 * the FlatList of ConvRows, and empty/skeleton states.
 */

import React, {
  useState,
  useCallback,
  useEffect,
  useMemo,
  type FC
} from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Platform,
  Image
} from 'react-native'
import Reanimated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  Easing,
  FadeInDown,
  FadeOutUp,
  LinearTransition
} from 'react-native-reanimated'
import {
  Trash2,
  Clock,
  Archive,
  ChevronRight,
  ArrowDownAZ,
  ArrowUpNarrowWide,
  ArrowDownWideNarrow
} from 'lucide-react-native'
import { C, type ConversationLabelColor } from './Colors'
import { hapticLight, hapticWarning, getConvDateGroup } from './Utils'
import type { Conversation } from './Types'
import type { ConversationSortOrder } from '../hooks/useSettings'
import { useUIState } from '../hooks/useUIState'
import { ConvRow } from './ConvRow'
import { DeleteConfirmModal } from './DeleteConfirmModal'

// ── Discriminated union for FlatList items ────────────────────────────

type ConvListItem =
  | {
      kind: 'conv'
      conv: Conversation
      isPinned: boolean
      isArchived?: boolean
      isScheduled?: boolean
    }
  | { kind: 'group-header'; label: string }
  | { kind: 'pin-sep' }
  | { kind: 'schedule-header'; count: number }
  | { kind: 'archive-header'; count: number }

// ── Conversation row skeleton ─────────────────────────────────────────

const ConvRowSkeleton: FC = () => {
  const opacity = useSharedValue(0.35)

  useEffect(() => {
    opacity.value = withRepeat(withTiming(0.65, { duration: 700 }), -1, true)
  }, [opacity])

  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value }))

  return (
    <Reanimated.View style={[skeletonStyles.row, animStyle]}>
      <View style={skeletonStyles.titleBar} />
      <View style={skeletonStyles.metaBar} />
    </Reanimated.View>
  )
}

const skeletonStyles = StyleSheet.create({
  row: {
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 12,
    padding: 14,
    marginBottom: 6
  },
  titleBar: {
    height: 12,
    width: '72%',
    borderRadius: 4,
    backgroundColor: C.surfaceLight,
    marginBottom: 8
  },
  metaBar: {
    height: 10,
    width: '38%',
    borderRadius: 4,
    backgroundColor: C.surfaceLight
  }
})

// ── Props ─────────────────────────────────────────────────────────────

export type ConversationHistoryTabProps = {
  conversations: Conversation[]
  isLoadingConversations?: boolean
  currentConversationId: string | null
  onSelectConversation: (id: string) => void
  onDeleteMultipleConversations: (ids: string[]) => void
  /** Called when a row is long-pressed; parent handles opening the actions modal. */
  onLongPressConversation: (
    conv: Conversation,
    anchor: { x: number; y: number }
  ) => void
  pinnedConversationIds: string[]
  archivedConversationIds: string[]
  draftIds?: ReadonlySet<string>
  unreadIds?: ReadonlySet<string>
  messagePreviews?: Readonly<Record<string, { text: string; timestamp: number }>>
  conversationColorLabels?: Readonly<Record<string, string>>
  sortOrder?: ConversationSortOrder
  onChangeSortOrder?: (order: ConversationSortOrder) => void
  isOffline?: boolean
}

// ── Sort helpers ──────────────────────────────────────────────────────

const SORT_CYCLE: ConversationSortOrder[] = ['recent', 'alphabetical', 'oldest']
const SORT_LABELS: Record<ConversationSortOrder, string> = {
  recent: 'Recent',
  alphabetical: 'A–Z',
  oldest: 'Oldest'
}

// ── Component ─────────────────────────────────────────────────────────

export const ConversationHistoryTab: FC<ConversationHistoryTabProps> = ({
  conversations,
  isLoadingConversations = false,
  currentConversationId,
  onSelectConversation,
  onDeleteMultipleConversations,
  onLongPressConversation,
  pinnedConversationIds,
  archivedConversationIds,
  draftIds,
  unreadIds,
  messagePreviews,
  conversationColorLabels = {},
  sortOrder = 'recent',
  onChangeSortOrder,
  isOffline = false
}) => {
  const { isTyping } = useUIState()

  // Multi-select state
  const [multiSelectMode, setMultiSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [confirmDeleteSelected, setConfirmDeleteSelected] = useState(false)

  // ── Schedule section ─────────────────────────────────────────────
  const [scheduleExpanded, setScheduleExpanded] = useState(false)
  const scheduleChevronRotation = useSharedValue(0)

  useEffect(() => {
    scheduleChevronRotation.value = withTiming(scheduleExpanded ? 90 : 0, {
      duration: 220,
      easing: Easing.out(Easing.cubic)
    })
  }, [scheduleExpanded, scheduleChevronRotation])

  const scheduleChevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${scheduleChevronRotation.value}deg` }]
  }))

  // ── Archive section ──────────────────────────────────────────────
  const [archiveExpanded, setArchiveExpanded] = useState(false)
  const archiveChevronRotation = useSharedValue(0)

  useEffect(() => {
    archiveChevronRotation.value = withTiming(archiveExpanded ? 90 : 0, {
      duration: 220,
      easing: Easing.out(Easing.cubic)
    })
  }, [archiveExpanded, archiveChevronRotation])

  const archiveChevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${archiveChevronRotation.value}deg` }]
  }))

  // ── Flat list items: pinned + date-grouped unpinned + scheduled + archived ──
  const listItems = useMemo((): ConvListItem[] => {
    const items: ConvListItem[] = []
    const pinnedSet = new Set(pinnedConversationIds)
    const archivedSet = new Set(archivedConversationIds)

    const scheduledConversations = conversations
      .filter(
        (c) =>
          (c.source === 'scheduled' || c.id.startsWith('scheduler_')) &&
          !archivedSet.has(c.id)
      )
      .sort((a, b) => b.updatedAt - a.updatedAt)
    const scheduledIds = new Set(scheduledConversations.map((c) => c.id))

    const activeConversations = conversations.filter(
      (c) => !archivedSet.has(c.id) && !scheduledIds.has(c.id)
    )
    const archivedConversations = conversations
      .filter((c) => archivedSet.has(c.id))
      .sort((a, b) => b.updatedAt - a.updatedAt)

    const pinned = activeConversations
      .filter((c) => pinnedSet.has(c.id))
      .sort(
        (a, b) =>
          pinnedConversationIds.indexOf(a.id) -
          pinnedConversationIds.indexOf(b.id)
      )

    const unpinned = activeConversations
      .filter((c) => !pinnedSet.has(c.id))
      .sort((a, b) => {
        switch (sortOrder) {
          case 'alphabetical':
            return a.title.localeCompare(b.title, undefined, {
              sensitivity: 'base'
            })
          case 'oldest':
            return a.updatedAt - b.updatedAt
          case 'recent':
          default:
            return b.updatedAt - a.updatedAt
        }
      })

    for (const conv of pinned) {
      items.push({ kind: 'conv', conv, isPinned: true })
    }

    if (pinned.length > 0 && unpinned.length > 0) {
      items.push({ kind: 'pin-sep' })
    }

    if (sortOrder === 'alphabetical') {
      let currentLetter: string | null = null
      for (const conv of unpinned) {
        const letter = (conv.title[0] || '#').toUpperCase()
        const group = /[A-Z]/.test(letter) ? letter : '#'
        if (group !== currentLetter) {
          currentLetter = group
          items.push({ kind: 'group-header', label: group })
        }
        items.push({ kind: 'conv', conv, isPinned: false })
      }
    } else {
      let currentGroup: string | null = null
      for (const conv of unpinned) {
        const group = getConvDateGroup(new Date(conv.updatedAt))
        if (group !== currentGroup) {
          currentGroup = group
          items.push({ kind: 'group-header', label: group })
        }
        items.push({ kind: 'conv', conv, isPinned: false })
      }
    }

    if (scheduledConversations.length > 0) {
      items.push({ kind: 'schedule-header', count: scheduledConversations.length })
      if (scheduleExpanded) {
        for (const conv of scheduledConversations) {
          items.push({ kind: 'conv', conv, isPinned: false, isScheduled: true })
        }
      }
    }

    if (archivedConversations.length > 0) {
      items.push({ kind: 'archive-header', count: archivedConversations.length })
      if (archiveExpanded) {
        for (const conv of archivedConversations) {
          items.push({ kind: 'conv', conv, isPinned: false, isArchived: true })
        }
      }
    }

    return items
  }, [
    conversations,
    pinnedConversationIds,
    archivedConversationIds,
    scheduleExpanded,
    archiveExpanded,
    sortOrder,
    conversationColorLabels
  ])

  // ── Multi-select helpers ─────────────────────────────────────────
  const exitMultiSelect = useCallback((): void => {
    setMultiSelectMode(false)
    setSelectedIds(new Set())
    setConfirmDeleteSelected(false)
  }, [])

  const toggleSelection = useCallback(
    (id: string): void => {
      const newSet = new Set(selectedIds)
      if (newSet.has(id)) {
        newSet.delete(id)
      } else {
        newSet.add(id)
      }
      setSelectedIds(newSet)
    },
    [selectedIds]
  )

  const handleDeleteSelected = useCallback((): void => {
    if (selectedIds.size > 0) {
      onDeleteMultipleConversations(Array.from(selectedIds))
      exitMultiSelect()
    }
  }, [selectedIds, onDeleteMultipleConversations, exitMultiSelect])

  // ── Sort order cycle ─────────────────────────────────────────────
  const cycleSortOrder = useCallback((): void => {
    if (!onChangeSortOrder) return
    hapticLight()
    const idx = SORT_CYCLE.indexOf(sortOrder)
    const next = SORT_CYCLE[(idx + 1) % SORT_CYCLE.length]
    onChangeSortOrder(next)
  }, [sortOrder, onChangeSortOrder])

  // ── Item press handlers ──────────────────────────────────────────
  const handleItemPress = useCallback(
    (conv: Conversation): void => {
      hapticLight()
      if (multiSelectMode) {
        toggleSelection(conv.id)
      } else {
        onSelectConversation(conv.id)
      }
    },
    [multiSelectMode, toggleSelection, onSelectConversation]
  )

  const handleItemLongPress = useCallback(
    (conv: Conversation, anchor: { x: number; y: number }): void => {
      if (isOffline) return
      hapticLight()
      if (!multiSelectMode) {
        onLongPressConversation(conv, anchor)
      }
    },
    [multiSelectMode, isOffline, onLongPressConversation]
  )

  const convListKeyExtractor = useCallback(
    (item: ConvListItem): string =>
      item.kind === 'conv'
        ? item.conv.id
        : item.kind === 'group-header'
          ? `gh-${item.label}`
          : item.kind === 'archive-header'
            ? 'archive-header'
            : item.kind === 'schedule-header'
              ? 'schedule-header'
              : 'pin-sep',
    []
  )

  const renderConvListItem = useCallback(
    ({ item }: { item: ConvListItem }): React.ReactElement => {
      if (item.kind === 'pin-sep') {
        return <View style={styles.pinnedSeparator} />
      }

      if (item.kind === 'group-header') {
        return (
          <View style={styles.groupHeader}>
            <Text style={styles.groupHeaderText}>{item.label}</Text>
          </View>
        )
      }

      if (item.kind === 'schedule-header') {
        return (
          <TouchableOpacity
            style={styles.archiveHeader}
            onPress={() => {
              hapticLight()
              setScheduleExpanded((prev) => !prev)
            }}
            activeOpacity={0.7}
          >
            <View style={styles.archiveHeaderLeft}>
              <Clock size={14} color={C.textMuted} strokeWidth={2} />
              <Text style={styles.archiveHeaderText}>Scheduled</Text>
              <View style={styles.archiveCountBadge}>
                <Text style={styles.archiveCountText}>{item.count}</Text>
              </View>
            </View>
            <Reanimated.View style={scheduleChevronStyle}>
              <ChevronRight size={14} color={C.textMuted} strokeWidth={2} />
            </Reanimated.View>
          </TouchableOpacity>
        )
      }

      if (item.kind === 'archive-header') {
        return (
          <TouchableOpacity
            style={styles.archiveHeader}
            onPress={() => {
              hapticLight()
              setArchiveExpanded((prev) => !prev)
            }}
            activeOpacity={0.7}
          >
            <View style={styles.archiveHeaderLeft}>
              <Archive size={14} color={C.textMuted} strokeWidth={2} />
              <Text style={styles.archiveHeaderText}>Archived</Text>
              <View style={styles.archiveCountBadge}>
                <Text style={styles.archiveCountText}>{item.count}</Text>
              </View>
            </View>
            <Reanimated.View style={archiveChevronStyle}>
              <ChevronRight size={14} color={C.textMuted} strokeWidth={2} />
            </Reanimated.View>
          </TouchableOpacity>
        )
      }

      const { conv, isPinned, isArchived, isScheduled } = item
      const isActive = conv.id === currentConversationId
      const isSelected = selectedIds.has(conv.id)
      const hasDraft = Boolean(draftIds?.has(conv.id))
      const isUnread = Boolean(unreadIds?.has(conv.id))

      return (
        <ConvRow
          conv={conv}
          isPinned={isPinned}
          isActive={isActive}
          isSelected={isSelected}
          multiSelectMode={multiSelectMode}
          hasDraft={hasDraft}
          isUnread={isUnread}
          isArchived={isArchived}
          isScheduled={isScheduled}
          preview={messagePreviews?.[conv.id]?.text}
          colorLabel={
            (conversationColorLabels[conv.id] as
              | ConversationLabelColor
              | undefined) ?? null
          }
          isActiveTyping={isActive && isTyping}
          onPress={handleItemPress}
          onLongPress={handleItemLongPress}
        />
      )
    },
    [
      currentConversationId,
      selectedIds,
      multiSelectMode,
      draftIds,
      unreadIds,
      messagePreviews,
      conversationColorLabels,
      pinnedConversationIds,
      scheduleExpanded,
      archiveExpanded,
      isTyping,
      handleItemPress,
      handleItemLongPress
    ]
  )

  return (
    <View style={styles.container}>
      {/* History header: sort + multi-select entry */}
      <View style={styles.historyHeader}>
        <Text style={styles.historySectionLabel}>HISTORY</Text>
        <View style={styles.historyHeaderRight}>
          {!multiSelectMode && conversations.length > 1 && onChangeSortOrder && (
            <TouchableOpacity
              style={styles.sortButton}
              onPress={cycleSortOrder}
              activeOpacity={0.7}
              accessibilityLabel={`Sort by ${SORT_LABELS[sortOrder]}`}
              accessibilityHint='Cycle through sort options: Recent, A–Z, Oldest'
              accessibilityRole='button'
            >
              {sortOrder === 'alphabetical' ? (
                <ArrowDownAZ size={13} color={C.accent} strokeWidth={2} />
              ) : sortOrder === 'oldest' ? (
                <ArrowUpNarrowWide size={13} color={C.accent} strokeWidth={2} />
              ) : (
                <ArrowDownWideNarrow
                  size={13}
                  color={C.textMuted}
                  strokeWidth={2}
                />
              )}
              <Text
                style={[
                  styles.sortLabel,
                  sortOrder !== 'recent' && styles.sortLabelActive
                ]}
              >
                {SORT_LABELS[sortOrder]}
              </Text>
            </TouchableOpacity>
          )}
          {!multiSelectMode && conversations.length > 1 && (
            <TouchableOpacity
              onPress={() => {
                hapticLight()
                setMultiSelectMode(true)
              }}
              activeOpacity={0.7}
              accessibilityLabel='Select conversations'
              accessibilityRole='button'
            >
              <Text style={styles.selectText}>Select</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Multi-select action bar */}
      {multiSelectMode && (
        <Reanimated.View
          style={styles.multiSelectBar}
          entering={FadeInDown.duration(180)}
          exiting={FadeOutUp.duration(150)}
        >
          <TouchableOpacity
            onPress={() => {
              hapticLight()
              exitMultiSelect()
            }}
            activeOpacity={0.7}
            accessibilityLabel='Cancel selection'
            accessibilityRole='button'
          >
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.selectedCount}>{selectedIds.size} selected</Text>
          <TouchableOpacity
            style={[
              styles.deleteSelectedButton,
              selectedIds.size === 0 && styles.deleteSelectedDisabled
            ]}
            onPress={() => {
              if (selectedIds.size > 0) {
                hapticWarning()
                setConfirmDeleteSelected(true)
              }
            }}
            disabled={selectedIds.size === 0}
            activeOpacity={0.7}
            accessibilityLabel={`Delete ${selectedIds.size} selected conversation${selectedIds.size !== 1 ? 's' : ''}`}
            accessibilityRole='button'
          >
            <Trash2 size={16} color='#fff' strokeWidth={2} />
          </TouchableOpacity>
        </Reanimated.View>
      )}

      {/* Conversation list / empty state / skeleton */}
      <Reanimated.View layout={LinearTransition.duration(200)} style={styles.listWrap}>
        {conversations.length === 0 ? (
          isLoadingConversations ? (
            <View style={styles.skeletonList}>
              <ConvRowSkeleton />
              <ConvRowSkeleton />
              <ConvRowSkeleton />
            </View>
          ) : (
            <View style={styles.emptyWrap}>
              <Image
                source={require('../../assets/images/icon.png')}
                style={{ width: 36, height: 36, opacity: 0.4 }}
                resizeMode='contain'
              />
              <Text style={styles.emptyText}>No conversations yet</Text>
              <Text style={styles.emptyHint}>
                Type a message to start your first chat.
              </Text>
            </View>
          )
        ) : (
          <FlatList
            data={listItems}
            keyExtractor={convListKeyExtractor}
            renderItem={renderConvListItem}
            contentContainerStyle={styles.historyList}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps='handled'
            keyboardDismissMode='on-drag'
            initialNumToRender={15}
            maxToRenderPerBatch={10}
            windowSize={5}
            removeClippedSubviews={Platform.OS === 'android'}
          />
        )}
      </Reanimated.View>

      {/* Multi-select delete confirmation modal */}
      <DeleteConfirmModal
        visible={confirmDeleteSelected}
        message={`Delete ${selectedIds.size} conversation${selectedIds.size !== 1 ? 's' : ''}? This action cannot be undone.`}
        onConfirm={() => {
          setConfirmDeleteSelected(false)
          handleDeleteSelected()
        }}
        onCancel={() => setConfirmDeleteSelected(false)}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 12
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 8
  },
  historySectionLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: C.textMuted,
    letterSpacing: 1.5
  },
  historyHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 6,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  sortLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: C.textMuted,
    letterSpacing: 0.3
  },
  sortLabelActive: {
    color: C.accent
  },
  selectText: {
    fontSize: 13,
    fontWeight: '600',
    color: C.accent,
    letterSpacing: 0.2
  },
  multiSelectBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginBottom: 4
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: C.accent
  },
  selectedCount: {
    fontSize: 14,
    fontWeight: '600',
    color: C.textPrimary
  },
  deleteSelectedButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: C.error
  },
  deleteSelectedDisabled: {
    opacity: 0.4
  },
  listWrap: {
    flex: 1
  },
  historyList: {
    paddingHorizontal: 10,
    paddingBottom: 12
  },
  skeletonList: {
    paddingTop: 4
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 8
  },
  emptyText: {
    fontSize: 13,
    color: C.textMuted,
    letterSpacing: 0.3
  },
  emptyHint: {
    fontSize: 12,
    color: C.textMuted,
    opacity: 0.7,
    textAlign: 'center' as const,
    paddingHorizontal: 24
  },
  pinnedSeparator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: C.border,
    marginHorizontal: 10,
    marginTop: 4,
    marginBottom: 6,
    opacity: 0.8
  },
  groupHeader: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 4
  },
  groupHeaderText: {
    fontSize: 10,
    fontWeight: '700',
    color: C.textMuted,
    letterSpacing: 1.4,
    textTransform: 'uppercase'
  },
  archiveHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginHorizontal: 10,
    marginTop: 8,
    borderRadius: 10,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  archiveHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  archiveHeaderText: {
    fontSize: 13,
    fontWeight: '600',
    color: C.textSecondary,
    letterSpacing: 0.2
  },
  archiveCountBadge: {
    backgroundColor: C.bg,
    borderRadius: 8,
    minWidth: 20,
    height: 18,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: C.border
  },
  archiveCountText: {
    fontSize: 10,
    fontWeight: '700',
    color: C.textMuted
  }
})
