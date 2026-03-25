/**
 * ConvRow
 *
 * Simple conversation row with long-press to open the actions modal.
 * No swipe gestures — all actions (pin, archive, delete, rename, etc.)
 * live in the ConversationActionsModal triggered by long-press.
 */

import React, { useEffect, type FC } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  type GestureResponderEvent
} from 'react-native'
import Reanimated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  cancelAnimation,
  Easing
} from 'react-native-reanimated'
import { Archive, Check, Clock, Pencil, Pin } from 'lucide-react-native'
import {
  C,
  BorderRadius,
  FontSize,
  type ConversationLabelColor
} from './Colors'
import { hapticLight, hapticMedium, useRelativeTime } from './Utils'
import type { Conversation } from './Types'

// ── Types ─────────────────────────────────────────────────────────────

export interface ConvRowProps {
  conv: Conversation
  isPinned: boolean
  isActive: boolean
  isSelected: boolean
  multiSelectMode: boolean
  onPress: (conv: Conversation) => void
  onLongPress: (conv: Conversation, anchor: { x: number; y: number }) => void
  /** True when the conversation has a non-empty saved draft. */
  hasDraft?: boolean
  /** True when the conversation has unseen activity. */
  isUnread?: boolean
  /** True when the conversation is in the archived section. */
  isArchived?: boolean
  /** True when this is a scheduled task run conversation. */
  isScheduled?: boolean
  /** One-line preview of the last message. */
  preview?: string
  /** Color label assigned to this conversation, if any. */
  colorLabel?: ConversationLabelColor | null
  /** True when this conversation is active AND the assistant is generating. */
  isActiveTyping?: boolean
}

// ── Component ─────────────────────────────────────────────────────────

export const ConvRow: FC<ConvRowProps> = ({
  conv,
  isPinned,
  isActive,
  isSelected,
  multiSelectMode,
  onPress,
  onLongPress,
  hasDraft = false,
  isUnread = false,
  isArchived = false,
  isScheduled = false,
  preview,
  isActiveTyping = false
}) => {
  // ── Typing pulse animation (UI-thread via Reanimated) ─────────────
  const typingPulse = useSharedValue(1)

  useEffect(() => {
    if (isActiveTyping) {
      typingPulse.value = withRepeat(
        withSequence(
          withTiming(0.3, { duration: 600, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 600, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      )
    } else {
      cancelAnimation(typingPulse)
      typingPulse.value = withTiming(1, { duration: 150 })
    }
    return () => {
      cancelAnimation(typingPulse)
    }
  }, [isActiveTyping, typingPulse])

  const typingDotAnimStyle = useAnimatedStyle(() => ({
    opacity: typingPulse.value
  }))

  // ── Render ────────────────────────────────────────────────────────

  const date = new Date(conv.updatedAt)
  const relativeTime = useRelativeTime(date)

  return (
    <View
      style={[
        styles.wrapper,
        isActive && !multiSelectMode && styles.wrapperActive,
        isSelected && styles.wrapperSelected
      ]}
    >
      <TouchableOpacity
        style={[
          styles.historyItem,
          isActive && !multiSelectMode && styles.historyItemActive,
          isSelected && styles.historyItemSelected
        ]}
        onPress={() => {
          hapticLight()
          onPress(conv)
        }}
        onLongPress={(e: GestureResponderEvent) => {
          const { pageX, pageY } = e.nativeEvent
          hapticMedium()
          onLongPress(conv, { x: pageX, y: pageY })
        }}
        activeOpacity={0.7}
        delayLongPress={400}
      >
        {multiSelectMode && (
          <View style={styles.checkboxContainer}>
            <View
              style={[styles.checkbox, isSelected && styles.checkboxSelected]}
            >
              {isSelected && <Check size={14} color='#fff' strokeWidth={3} />}
            </View>
          </View>
        )}

        <View style={styles.historyItemLeft}>
          <View style={styles.titleRow}>
            {isScheduled && !multiSelectMode && (
              <Clock size={11} color={C.textMuted} strokeWidth={2} style={styles.scheduledIcon} />
            )}
            <Text
              style={[
                styles.historyItemTitle,
                isActive && !multiSelectMode && styles.historyItemTitleActive,
                isUnread &&
                  !isActive &&
                  !multiSelectMode &&
                  styles.historyItemTitleUnread
              ]}
              numberOfLines={1}
            >
              {conv.title}
            </Text>
          </View>
          {preview ? (
            <Text style={styles.previewText} numberOfLines={1}>
              {preview}
            </Text>
          ) : null}
          <View style={styles.historyItemMeta}>
            {hasDraft && !multiSelectMode && (
              <View style={styles.draftChip}>
                <Pencil size={9} color={C.accent} strokeWidth={2.5} />
                <Text style={styles.draftChipText}>Draft</Text>
              </View>
            )}
            <Text style={styles.historyItemDate}>{relativeTime}</Text>
          </View>
        </View>

        {isPinned && !multiSelectMode && (
          <Pin
            size={12}
            color={C.textMuted}
            strokeWidth={2}
            style={styles.statusIcon}
          />
        )}
        {isArchived && !multiSelectMode && (
          <Archive
            size={12}
            color={C.textMuted}
            strokeWidth={2}
            style={styles.statusIcon}
          />
        )}
        {isUnread && !isActive && !multiSelectMode && (
          <View style={styles.unreadDot} />
        )}
        {isActive &&
          !multiSelectMode &&
          (isActiveTyping ? (
            <Reanimated.View style={[styles.typingDot, typingDotAnimStyle]} />
          ) : (
            <View style={styles.activeDot} />
          ))}
      </TouchableOpacity>
    </View>
  )
}

// ── Styles ────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: C.border,
    overflow: 'hidden',
    marginBottom: 6
  },
  wrapperActive: {
    borderColor: C.accent
  },
  wrapperSelected: {
    borderColor: C.accent
  },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.bg,
    padding: 14
  },
  historyItemActive: {
    backgroundColor: C.surfaceLight
  },
  historyItemSelected: {
    backgroundColor: C.surfaceLight
  },
  historyItemLeft: {
    flex: 1
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  historyItemTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: C.textPrimary,
    marginBottom: 2,
    letterSpacing: 0.2,
    flexShrink: 1
  },
  previewText: {
    fontSize: FontSize.base,
    color: C.textSecondary,
    marginBottom: 2,
    letterSpacing: 0.1
  },
  historyItemTitleActive: {
    color: C.accent
  },
  historyItemMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1
  },
  historyItemDate: {
    fontSize: FontSize.base,
    color: C.textMuted,
    letterSpacing: 0.3
  },
  draftChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: C.accentGlow,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: C.accentDim
  },
  draftChipText: {
    fontSize: 9,
    fontWeight: '600' as const,
    color: C.accent,
    letterSpacing: 0.4
  },
  historyItemTitleUnread: {
    color: C.textPrimary,
    fontWeight: '700'
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: C.accent,
    marginLeft: 10,
    shadowColor: C.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 3
  },
  activeDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: C.accent,
    marginLeft: 10,
    shadowColor: C.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 4
  },
  typingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: C.statusSuccess,
    marginLeft: 10,
    shadowColor: C.statusSuccess,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 6,
    elevation: 4
  },
  checkboxContainer: {
    marginRight: 10
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: C.border,
    backgroundColor: C.bg,
    alignItems: 'center',
    justifyContent: 'center'
  },
  checkboxSelected: {
    backgroundColor: C.accent,
    borderColor: C.accent
  },
  statusIcon: {
    marginLeft: 6
  },
  scheduledIcon: {
    marginRight: 4,
    opacity: 0.6
  }
})
