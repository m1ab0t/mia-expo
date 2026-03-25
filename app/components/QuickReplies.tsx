/**
 * QuickReplies
 *
 * Contextual quick-reply chips that appear above the input bar after the
 * assistant finishes responding.  Saves the user from typing common
 * follow-ups on a tiny phone keyboard.
 *
 * Visibility rules:
 *   - Shown when the most recent timeline entry is a *completed* assistant
 *     message (not streaming) and the user hasn't started typing.
 *   - Hidden while the assistant is typing, when the input has text,
 *     or when there's no active conversation.
 *
 * The chips are context-aware: if the last assistant message or recent tool
 * activity hints at errors, code changes, or questions, the suggestions
 * adapt accordingly.
 */

import React, { useMemo } from 'react'
import { Text, ScrollView, Pressable, StyleSheet } from 'react-native'
import Reanimated, {
  FadeInUp,
  FadeOutDown,
  SlideOutDown,
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  FadeIn
} from 'react-native-reanimated'
import {
  MessageSquare,
  Zap,
  FileText,
  RotateCcw,
  ArrowRight,
  Wrench,
  FlaskConical,
  Sparkles,
  GitPullRequest,
  X
} from 'lucide-react-native'
import { C, BorderRadius, FontSize, FontWeight, Spacing } from './Colors'
import { hapticLight } from './Utils'
import type { TimelineEntry } from './TimelineTypes'

// ── Types ─────────────────────────────────────────────────────────────

interface QuickReply {
  label: string
  message: string
  icon: React.ReactNode
}

interface QuickRepliesProps {
  timeline: TimelineEntry[]
  isTyping: boolean
  inputMessage: string
  isConnected: boolean
  currentConversationId: string | null
  onQuickReply: (text: string) => void
}

// ── Context detection ─────────────────────────────────────────────────

type ReplyContext = 'error' | 'tools' | 'question' | 'code' | 'default'

const ICON_SIZE = 12
const ICON_STROKE = 2

