/**
 * SuggestionsSheet
 *
 * Full-screen modal for managing AI-generated task suggestions.
 * Two tabs — Active and Completed — with a drill-down detail view
 * per suggestion showing full description and action buttons
 * (start, dismiss, delete).
 *
 * Opened from the sidebar via the sparkles button.
 */

import React, {
  useCallback,
  useEffect,
  useState,
  useMemo,
  type FC
} from 'react'
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  ScrollView
} from 'react-native'
import Reanimated, {
  FadeIn,
  FadeOut,
  SlideInRight,
  SlideOutRight
} from 'react-native-reanimated'
import {
  X,
  ArrowLeft,
  Sparkles,
  Play,
  XCircle,
  Trash2,
  RefreshCw,
  CheckCircle2,
  ChevronRight,
  Clock,
  RotateCcw
} from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  C,
  FontSize,
  FontWeight,
  BorderRadius,
  Spacing,
  MonoFont
} from './Colors'
import { hapticLight, hapticWarning, useRelativeTime } from './Utils'
import type { Suggestion } from './Types'

// ── Types ─────────────────────────────────────────────────────────────

interface SuggestionsSheetProps {
  visible: boolean
  suggestions: Suggestion[]
  isGenerating: boolean
  onClose: () => void
  onDismiss: (suggestion: Suggestion) => void
  onStartTask: (suggestion: Suggestion) => void
  onDelete: (suggestion: Suggestion) => void
  onRestore: (suggestion: Suggestion) => void
  onRegenerate: () => void
  onRequestFullStore: () => void
  onClearHistory: () => void
  fullStore: SuggestionsFullStore | null
}

export interface SuggestionsFullStore {
  active: Suggestion[]
  dismissed: Suggestion[]
  completed: Suggestion[]
}

type TabId = 'new' | 'dismissed' | 'done'
type SuggestionSource = 'active' | 'dismissed' | 'completed'

// ── Tab Bar ───────────────────────────────────────────────────────────

