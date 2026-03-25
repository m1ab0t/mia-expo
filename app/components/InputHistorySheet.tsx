/**
 * InputHistorySheet
 *
 * Bottom sheet that displays the user's previously sent messages.
 * Tap a message to load it into the input field for editing/resending.
 * Swipe left to delete individual entries; "Clear All" wipes the list.
 */

import React, { useCallback, useEffect, useRef, useState, type FC } from 'react'
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Pressable,
  Animated as RNAnimated
} from 'react-native'
import {
  X,
  Trash2,
  Clock,
  CornerDownLeft,
  Copy,
  Check
} from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Reanimated, {
  FadeIn,
  useSharedValue,
  useAnimatedStyle,
  withSpring
} from 'react-native-reanimated'
import Clipboard from '@react-native-clipboard/clipboard'
import { C, FontSize, FontWeight, BorderRadius, Spacing } from './Colors'
import {
  hapticLight,
  hapticSuccess,
  hapticWarning,
  COPY_FEEDBACK_DURATION
} from './Utils'
import { useSheetSwipeDismiss } from '../hooks/useSheetSwipeDismiss'
import type { HistoryItem } from '../hooks/useInputHistory'

// ── Props ──────────────────────────────────────────────────────────────

interface InputHistorySheetProps {
  visible: boolean
  history: HistoryItem[]
  onSelect: (text: string) => void
  onRemove: (timestamp: number) => void
  onClearAll: () => void
  onClose: () => void
}

// ── Time formatting ────────────────────────────────────────────────────

function formatHistoryTime(timestamp: number): string {
  const now = Date.now()
  const diffMs = now - timestamp
  const diffMins = Math.floor(diffMs / 60_000)

  if (diffMins < 1) return 'just now'
  if (diffMins < 60) return `${diffMins}m ago`

  const diffHours = Math.floor(diffMins / 60)
  if (diffHours < 24) return `${diffHours}h ago`

  const diffDays = Math.floor(diffHours / 24)
  if (diffDays === 1) return 'yesterday'
  if (diffDays < 7) return `${diffDays}d ago`

  const date = new Date(timestamp)
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

// ── Row component ──────────────────────────────────────────────────────

const HistoryRow = React.memo(function HistoryRow({
  item,
  onSelect,
  onRemove
}: {
  item: HistoryItem
  onSelect: (text: string) => void
  onRemove: (timestamp: number) => void
}) {
  const scale = useSharedValue(1)
  const [copied, setCopied] = useState(false)
  const scaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }]
  }))

  const handlePressIn = (): void => {
    scale.value = withSpring(0.97, { damping: 20, stiffness: 400 })
  }
  const handlePressOut = (): void => {
    scale.value = withSpring(1, { damping: 20, stiffness: 300 })
  }

  const handleSelect = (): void => {
    hapticLight()
    onSelect(item.text)
  }

  const handleCopy = (): void => {
    hapticLight()
    try {
      Clipboard.setString(item.text)
      hapticSuccess()
      setCopied(true)
      setTimeout(() => setCopied(false), COPY_FEEDBACK_DURATION)
    } catch {
      // Clipboard unavailable — no-op
    }
  }

  const handleRemove = (): void => {
    hapticLight()
    onRemove(item.timestamp)
  }

  // Truncate long messages for display — the full text is loaded on tap.
  const preview =
    item.text.length > 120 ? item.text.slice(0, 117) + '...' : item.text
  const isMultiline = item.text.includes('\n')
  const displayText = isMultiline
    ? preview.split('\n').slice(0, 2).join('\n') +
      (item.text.split('\n').length > 2 ? '\n...' : '')
    : preview

  return (
    <Reanimated.View style={scaleStyle}>
      <Pressable
        style={styles.row}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={handleSelect}
        accessibilityRole='button'
        accessibilityLabel={`Reuse message: ${item.text.slice(0, 60)}`}
        accessibilityHint='Tap to load this message into the input field'
      >
        <View style={styles.rowContent}>
          <Text style={styles.rowText} numberOfLines={3}>
            {displayText}
          </Text>
          <View style={styles.rowMeta}>
            <Clock size={10} color={C.textMuted} strokeWidth={2} />
            <Text style={styles.rowTime}>
              {formatHistoryTime(item.timestamp)}
            </Text>
          </View>
        </View>

        <View style={styles.rowActions}>
          <TouchableOpacity
            style={styles.rowActionBtn}
            onPress={handleSelect}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel='Load into input'
            accessibilityRole='button'
          >
            <CornerDownLeft size={14} color={C.accent} strokeWidth={2} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.rowActionBtn, copied && styles.rowActionBtnCopied]}
            onPress={handleCopy}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel={copied ? 'Copied to clipboard' : 'Copy message'}
            accessibilityRole='button'
          >
            {copied ? (
              <Check size={13} color={C.success} strokeWidth={2.5} />
            ) : (
              <Copy size={13} color={C.textMuted} strokeWidth={2} />
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.rowActionBtn}
            onPress={handleRemove}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel='Remove from history'
            accessibilityRole='button'
          >
            <Trash2 size={13} color={C.textMuted} strokeWidth={2} />
          </TouchableOpacity>
        </View>
      </Pressable>
    </Reanimated.View>
  )
})

