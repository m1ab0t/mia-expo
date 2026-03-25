import React, {
  useMemo,
  useState,
  useRef,
  useEffect,
  useCallback,
  type FC
} from 'react'
import {
  View,
  Text,
  TextInput,
  Modal,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Keyboard,
  Animated
} from 'react-native'
import {
  X,
  MessageSquare,
  Clock,
  AlignLeft,
  Wrench,
  CalendarDays,
  Timer,
  User,
  Bot,
  Pin,
  PinOff,
  Share2,
  Archive,
  ArchiveRestore,
  Tag,
  Pencil,
  Check,
  Square,
  Coins,
  ArrowDownRight,
  ArrowUpRight,
  Cpu,
  Hash,
  Gauge
} from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  C,
  FontSize,
  FontWeight,
  BorderRadius,
  Spacing,
  MonoFont,
  LABEL_COLORS,
  LABEL_COLOR_NAMES,
  type ConversationLabelColor
} from './Colors'
import { hapticLight, hapticMedium } from './Utils'
import { useSheetSwipeDismiss } from '../hooks/useSheetSwipeDismiss'
import { useUIState } from '../hooks/useUIState'
import type { TimelineEntry } from './TimelineTypes'
import type { Conversation } from './Types'

// ── Helpers ───────────────────────────────────────────────────────────

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function formatDuration(ms: number): string {
  if (ms < 60_000) return 'less than a minute'
  const totalMinutes = Math.floor(ms / 60_000)
  if (totalMinutes < 60) return `${totalMinutes}m`
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours < 24) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`
  const days = Math.floor(hours / 24)
  const remainingHours = hours % 24
  return remainingHours > 0 ? `${days}d ${remainingHours}h` : `${days}d`
}

function countWords(text: string): number {
  return text.trim() === '' ? 0 : text.trim().split(/\s+/).length
}

// ── Stats derivation ─────────────────────────────────────────────────

interface ConversationStats {
  userMessages: number
  assistantMessages: number
  toolCalls: number
  totalWords: number
  firstMessageTs: number | null
  lastMessageTs: number | null
  /** Map of tool name → call count, sorted descending. */
  topTools: Array<{ name: string; count: number }>
}

function deriveStats(timeline: TimelineEntry[]): ConversationStats {
  let userMessages = 0
  let assistantMessages = 0
  let toolCalls = 0
  let totalWords = 0
  let firstMessageTs: number | null = null
  let lastMessageTs: number | null = null
  const toolMap = new Map<string, number>()

  for (const entry of timeline) {
    // Track timestamps from real messages only
    if (entry.type === 'user_message' || entry.type === 'assistant_text') {
      if (firstMessageTs === null || entry.timestamp < firstMessageTs) {
        firstMessageTs = entry.timestamp
      }
      if (lastMessageTs === null || entry.timestamp > lastMessageTs) {
        lastMessageTs = entry.timestamp
      }
    }

    switch (entry.type) {
      case 'user_message':
        userMessages++
        totalWords += countWords(entry.content)
        break
      case 'assistant_text':
        assistantMessages++
        totalWords += countWords(entry.content)
        break
      case 'tool_call': {
        toolCalls++
        // Parse metadata to get tool name
        let toolName = 'unknown'
        if (entry.metadata) {
          try {
            const meta = JSON.parse(entry.metadata) as { toolName?: string }
            if (meta.toolName) toolName = meta.toolName
          } catch {
            // ignore malformed metadata
          }
        }
        toolMap.set(toolName, (toolMap.get(toolName) ?? 0) + 1)
        break
      }
    }
  }

  // Sort tools by count descending, take top 5
  const topTools = [...toolMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({ name, count }))

  return {
    userMessages,
    assistantMessages,
    toolCalls,
    totalWords,
    firstMessageTs,
    lastMessageTs,
    topTools
  }
}

// ── Stat row ─────────────────────────────────────────────────────────

interface StatRowProps {
  icon: React.ReactNode
  label: string
  value: string
  mono?: boolean
}

const StatRow: FC<StatRowProps> = ({ icon, label, value, mono }) => (
  <View style={rowStyles.row}>
    <View style={rowStyles.left}>
      {icon}
      <Text style={rowStyles.label}>{label}</Text>
    </View>
    <Text style={[rowStyles.value, mono && rowStyles.valueMono]}>{value}</Text>
  </View>
)

// ── Tool badge ───────────────────────────────────────────────────────

const ToolBadge: FC<{ name: string; count: number }> = ({ name, count }) => (
  <View style={toolStyles.badge}>
    <Text style={toolStyles.badgeName}>{name}</Text>
    <Text style={toolStyles.badgeCount}>{count}</Text>
  </View>
)

// ── Divider ──────────────────────────────────────────────────────────

const Divider: FC = () => <View style={sheetStyles.divider} />

// ── Session cost section ─────────────────────────────────────────────

function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`
  return String(n)
}