const TabBar: FC<{
  activeTab: TabId
  onChangeTab: (tab: TabId) => void
  newCount: number
  dismissedCount: number
  doneCount: number
}> = React.memo(
  ({ activeTab, onChangeTab, newCount, dismissedCount, doneCount }) => {
    const tabs: { id: TabId; label: string; count: number }[] = [
      { id: 'new', label: 'New', count: newCount },
      { id: 'dismissed', label: 'Dismissed', count: dismissedCount },
      { id: 'done', label: 'Done', count: doneCount }
    ]

    return (
      <View style={s.tabBar}>
        {tabs.map(({ id, label, count }) => {
          const selected = activeTab === id
          return (
            <TouchableOpacity
              key={id}
              style={[s.tab, selected && s.tabSelected]}
              onPress={() => {
                hapticLight()
                onChangeTab(id)
              }}
              activeOpacity={0.7}
            >
              <Text style={[s.tabLabel, selected && s.tabLabelSelected]}>
                {label}
              </Text>
              {count > 0 && (
                <View style={[s.tabBadge, selected && s.tabBadgeSelected]}>
                  <Text
                    style={[s.tabBadgeText, selected && s.tabBadgeTextSelected]}
                  >
                    {count}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          )
        })}
      </View>
    )
  }
)

// ── Suggestion Card ───────────────────────────────────────────────────

const SuggestionCard: FC<{
  item: Suggestion
  isActive: boolean
  isCompleted?: boolean
  onPress: (s: Suggestion) => void
}> = React.memo(({ item, isActive, isCompleted, onPress }) => {
  const timeStr = useRelativeTime(new Date(item.createdAt))

  return (
    <TouchableOpacity
      style={s.card}
      onPress={() => {
        hapticLight()
        onPress(item)
      }}
      activeOpacity={0.6}
    >
      <View
        style={[
          s.cardIcon,
          isActive && s.cardIconActive,
          isCompleted && s.cardIconCompleted
        ]}
      >
        {isCompleted ? (
          <CheckCircle2 size={14} color={C.success} strokeWidth={2} />
        ) : isActive ? (
          <Sparkles size={14} color={C.accent} strokeWidth={2} />
        ) : (
          <XCircle size={14} color={C.textMuted} strokeWidth={2} />
        )}
      </View>

      <View style={s.cardBody}>
        <Text
          style={[s.cardName, !isActive && s.cardNameMuted]}
          numberOfLines={1}
        >
          {item.name}
        </Text>
        <Text
          style={[s.cardDesc, !isActive && s.cardDescMuted]}
          numberOfLines={2}
        >
          {item.description}
        </Text>
        <View style={s.cardMeta}>
          <Clock size={10} color={C.textMuted} strokeWidth={2} />
          <Text style={s.cardTime}>{timeStr}</Text>
        </View>
      </View>

      <ChevronRight
        size={16}
        color={C.textMuted}
        strokeWidth={2}
        style={s.cardChevron}
      />
    </TouchableOpacity>
  )
})

// ── Detail View ───────────────────────────────────────────────────────

const DetailView: FC<{
  suggestion: Suggestion
  source: SuggestionSource
  onBack: () => void
  onStart: (s: Suggestion) => void
  onDismiss: (s: Suggestion) => void
  onDelete: (s: Suggestion) => void
  onRestore: (s: Suggestion) => void
}> = ({
  suggestion,
  source,
  onBack,
  onStart,
  onDismiss,
  onDelete,
  onRestore
}) => {
  const insets = useSafeAreaInsets()
  const isActive = source === 'active'
  const isCompleted = source === 'completed'
  const timeStr = useRelativeTime(new Date(suggestion.createdAt))

  return (
    <View style={s.detailRoot}>
      {/* Header */}
      <View style={[s.detailHeader, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity
          style={s.iconBtn}
          onPress={() => {
            hapticLight()
            onBack()
          }}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <ArrowLeft size={20} color={C.textSecondary} strokeWidth={2} />
        </TouchableOpacity>
        <Text style={s.detailHeaderTitle}>Suggestion</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        style={s.detailScroll}
        contentContainerStyle={[
          s.detailScrollContent,
          { paddingBottom: insets.bottom + 32 }
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Status + time */}
        <View style={s.detailStatusRow}>
          <View
            style={[
              s.statusPill,
              isActive && s.statusPillActive,
              isCompleted && s.statusPillCompleted
            ]}
          >
            {isCompleted ? (
              <CheckCircle2 size={11} color={C.success} strokeWidth={2} />
            ) : isActive ? (
              <Sparkles size={11} color={C.accent} strokeWidth={2} />
            ) : (
              <XCircle size={11} color={C.textMuted} strokeWidth={2} />
            )}
            <Text
              style={[
                s.statusPillText,
                isActive && s.statusPillTextActive,
                isCompleted && s.statusPillTextCompleted
              ]}
            >
              {isCompleted ? 'Completed' : isActive ? 'Active' : 'Dismissed'}
            </Text>
          </View>
          <Text style={s.detailTimeText}>{timeStr}</Text>
        </View>

        {/* Task name */}
        <Text style={s.detailName}>{suggestion.name}</Text>

        {/* Description card */}
        <View style={s.descBox}>
          <Text style={s.descLabel}>Description</Text>
          <Text style={s.descText}>{suggestion.description}</Text>
        </View>

        {/* Primary actions (active only) */}
        {isActive && (
          <View style={s.primaryActions}>
            <TouchableOpacity
              style={s.actionDismiss}
              onPress={() => {
                hapticLight()
                onDismiss(suggestion)
                onBack()
              }}
              activeOpacity={0.7}
            >
              <XCircle size={16} color={C.textSecondary} strokeWidth={2} />
              <Text style={s.actionDismissText}>Dismiss</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={s.actionStart}
              onPress={() => {
                hapticLight()
                onStart(suggestion)
              }}
              activeOpacity={0.7}
            >
              <Play size={14} color={C.bg} strokeWidth={2} fill={C.bg} />
              <Text style={s.actionStartText}>Start Task</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Restore (dismissed only) */}
        {source === 'dismissed' && (
          <TouchableOpacity
            style={s.restoreRow}
            onPress={() => {
              hapticLight()
              onRestore(suggestion)
              onBack()
            }}
            activeOpacity={0.7}
          >
            <RotateCcw size={14} color={C.accent} strokeWidth={2} />
            <Text style={s.restoreText}>Restore to active</Text>
          </TouchableOpacity>
        )}

        {/* Divider */}
        <View style={s.divider} />

        {/* Delete */}
        <TouchableOpacity
          style={s.deleteRow}
          onPress={() => {
            hapticWarning()
            onDelete(suggestion)
            onBack()
          }}
          activeOpacity={0.7}
        >
          <Trash2 size={14} color={C.error} strokeWidth={2} />
          <Text style={s.deleteText}>Delete permanently</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  )
}

// ── Empty States ──────────────────────────────────────────────────────

const EmptyActive: FC<{
  isGenerating: boolean
  onRegenerate: () => void
}> = ({ isGenerating, onRegenerate }) => (
  <View style={s.emptyWrap}>
    <View style={s.emptyIconRing}>
      <Sparkles size={28} color={C.textMuted} strokeWidth={1.5} />
    </View>
    <Text style={s.emptyTitle}>No active suggestions</Text>
    <Text style={s.emptyHint}>
      Generate AI-powered task suggestions{'\n'}for your projects.
    </Text>
    <TouchableOpacity
      style={s.generateBtn}
      onPress={() => {
        hapticLight()
        onRegenerate()
      }}
      disabled={isGenerating}
      activeOpacity={0.7}
    >
      {isGenerating ? (
        <ActivityIndicator size='small' color={C.accent} />
      ) : (
        <>
          <RefreshCw size={14} color={C.accent} strokeWidth={2} />
          <Text style={s.generateBtnText}>Generate suggestions</Text>
        </>
      )}
    </TouchableOpacity>
  </View>
)

const EmptyDismissed: FC = () => (
  <View style={s.emptyWrap}>
    <View style={s.emptyIconRing}>
      <CheckCircle2 size={28} color={C.textMuted} strokeWidth={1.5} />
    </View>
    <Text style={s.emptyTitle}>No history yet</Text>
    <Text style={s.emptyHint}>
      Completed and dismissed suggestions{'\n'}will appear here.
    </Text>
  </View>
)

// ── Main Component ────────────────────────────────────────────────────

export const SuggestionsSheet: FC<SuggestionsSheetProps> = ({
  visible,
  suggestions,
  isGenerating,
  onClose,
  onDismiss,
  onStartTask,
  onDelete,
  onRestore,
  onRegenerate,
  onRequestFullStore,
  onClearHistory,
  fullStore
}) => {
  const insets = useSafeAreaInsets()
  const [activeTab, setActiveTab] = useState<TabId>('new')
  const [selected, setSelected] = useState<{
    item: Suggestion
    source: SuggestionSource
  } | null>(null)

  // Fetch full store on open, reset view state
  useEffect(() => {
    if (visible) {
      onRequestFullStore()
      setActiveTab('new')
      setSelected(null)
    }
  }, [visible])

  // ── Derived data ────────────────────────────────────────────────────

  const dismissedItems = useMemo(
    () =>
      [...(fullStore?.dismissed ?? [])].sort(
        (a, b) => b.createdAt - a.createdAt
      ),
    [fullStore]
  )

  const doneItems = useMemo(
    () =>
      [...(fullStore?.completed ?? [])].sort(
        (a, b) => b.createdAt - a.createdAt
      ),
    [fullStore]
  )

  // ── Callbacks ───────────────────────────────────────────────────────

  const handleClose = useCallback((): void => {
    hapticLight()
    onClose()
  }, [onClose])

  const handleRegenerate = useCallback((): void => {
    hapticLight()
    onRegenerate()
  }, [onRegenerate])

  const handleClearHistory = useCallback((): void => {
    hapticWarning()
    onClearHistory()
  }, [onClearHistory])

  const handleCardPress = useCallback(
    (item: Suggestion, source: SuggestionSource): void => {
      setSelected({ item, source })
    },
    []
  )

  const handleBack = useCallback((): void => {
    hapticLight()
    setSelected(null)
  }, [])

  const handleDelete = useCallback(
    (suggestion: Suggestion): void => {
      onDelete(suggestion)
      setSelected(null)
    },
    [onDelete]
  )

  const handleRestore = useCallback(
    (suggestion: Suggestion): void => {
      onRestore(suggestion)
      setSelected(null)
    },
    [onRestore]
  )

  // ── Render helpers ──────────────────────────────────────────────────

  const renderActiveItem = useCallback(
    ({ item }: { item: Suggestion }) => (
      <SuggestionCard
        item={item}
        isActive
        onPress={(i) => handleCardPress(i, 'active')}
      />
    ),
    [handleCardPress]
  )

  const renderDismissedItem = useCallback(
    ({ item }: { item: Suggestion }) => (
      <SuggestionCard
        item={item}
        isActive={false}
        isCompleted={false}
        onPress={(i) => handleCardPress(i, 'dismissed')}
      />
    ),
    [handleCardPress]
  )

  const renderDoneItem = useCallback(
    ({ item }: { item: Suggestion }) => (
      <SuggestionCard
        item={item}
        isActive={false}
        isCompleted
        onPress={(i) => handleCardPress(i, 'completed')}
      />
    ),
    [handleCardPress]
  )

  const keyExtractor = useCallback((item: Suggestion): string => item.id, [])

  // ── Render ──────────────────────────────────────────────────────────

  return (
    <Modal
      visible={visible}
      animationType='none'
      transparent
      onRequestClose={
        selected
          ? () => {
              hapticLight()
              setSelected(null)
            }
          : () => {
              hapticLight()
              onClose()
            }
      }
      statusBarTranslucent
    >
      <View style={s.screen}>
        {selected ? (
          <Reanimated.View
            key='detail'
            style={s.animatedFill}
            entering={SlideInRight.duration(280).damping(22)}
            exiting={SlideOutRight.duration(220)}
          >
            <DetailView
              suggestion={selected.item}
              source={selected.source}
              onBack={handleBack}
              onStart={onStartTask}
              onDismiss={onDismiss}
              onDelete={handleDelete}
              onRestore={handleRestore}
            />
          </Reanimated.View>
        ) : (
          <Reanimated.View
            key='list'
            style={s.animatedFill}
            entering={FadeIn.duration(160)}
            exiting={FadeOut.duration(110)}
          >
            {/* ── Header ─────────────────────────────────────────── */}
            <View style={[s.header, { paddingTop: insets.top + 16 }]}>
              <View style={s.headerLeft}>
                <Sparkles size={18} color={C.accent} strokeWidth={2} />
                <Text style={s.headerTitle}>Suggestions</Text>
              </View>

              <View style={s.headerActions}>
                {(activeTab === 'dismissed' || activeTab === 'done') &&
                  (dismissedItems.length > 0 || doneItems.length > 0) && (
                    <TouchableOpacity
                      onPress={handleClearHistory}
                      style={s.iconBtn}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Trash2
                        size={15}
                        color={C.textSecondary}
                        strokeWidth={2}
                      />
                    </TouchableOpacity>
                  )}
                <TouchableOpacity
                  style={s.closeButton}
                  onPress={handleClose}
                  activeOpacity={0.7}
                >
                  <X size={20} color={C.textSecondary} strokeWidth={2} />
                </TouchableOpacity>
              </View>
            </View>

            {/* ── Tab bar ────────────────────────────────────────── */}
            <TabBar
              activeTab={activeTab}
              onChangeTab={setActiveTab}
              newCount={suggestions.length}
              dismissedCount={dismissedItems.length}
              doneCount={doneItems.length}
            />

            {/* ── Regenerate row (new tab only) ──────────────────── */}
            {activeTab === 'new' && (
              <TouchableOpacity
                style={[
                  s.regenerateRow,
                  isGenerating && s.regenerateRowDisabled
                ]}
                onPress={handleRegenerate}
                disabled={isGenerating}
                activeOpacity={0.7}
              >
                {isGenerating ? (
                  <ActivityIndicator size='small' color={C.accent} />
                ) : (
                  <RefreshCw size={13} color={C.accent} strokeWidth={2} />
                )}
                <Text style={s.regenerateRowText}>
                  {isGenerating ? 'Generating…' : 'Regenerate suggestions'}
                </Text>
              </TouchableOpacity>
            )}

            {/* ── List content ───────────────────────────────────── */}
            {activeTab === 'new' ? (
              suggestions.length === 0 ? (
                <EmptyActive
                  isGenerating={isGenerating}
                  onRegenerate={onRegenerate}
                />
              ) : (
                <FlatList
                  data={suggestions}
                  keyExtractor={keyExtractor}
                  renderItem={renderActiveItem}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={[
                    s.listPadding,
                    { paddingBottom: insets.bottom + 16 }
                  ]}
                />
              )
            ) : fullStore === null ? (
              <View style={s.emptyWrap}>
                <ActivityIndicator size='small' color={C.textMuted} />
              </View>
            ) : activeTab === 'dismissed' ? (
              dismissedItems.length === 0 ? (
                <EmptyDismissed />
              ) : (
                <FlatList
                  data={dismissedItems}
                  keyExtractor={keyExtractor}
                  renderItem={renderDismissedItem}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={[
                    s.listPadding,
                    { paddingBottom: insets.bottom + 16 }
                  ]}
                />
              )
            ) : doneItems.length === 0 ? (
              <EmptyDismissed />
            ) : (
              <FlatList
                data={doneItems}
                keyExtractor={keyExtractor}
                renderItem={renderDoneItem}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[
                  s.listPadding,
                  { paddingBottom: insets.bottom + 16 }
                ]}
              />
            )}
          </Reanimated.View>
        )}
      </View>
    </Modal>
  )
}

// ── Styles ────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  // ── Layout ──────────────────────────────────────────────────────────
  screen: {
    flex: 1,
    backgroundColor: C.bg
  },
  animatedFill: {
    flex: 1
  },

  // ── Header ──────────────────────────────────────────────────────────
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 16,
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
    fontWeight: FontWeight.bold,
    color: C.textPrimary,
    letterSpacing: 0.2
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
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
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center'
  },

  // ── Tab Bar ─────────────────────────────────────────────────────────
  tabBar: {
    flexDirection: 'row',
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.md,
    backgroundColor: C.surface,
    borderRadius: BorderRadius.md,
    padding: 3,
    borderWidth: 1,
    borderColor: C.border
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: BorderRadius.sm,
    gap: 6
  },
  tabSelected: {
    backgroundColor: C.surfaceLight
  },
  tabLabel: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: C.textMuted,
    letterSpacing: 0.2
  },
  tabLabelSelected: {
    color: C.textPrimary,
    fontWeight: FontWeight.semibold
  },
  tabBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5
  },
  tabBadgeSelected: {
    backgroundColor: C.accent
  },
  tabBadgeText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: C.textMuted,
    fontFamily: MonoFont
  },
  tabBadgeTextSelected: {
    color: C.bg
  },

  // ── Cards ───────────────────────────────────────────────────────────
  regenerateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: 9,
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
    borderRadius: BorderRadius.sm,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  regenerateRowDisabled: {
    opacity: 0.6
  },
  regenerateRowText: {
    fontSize: 12,
    fontWeight: FontWeight.medium,
    color: C.accent,
    letterSpacing: 0.2
  },

  listPadding: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xs
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    gap: Spacing.sm
  },
  cardIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  cardIconActive: {
    borderColor: C.accentDim,
    backgroundColor: C.accentGlow
  },
  cardIconCompleted: {
    borderColor: 'rgba(74, 222, 128, 0.25)',
    backgroundColor: 'rgba(74, 222, 128, 0.08)'
  },
  cardBody: {
    flex: 1,
    gap: 3
  },
  cardName: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: C.textPrimary,
    letterSpacing: 0.1
  },
  cardNameMuted: {
    color: C.textSecondary
  },
  cardDesc: {
    fontSize: FontSize.md,
    color: C.textSecondary,
    lineHeight: 17,
    letterSpacing: 0.1
  },
  cardDescMuted: {
    color: C.textMuted
  },
  cardMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2
  },
  cardTime: {
    fontSize: FontSize.xs,
    color: C.textMuted,
    fontFamily: MonoFont,
    letterSpacing: 0.3
  },
  cardChevron: {
    marginLeft: 4
  },

  // ── Detail View ─────────────────────────────────────────────────────
  detailRoot: {
    flex: 1,
    backgroundColor: C.bg
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md
  },
  detailHeaderTitle: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: C.textPrimary,
    letterSpacing: 0.2
  },
  detailScroll: {
    flex: 1
  },
  detailScrollContent: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg
  },

  // Status pill
  detailStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.lg
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: BorderRadius.pill,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  statusPillActive: {
    borderColor: C.accentDim,
    backgroundColor: C.accentGlow
  },
  statusPillCompleted: {
    borderColor: 'rgba(74, 222, 128, 0.25)',
    backgroundColor: 'rgba(74, 222, 128, 0.08)'
  },
  statusPillText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: C.textMuted,
    letterSpacing: 0.3,
    textTransform: 'uppercase'
  },
  statusPillTextActive: {
    color: C.accent
  },
  statusPillTextCompleted: {
    color: C.success
  },
  detailTimeText: {
    fontSize: FontSize.xs,
    color: C.textMuted,
    fontFamily: MonoFont,
    letterSpacing: 0.3
  },

  // Name + description
  detailName: {
    fontSize: 20,
    fontWeight: FontWeight.bold,
    color: C.textPrimary,
    letterSpacing: 0.05,
    lineHeight: 28,
    marginBottom: Spacing.lg
  },
  descBox: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: BorderRadius.md,
    padding: Spacing.lg,
    marginBottom: Spacing.xxl,
    gap: Spacing.sm
  },
  descLabel: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: C.textMuted,
    letterSpacing: 0.5,
    textTransform: 'uppercase'
  },
  descText: {
    fontSize: 14,
    color: C.textSecondary,
    lineHeight: 22,
    letterSpacing: 0.15
  },

  // Action buttons
  primaryActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.xl
  },
  actionDismiss: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: 13,
    borderRadius: BorderRadius.md,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  actionDismissText: {
    fontSize: 14,
    fontWeight: FontWeight.medium,
    color: C.textSecondary,
    letterSpacing: 0.1
  },
  actionStart: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: 13,
    borderRadius: BorderRadius.md,
    backgroundColor: C.accent
  },
  actionStartText: {
    fontSize: 14,
    fontWeight: FontWeight.semibold,
    color: C.bg,
    letterSpacing: 0.1
  },

  // Restore
  restoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: 14,
    borderRadius: BorderRadius.md,
    backgroundColor: C.accentGlow,
    borderWidth: 1,
    borderColor: C.accentDim,
    marginBottom: Spacing.lg
  },
  restoreText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: C.accent,
    letterSpacing: 0.1
  },

  // Delete
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: C.border,
    marginBottom: Spacing.lg
  },
  deleteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: 14,
    borderRadius: BorderRadius.md,
    backgroundColor: C.errorDim,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.2)'
  },
  deleteText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: C.error,
    letterSpacing: 0.1
  },

  // ── Empty States ────────────────────────────────────────────────────
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: Spacing.sm
  },
  emptyIconRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm
  },
  emptyTitle: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.semibold,
    color: C.textSecondary,
    letterSpacing: 0.2
  },
  emptyHint: {
    fontSize: FontSize.md,
    color: C.textMuted,
    textAlign: 'center',
    lineHeight: 18,
    letterSpacing: 0.1,
    maxWidth: 260
  },
  generateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderRadius: BorderRadius.sm,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    marginTop: Spacing.md
  },
  generateBtnText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: C.accent,
    letterSpacing: 0.1
  }
})