// ── Empty state ────────────────────────────────────────────────────────

function EmptyState(): React.JSX.Element {
  return (
    <View style={styles.emptyContainer}>
      <Clock size={32} color={C.textMuted} strokeWidth={1.5} />
      <Text style={styles.emptyTitle}>No history yet</Text>
      <Text style={styles.emptySubtitle}>
        Messages you send will appear here for quick reuse.
      </Text>
    </View>
  )
}

// ── Main component ─────────────────────────────────────────────────────

export const InputHistorySheet: FC<InputHistorySheetProps> = ({
  visible,
  history,
  onSelect,
  onRemove,
  onClearAll,
  onClose
}) => {
  const insets = useSafeAreaInsets()
  const { panHandlers, translateY } = useSheetSwipeDismiss(onClose)
  const [confirmClear, setConfirmClear] = useState(false)
  const confirmTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Auto-reset the "Confirm" state after 4 seconds so it doesn't persist
  // indefinitely if the user gets distracted or scrolls away.
  useEffect(() => {
    if (confirmClear) {
      confirmTimeoutRef.current = setTimeout(() => {
        setConfirmClear(false)
      }, 4000)
    }
    return () => {
      if (confirmTimeoutRef.current) {
        clearTimeout(confirmTimeoutRef.current)
        confirmTimeoutRef.current = null
      }
    }
  }, [confirmClear])

  const handleClearAll = useCallback((): void => {
    if (!confirmClear) {
      hapticWarning()
      setConfirmClear(true)
      return
    }
    hapticLight()
    onClearAll()
    setConfirmClear(false)
  }, [confirmClear, onClearAll])

  const handleClose = useCallback((): void => {
    hapticLight()
    setConfirmClear(false)
    onClose()
  }, [onClose])

  const handleSelect = useCallback(
    (text: string): void => {
      onSelect(text)
      setConfirmClear(false)
      onClose()
    },
    [onSelect, onClose]
  )

  const renderItem = useCallback(
    ({ item }: { item: HistoryItem }) => (
      <HistoryRow item={item} onSelect={handleSelect} onRemove={onRemove} />
    ),
    [handleSelect, onRemove]
  )

  const keyExtractor = useCallback(
    (item: HistoryItem) => `${item.timestamp}`,
    []
  )

  if (!visible) return null

  return (
    <Modal
      visible
      transparent
      animationType='none'
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      {/* Backdrop */}
      <Reanimated.View entering={FadeIn.duration(200)} style={styles.backdrop}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          onPress={handleClose}
          activeOpacity={1}
          accessibilityLabel='Close history'
          accessibilityRole='button'
        />
      </Reanimated.View>

      {/* Sheet */}
      <RNAnimated.View
        style={[styles.sheetOuter, { transform: [{ translateY }] }]}
      >
        <Reanimated.View
          entering={FadeIn.duration(200)}
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}
        >
          {/* Drag handle — swipe down to dismiss */}
          <View {...panHandlers} style={styles.handleZone}>
            <View style={styles.handle} />
          </View>

          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Clock size={16} color={C.textMuted} strokeWidth={2} />
              <Text style={styles.title}>Message History</Text>
              {history.length > 0 && (
                <View style={styles.countBadge}>
                  <Text style={styles.countText}>{history.length}</Text>
                </View>
              )}
            </View>
            <View style={styles.headerRight}>
              {history.length > 0 && (
                <TouchableOpacity
                  style={[
                    styles.clearBtn,
                    confirmClear && styles.clearBtnConfirm
                  ]}
                  onPress={handleClearAll}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityLabel={
                    confirmClear ? 'Confirm clear all' : 'Clear all history'
                  }
                  accessibilityRole='button'
                >
                  <Trash2
                    size={13}
                    color={confirmClear ? C.error : C.textMuted}
                    strokeWidth={2}
                  />
                  <Text
                    style={[
                      styles.clearText,
                      confirmClear && styles.clearTextConfirm
                    ]}
                  >
                    {confirmClear ? 'Confirm' : 'Clear'}
                  </Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={handleClose}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel='Close'
                accessibilityRole='button'
              >
                <X size={18} color={C.textSecondary} strokeWidth={2} />
              </TouchableOpacity>
            </View>
          </View>

          {/* List */}
          {history.length === 0 ? (
            <EmptyState />
          ) : (
            <FlatList
              data={history}
              renderItem={renderItem}
              keyExtractor={keyExtractor}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps='handled'
              ItemSeparatorComponent={Separator}
            />
          )}
        </Reanimated.View>
      </RNAnimated.View>
    </Modal>
  )
}

// ── Separator ──────────────────────────────────────────────────────────

function Separator(): React.JSX.Element {
  return <View style={styles.separator} />
}

// ── Styles ─────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)'
  },
  sheetOuter: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0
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
    maxHeight: '60%'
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
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm
  },
  title: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    color: C.textPrimary,
    letterSpacing: 0.2
  },
  countBadge: {
    backgroundColor: C.surfaceLight,
    borderRadius: BorderRadius.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: C.border
  },
  countText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: C.textMuted
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.sm,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  clearBtnConfirm: {
    borderColor: C.error,
    backgroundColor: C.errorDim
  },
  clearText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: C.textMuted
  },
  clearTextConfirm: {
    color: C.error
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
  listContent: {
    paddingBottom: 8
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: C.border,
    marginHorizontal: 4
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 4,
    gap: 12
  },
  rowContent: {
    flex: 1,
    gap: 4
  },
  rowText: {
    fontSize: FontSize.md,
    color: C.textPrimary,
    lineHeight: 18,
    letterSpacing: 0.1
  },
  rowMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4
  },
  rowTime: {
    fontSize: FontSize.xs,
    color: C.textMuted,
    letterSpacing: 0.2
  },
  rowActions: {
    flexDirection: 'column',
    alignItems: 'center',
    gap: 8
  },
  rowActionBtn: {
    width: 28,
    height: 28,
    borderRadius: BorderRadius.sm,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  rowActionBtnCopied: {
    borderColor: C.success,
    backgroundColor: 'rgba(74, 222, 128, 0.1)'
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 8
  },
  emptyTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: C.textSecondary,
    marginTop: 4
  },
  emptySubtitle: {
    fontSize: FontSize.base,
    color: C.textMuted,
    textAlign: 'center',
    lineHeight: 16,
    maxWidth: 240
  }
})