function detectContext(
  lastAssistant: string,
  recentEntries: TimelineEntry[]
): ReplyContext {
  const lower = lastAssistant.toLowerCase()

  // Error context: assistant mentioned errors, failures, exceptions
  if (
    /\b(error|exception|failed|failure|bug|issue|broken|crash|fix)\b/.test(
      lower
    )
  ) {
    return 'error'
  }

  // Tool context: recent tool activity (within last 5 entries)
  const hasRecentTools = recentEntries
    .slice(-8)
    .some((e) => e.type === 'tool_call' || e.type === 'tool_result')
  if (hasRecentTools) {
    return 'tools'
  }

  // Question context: assistant is asking the user something
  if (
    /\?\s*$/.test(lastAssistant.trim()) ||
    /\b(would you like|do you want|should i|shall i|which|prefer)\b/.test(lower)
  ) {
    return 'question'
  }

  // Code context: code blocks or technical content
  if (
    /```/.test(lastAssistant) ||
    /\b(function|const|import|class)\b/.test(lower)
  ) {
    return 'code'
  }

  return 'default'
}

function getChipsForContext(context: ReplyContext): QuickReply[] {
  switch (context) {
    case 'error':
      return [
        {
          label: 'Fix it',
          message: 'Fix this error',
          icon: (
            <Wrench
              size={ICON_SIZE}
              color={C.accent}
              strokeWidth={ICON_STROKE}
            />
          )
        },
        {
          label: 'Explain',
          message: 'Explain what went wrong and why',
          icon: (
            <MessageSquare
              size={ICON_SIZE}
              color={C.accent}
              strokeWidth={ICON_STROKE}
            />
          )
        },
        {
          label: 'Try again',
          message: 'Try a different approach',
          icon: (
            <RotateCcw
              size={ICON_SIZE}
              color={C.accent}
              strokeWidth={ICON_STROKE}
            />
          )
        }
      ]

    case 'tools':
      return [
        {
          label: 'Continue',
          message: 'Continue',
          icon: (
            <ArrowRight
              size={ICON_SIZE}
              color={C.accent}
              strokeWidth={ICON_STROKE}
            />
          )
        },
        {
          label: 'Run tests',
          message: 'Run the tests',
          icon: (
            <FlaskConical
              size={ICON_SIZE}
              color={C.accent}
              strokeWidth={ICON_STROKE}
            />
          )
        },
        {
          label: 'Make PR',
          message: 'Create a pull request for the changes',
          icon: (
            <GitPullRequest
              size={ICON_SIZE}
              color={C.accent}
              strokeWidth={ICON_STROKE}
            />
          )
        },
        {
          label: 'Summarize',
          message: 'Summarize the changes you made',
          icon: (
            <FileText
              size={ICON_SIZE}
              color={C.accent}
              strokeWidth={ICON_STROKE}
            />
          )
        }
      ]

    case 'question':
      return [
        {
          label: 'Yes',
          message: 'Yes',
          icon: (
            <Zap size={ICON_SIZE} color={C.accent} strokeWidth={ICON_STROKE} />
          )
        },
        {
          label: 'No',
          message: 'No',
          icon: (
            <X size={ICON_SIZE} color={C.accent} strokeWidth={ICON_STROKE} />
          )
        },
        {
          label: 'Explain options',
          message: 'Explain the options in more detail',
          icon: (
            <MessageSquare
              size={ICON_SIZE}
              color={C.accent}
              strokeWidth={ICON_STROKE}
            />
          )
        }
      ]

    case 'code':
      return [
        {
          label: 'Run it',
          message: 'Run it',
          icon: (
            <Zap size={ICON_SIZE} color={C.accent} strokeWidth={ICON_STROKE} />
          )
        },
        {
          label: 'Explain',
          message: 'Explain this code',
          icon: (
            <MessageSquare
              size={ICON_SIZE}
              color={C.accent}
              strokeWidth={ICON_STROKE}
            />
          )
        },
        {
          label: 'Improve',
          message: 'Suggest improvements',
          icon: (
            <Sparkles
              size={ICON_SIZE}
              color={C.accent}
              strokeWidth={ICON_STROKE}
            />
          )
        }
      ]

    default:
      return [
        {
          label: 'Continue',
          message: 'Continue',
          icon: (
            <ArrowRight
              size={ICON_SIZE}
              color={C.accent}
              strokeWidth={ICON_STROKE}
            />
          )
        },
        {
          label: 'Elaborate',
          message: 'Can you elaborate on that?',
          icon: (
            <MessageSquare
              size={ICON_SIZE}
              color={C.accent}
              strokeWidth={ICON_STROKE}
            />
          )
        },
        {
          label: 'Summarize',
          message: 'Summarize this concisely',
          icon: (
            <FileText
              size={ICON_SIZE}
              color={C.accent}
              strokeWidth={ICON_STROKE}
            />
          )
        }
      ]
  }
}

// ── Chip component ────────────────────────────────────────────────────

const QuickReplyChip = React.memo(function QuickReplyChip({
  reply,
  onPress,
  index
}: {
  reply: QuickReply
  onPress: (text: string) => void
  index: number
}) {
  const scale = useSharedValue(1)
  const scaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }]
  }))

  const handlePressIn = (): void => {
    scale.value = withSpring(0.93, { damping: 20, stiffness: 400 })
  }

  const handlePressOut = (): void => {
    scale.value = withSpring(1, { damping: 20, stiffness: 300 })
  }

  const handlePress = (): void => {
    hapticLight()
    onPress(reply.message)
  }

  return (
    <Reanimated.View
      entering={FadeInUp.duration(250).delay(index * 60)}
      exiting={FadeOutDown.duration(150)}
    >
      <Reanimated.View style={scaleStyle}>
        <Pressable
          style={styles.chip}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          onPress={handlePress}
          accessibilityRole='button'
          accessibilityLabel={`Quick reply: ${reply.label}`}
          accessibilityHint={`Sends "${reply.message}"`}
        >
          {reply.icon}
          <Text style={styles.chipText}>{reply.label}</Text>
        </Pressable>
      </Reanimated.View>
    </Reanimated.View>
  )
})

// ── Main component ────────────────────────────────────────────────────

export const QuickReplies = React.memo(function QuickReplies({
  timeline,
  isTyping,
  inputMessage,
  isConnected,
  currentConversationId,
  onQuickReply
}: QuickRepliesProps): React.JSX.Element | null {
  // Determine if we should show quick replies
  const chips = useMemo(() => {
    // Don't show while assistant is typing, user is typing, or disconnected
    if (isTyping || inputMessage.length > 0 || !isConnected) return null
    if (!currentConversationId || timeline.length === 0) return null

    // Find the last non-empty content entry
    let lastAssistantContent = ''
    let foundAssistant = false
    for (let i = timeline.length - 1; i >= 0; i--) {
      const entry = timeline[i]

      // If the user sent a message more recently than the assistant, don't show chips
      if (entry.type === 'user_message') break

      if (
        entry.type === 'assistant_text' &&
        !entry.isStreaming &&
        entry.content.trim()
      ) {
        lastAssistantContent = entry.content
        foundAssistant = true
        break
      }
    }

    if (!foundAssistant) return null

    const context = detectContext(lastAssistantContent, timeline)
    return getChipsForContext(context)
  }, [timeline, isTyping, inputMessage, isConnected, currentConversationId])

  if (!chips) return null

  return (
    <Reanimated.View
      style={styles.container}
      entering={FadeIn.duration(200)}
      exiting={SlideOutDown.duration(160)}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps='handled'
      >
        {chips.map((chip, index) => (
          <QuickReplyChip
            key={chip.label}
            reply={chip}
            onPress={onQuickReply}
            index={index}
          />
        ))}
      </ScrollView>
    </Reanimated.View>
  )
})

// ── Styles ────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    backgroundColor: C.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border,
    paddingVertical: Spacing.sm
  },
  scrollContent: {
    paddingHorizontal: 14,
    gap: Spacing.sm
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: BorderRadius.pill,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  chipText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
    color: C.textSecondary,
    letterSpacing: 0.2
  }
})