const SessionCostSection: FC = () => {
  const { sessionCost } = useUIState()
  if (!sessionCost || sessionCost.dispatchCount === 0) return null

  return (
    <>
      <Divider />
      <StatRow
        icon={<Coins size={14} color={C.textMuted} strokeWidth={2} />}
        label='Est. cost'
        value={`$${sessionCost.totalEstimatedCostUsd.toFixed(4)}`}
        mono
      />
      <View style={costStyles.breakdown}>
        <View style={costStyles.item}>
          <ArrowDownRight size={10} color={C.statusSuccess} strokeWidth={2.5} />
          <Text style={costStyles.label}>In</Text>
          <Text style={costStyles.value}>
            {fmtTokens(sessionCost.totalInputTokens)}
          </Text>
        </View>
        <View style={costStyles.sep} />
        <View style={costStyles.item}>
          <ArrowUpRight size={10} color={C.accent} strokeWidth={2.5} />
          <Text style={costStyles.label}>Out</Text>
          <Text style={costStyles.value}>
            {fmtTokens(sessionCost.totalOutputTokens)}
          </Text>
        </View>
        {sessionCost.totalCachedTokens > 0 && (
          <>
            <View style={costStyles.sep} />
            <View style={costStyles.item}>
              <Text style={costStyles.label}>Cached</Text>
              <Text style={costStyles.value}>
                {fmtTokens(sessionCost.totalCachedTokens)}
              </Text>
            </View>
          </>
        )}
      </View>
    </>
  )
}

const costStyles = StyleSheet.create({
  breakdown: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.sm,
    gap: 6
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3
  },
  sep: {
    width: 1,
    height: 10,
    backgroundColor: C.border,
    marginHorizontal: 4
  },
  label: {
    fontSize: 11,
    color: C.textMuted,
    fontFamily: MonoFont
  },
  value: {
    fontSize: 11,
    color: C.textSecondary,
    fontFamily: MonoFont
  }
})

// ── Context window section ───────────────────────────────────────────

function getBarColor(percent: number): string {
  if (percent >= 80) return C.error
  if (percent >= 60) return C.warning
  return C.statusSuccess
}

const ContextWindowSection: FC = () => {
  const { tokenUsage } = useUIState()
  if (!tokenUsage || tokenUsage.maxTokens === 0) return null

  const percent = Math.min(tokenUsage.percentUsed, 100)
  const color = getBarColor(percent)

  return (
    <>
      <Divider />
      <StatRow
        icon={<Gauge size={14} color={C.textMuted} strokeWidth={2} />}
        label='Context'
        value={`${percent.toFixed(0)}%`}
        mono
      />
      {/* Inline progress bar */}
      <View style={ctxStyles.barRow}>
        <View style={ctxStyles.barTrack}>
          <View
            style={[
              ctxStyles.barFill,
              {
                backgroundColor: color,
                width: `${percent}%` as any
              }
            ]}
          />
        </View>
        <Text style={[ctxStyles.barLabel, { color }]}>
          {fmtTokens(tokenUsage.currentTokens)}/
          {fmtTokens(tokenUsage.maxTokens)}
        </Text>
      </View>
      {tokenUsage.model && (
        <StatRow
          icon={<Cpu size={14} color={C.textMuted} strokeWidth={2} />}
          label='Model'
          value={tokenUsage.model}
        />
      )}
    </>
  )
}

const ctxStyles = StyleSheet.create({
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.sm,
    gap: 8
  },
  barTrack: {
    flex: 1,
    height: 3,
    backgroundColor: C.surfaceLight,
    borderRadius: 1.5,
    overflow: 'hidden'
  },
  barFill: {
    height: '100%',
    borderRadius: 1.5
  },
  barLabel: {
    fontSize: 10,
    fontFamily: MonoFont,
    opacity: 0.8
  }
})

// ── Main component ───────────────────────────────────────────────────

interface ConversationInfoSheetProps {
  visible: boolean
  conversation: Conversation | null
  timeline: TimelineEntry[]
  isPinned: boolean
  isArchived: boolean
  /** Whether the assistant is currently generating a response. */
  isGenerating?: boolean
  onClose: () => void
  onTogglePin: () => void
  onToggleArchive: () => void
  onExport: () => void
  /** Called when the user wants to abort the current generation. */
  onStop?: () => void
  /** Called when the user renames the conversation via the inline editor. */
  onRename?: (newTitle: string) => void
  /** Currently assigned color label for this conversation, if any. */
  colorLabel?: ConversationLabelColor | null
  /** Called when the user picks a color label (or null to remove). */
  onSetColorLabel?: (color: ConversationLabelColor | null) => void
}

export const ConversationInfoSheet: FC<ConversationInfoSheetProps> = ({
  visible,
  conversation,
  timeline,
  isPinned,
  isArchived,
  isGenerating = false,
  onClose,
  onTogglePin,
  onToggleArchive,
  onExport,
  onStop,
  onRename,
  colorLabel = null,
  onSetColorLabel
}) => {
  const insets = useSafeAreaInsets()
  const { panHandlers, translateY } = useSheetSwipeDismiss(onClose)

  const stats = useMemo(() => deriveStats(timeline), [timeline])

  // ── Inline rename state ──────────────────────────────────────────────
  const [isEditing, setIsEditing] = useState(false)
  const [editText, setEditText] = useState('')
  const inputRef = useRef<TextInput>(null)

  // Reset edit state when modal opens/closes or conversation changes
  useEffect(() => {
    if (!visible) {
      setIsEditing(false)
      setEditText('')
    }
  }, [visible])

  const startEditing = useCallback((): void => {
    if (!conversation || !onRename) return
    hapticLight()
    setEditText(conversation.title || '')
    setIsEditing(true)
    // Focus the input after React renders it
    setTimeout(() => inputRef.current?.focus(), 100)
  }, [conversation, onRename])

  const cancelEditing = useCallback((): void => {
    hapticLight()
    setIsEditing(false)
    setEditText('')
    Keyboard.dismiss()
  }, [])

  const saveRename = useCallback((): void => {
    const trimmed = editText.trim()
    if (!trimmed || !conversation || !onRename) {
      cancelEditing()
      return
    }
    if (trimmed !== conversation.title) {
      hapticLight()
      onRename(trimmed)
    }
    setIsEditing(false)
    setEditText('')
    Keyboard.dismiss()
  }, [editText, conversation, onRename, cancelEditing])

  if (!conversation) return null

  const duration =
    stats.firstMessageTs && stats.lastMessageTs
      ? formatDuration(stats.lastMessageTs - stats.firstMessageTs)
      : '—'

  const totalMessages = stats.userMessages + stats.assistantMessages
  const canRename = !!onRename

  return (
    <Modal
      visible={visible}
      transparent
      animationType='slide'
      onRequestClose={() => {
        hapticLight()
        onClose()
      }}
      statusBarTranslucent
    >
      {/* Backdrop */}
      <TouchableOpacity
        style={sheetStyles.backdrop}
        onPress={() => {
          hapticLight()
          onClose()
        }}
        activeOpacity={1}
        accessibilityLabel='Close conversation info'
        accessibilityRole='button'
      />

      {/* Bottom sheet */}
      <Animated.View
        style={[
          sheetStyles.sheet,
          { paddingBottom: Math.max(insets.bottom, 16) },
          { transform: [{ translateY }] }
        ]}
      >
        {/* Drag handle — swipe down to dismiss */}
        <View {...panHandlers} style={sheetStyles.handleZone}>
          <View style={sheetStyles.handle} />
        </View>

        {/* Header with inline rename */}
        <View style={sheetStyles.header}>
          <View style={sheetStyles.headerLeft}>
            {isEditing ? (
              <View style={renameStyles.editRow}>
                <TextInput
                  ref={inputRef}
                  style={renameStyles.input}
                  value={editText}
                  onChangeText={setEditText}
                  onSubmitEditing={saveRename}
                  returnKeyType='done'
                  maxLength={120}
                  autoCapitalize='sentences'
                  selectTextOnFocus
                  placeholderTextColor={C.textMuted}
                  placeholder='Conversation name'
                  accessibilityLabel='Edit conversation name'
                />
                <View style={renameStyles.editActions}>
                  <TouchableOpacity
                    onPress={saveRename}
                    style={renameStyles.saveBtn}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityLabel='Save name'
                    accessibilityRole='button'
                    disabled={!editText.trim()}
                  >
                    <Check
                      size={16}
                      color={editText.trim() ? C.statusSuccess : C.textMuted}
                      strokeWidth={2.5}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={cancelEditing}
                    style={renameStyles.cancelBtn}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityLabel='Cancel rename'
                    accessibilityRole='button'
                  >
                    <X size={16} color={C.textSecondary} strokeWidth={2} />
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <TouchableOpacity
                onPress={canRename ? startEditing : undefined}
                disabled={!canRename}
                activeOpacity={canRename ? 0.6 : 1}
                style={renameStyles.titleTouchable}
                accessibilityLabel={
                  canRename ? 'Tap to rename conversation' : undefined
                }
                accessibilityRole={canRename ? 'button' : undefined}
                accessibilityHint={
                  canRename
                    ? 'Opens an inline editor to rename this conversation'
                    : undefined
                }
              >
                <Text style={sheetStyles.title} numberOfLines={2}>
                  {conversation.title || 'Untitled'}
                </Text>
                {canRename && (
                  <Pencil
                    size={13}
                    color={C.textMuted}
                    strokeWidth={2}
                    style={renameStyles.pencilIcon}
                  />
                )}
              </TouchableOpacity>
            )}
          </View>
          <TouchableOpacity
            onPress={() => {
              if (isEditing) cancelEditing()
              hapticLight()
              onClose()
            }}
            style={sheetStyles.closeBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel='Close'
            accessibilityRole='button'
          >
            <X size={18} color={C.textSecondary} strokeWidth={2} />
          </TouchableOpacity>
        </View>

        <ScrollView
          bounces={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={sheetStyles.scrollContent}
        >
          {/* Created */}
          <StatRow
            icon={
              <CalendarDays size={14} color={C.textMuted} strokeWidth={2} />
            }
            label='Created'
            value={formatDate(conversation.createdAt)}
          />

          <Divider />

          {/* Duration */}
          <StatRow
            icon={<Timer size={14} color={C.textMuted} strokeWidth={2} />}
            label='Duration'
            value={duration}
          />

          <Divider />

          {/* Total messages */}
          <StatRow
            icon={
              <MessageSquare size={14} color={C.textMuted} strokeWidth={2} />
            }
            label='Messages'
            value={totalMessages.toLocaleString()}
            mono
          />

          <Divider />

          {/* Breakdown: You / Mia */}
          <View style={rowStyles.breakdownRow}>
            <View style={rowStyles.breakdownItem}>
              <User size={12} color={C.textMuted} strokeWidth={2} />
              <Text style={rowStyles.breakdownLabel}>You</Text>
              <Text style={rowStyles.breakdownValue}>
                {stats.userMessages.toLocaleString()}
              </Text>
            </View>
            <View style={rowStyles.breakdownDivider} />
            <View style={rowStyles.breakdownItem}>
              <Bot size={12} color={C.textMuted} strokeWidth={2} />
              <Text style={rowStyles.breakdownLabel}>Mia</Text>
              <Text style={rowStyles.breakdownValue}>
                {stats.assistantMessages.toLocaleString()}
              </Text>
            </View>
          </View>

          <Divider />

          {/* Word count */}
          <StatRow
            icon={<AlignLeft size={14} color={C.textMuted} strokeWidth={2} />}
            label='Words'
            value={stats.totalWords.toLocaleString()}
            mono
          />

          <Divider />

          {/* Tool calls */}
          <StatRow
            icon={<Wrench size={14} color={C.textMuted} strokeWidth={2} />}
            label='Tool calls'
            value={stats.toolCalls.toLocaleString()}
            mono
          />

          {/* Top tools breakdown */}
          {stats.topTools.length > 0 && (
            <>
              <View style={toolStyles.container}>
                {stats.topTools.map((t) => (
                  <ToolBadge key={t.name} name={t.name} count={t.count} />
                ))}
              </View>
            </>
          )}

          <Divider />

          {/* Last activity */}
          <StatRow
            icon={<Clock size={14} color={C.textMuted} strokeWidth={2} />}
            label='Last activity'
            value={formatDate(conversation.updatedAt)}
          />

          {/* Session cost & token usage */}
          <SessionCostSection />

          {/* Context window usage + model */}
          <ContextWindowSection />

          {/* Conversation ID */}
          <Divider />
          <StatRow
            icon={<Hash size={14} color={C.textMuted} strokeWidth={2} />}
            label='ID'
            value={conversation.id.slice(0, 12)}
            mono
          />

          {/* Color label picker */}
          {onSetColorLabel && (
            <>
              <Divider />
              <View style={labelStyles.row}>
                <View style={rowStyles.left}>
                  <Tag size={14} color={C.textMuted} strokeWidth={2} />
                  <Text style={rowStyles.label}>Label</Text>
                </View>
                <View style={labelStyles.picker}>
                  {LABEL_COLOR_NAMES.map((name) => {
                    const isSelected = colorLabel === name
                    return (
                      <TouchableOpacity
                        key={name}
                        style={[
                          labelStyles.swatch,
                          { backgroundColor: LABEL_COLORS[name] },
                          isSelected && labelStyles.swatchSelected
                        ]}
                        onPress={() => {
                          hapticLight()
                          onSetColorLabel(isSelected ? null : name)
                        }}
                        activeOpacity={0.7}
                        accessibilityLabel={
                          isSelected
                            ? `Remove ${name} label`
                            : `Set ${name} label`
                        }
                        accessibilityRole='button'
                      >
                        {isSelected && (
                          <Check size={10} color='#fff' strokeWidth={3} />
                        )}
                      </TouchableOpacity>
                    )
                  })}
                </View>
              </View>
            </>
          )}

          {/* Quick actions */}
          <View style={actionStyles.container}>
            {isGenerating && onStop && (
              <TouchableOpacity
                style={[actionStyles.button, actionStyles.stopButton]}
                onPress={() => {
                  hapticMedium()
                  onStop()
                  onClose()
                }}
                activeOpacity={0.7}
                accessibilityLabel='Stop generating'
                accessibilityRole='button'
              >
                <View
                  style={[actionStyles.iconCircle, actionStyles.stopIconCircle]}
                >
                  <Square
                    size={14}
                    color={C.error}
                    strokeWidth={2.5}
                    fill={C.error}
                  />
                </View>
                <Text style={[actionStyles.label, actionStyles.stopLabel]}>
                  Stop
                </Text>
              </TouchableOpacity>
            )}

            {canRename && (
              <TouchableOpacity
                style={actionStyles.button}
                onPress={startEditing}
                activeOpacity={0.7}
                accessibilityLabel='Rename conversation'
                accessibilityRole='button'
              >
                <View style={actionStyles.iconCircle}>
                  <Pencil size={16} color={C.textSecondary} strokeWidth={2} />
                </View>
                <Text style={actionStyles.label}>Rename</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={actionStyles.button}
              onPress={() => {
                hapticLight()
                onTogglePin()
              }}
              activeOpacity={0.7}
              accessibilityLabel={
                isPinned ? 'Unpin conversation' : 'Pin conversation'
              }
              accessibilityRole='button'
            >
              <View style={actionStyles.iconCircle}>
                {isPinned ? (
                  <PinOff size={16} color={C.textSecondary} strokeWidth={2} />
                ) : (
                  <Pin size={16} color={C.textSecondary} strokeWidth={2} />
                )}
              </View>
              <Text style={actionStyles.label}>
                {isPinned ? 'Unpin' : 'Pin'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={actionStyles.button}
              onPress={() => {
                hapticLight()
                onToggleArchive()
              }}
              activeOpacity={0.7}
              accessibilityLabel={
                isArchived ? 'Unarchive conversation' : 'Archive conversation'
              }
              accessibilityRole='button'
            >
              <View style={actionStyles.iconCircle}>
                {isArchived ? (
                  <ArchiveRestore
                    size={16}
                    color={C.textSecondary}
                    strokeWidth={2}
                  />
                ) : (
                  <Archive size={16} color={C.textSecondary} strokeWidth={2} />
                )}
              </View>
              <Text style={actionStyles.label} numberOfLines={1}>
                {isArchived ? 'Unarchive' : 'Archive'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={actionStyles.button}
              onPress={() => {
                hapticLight()
                onExport()
              }}
              activeOpacity={0.7}
              accessibilityLabel='Export conversation'
              accessibilityRole='button'
            >
              <View style={actionStyles.iconCircle}>
                <Share2 size={16} color={C.textSecondary} strokeWidth={2} />
              </View>
              <Text style={actionStyles.label}>Export</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </Animated.View>
    </Modal>
  )
}

// ── Styles ────────────────────────────────────────────────────────────

const sheetStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)'
  },
  sheet: {
    backgroundColor: C.surface,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: C.border,
    borderBottomWidth: 0,
    paddingTop: 10,
    paddingHorizontal: Spacing.xl,
    maxHeight: '70%'
  },
  handleZone: {
    paddingVertical: 8,
    marginTop: -4,
    marginBottom: -4
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.border,
    alignSelf: 'center',
    marginBottom: 12
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: Spacing.md
  },
  headerLeft: {
    flex: 1,
    minWidth: 0
  },
  title: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: C.textPrimary,
    letterSpacing: 0.2
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: BorderRadius.sm,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: C.border,
    marginVertical: 4
  },
  scrollContent: {
    paddingBottom: 8
  }
})

const rowStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.sm
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 0
  },
  label: {
    fontSize: FontSize.lg,
    color: C.textMuted,
    fontWeight: FontWeight.medium,
    letterSpacing: 0.2,
    minWidth: 80
  },
  value: {
    fontSize: FontSize.lg,
    color: C.textPrimary,
    fontWeight: FontWeight.regular,
    letterSpacing: 0.2,
    textAlign: 'right',
    flexShrink: 1
  },
  valueMono: {
    fontFamily: MonoFont,
    fontSize: FontSize.md,
    color: C.textSecondary
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.sm,
    gap: Spacing.lg
  },
  breakdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs
  },
  breakdownLabel: {
    fontSize: FontSize.md,
    color: C.textMuted,
    fontWeight: FontWeight.medium,
    letterSpacing: 0.2
  },
  breakdownValue: {
    fontFamily: MonoFont,
    fontSize: FontSize.md,
    color: C.textSecondary,
    fontWeight: FontWeight.medium
  },
  breakdownDivider: {
    width: 1,
    height: 14,
    backgroundColor: C.border
  }
})

const toolStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
    paddingLeft: 22 // align with stat row content
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.pill,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surfaceLight
  },
  badgeName: {
    fontSize: FontSize.sm,
    color: C.textSecondary,
    fontWeight: FontWeight.medium,
    letterSpacing: 0.3
  },
  badgeCount: {
    fontSize: FontSize.xs,
    color: C.textMuted,
    fontFamily: MonoFont,
    fontWeight: FontWeight.semibold
  }
})

const labelStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.sm
  },
  picker: {
    flexDirection: 'row',
    gap: Spacing.sm
  },
  swatch: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center'
  },
  swatchSelected: {
    borderWidth: 2,
    borderColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 4
  }
})

const actionStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.md,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.sm
  },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    minWidth: 56,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  label: {
    fontSize: FontSize.sm,
    color: C.textSecondary,
    fontWeight: FontWeight.medium,
    letterSpacing: 0.2,
    textAlign: 'center'
  },
  stopButton: {
    // no extra container styling needed — icon circle handles it
  },
  stopIconCircle: {
    borderColor: `${C.error}40`,
    backgroundColor: `${C.error}1A`
  },
  stopLabel: {
    color: C.error
  }
})

// ── Rename styles ───────────────────────────────────────────────────

const renameStyles = StyleSheet.create({
  titleTouchable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm
  },
  pencilIcon: {
    marginTop: 2,
    opacity: 0.6
  },
  editRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm
  },
  input: {
    flex: 1,
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: C.textPrimary,
    letterSpacing: 0.2,
    borderBottomWidth: 1,
    borderBottomColor: C.accent,
    paddingVertical: Spacing.xs,
    paddingHorizontal: 0
  },
  editActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs
  },
  saveBtn: {
    width: 30,
    height: 30,
    borderRadius: BorderRadius.sm,
    backgroundColor: `${C.statusSuccess}1A`,
    borderWidth: 1,
    borderColor: `${C.statusSuccess}40`,
    alignItems: 'center',
    justifyContent: 'center'
  },
  cancelBtn: {
    width: 30,
    height: 30,
    borderRadius: BorderRadius.sm,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center'
  }
})
