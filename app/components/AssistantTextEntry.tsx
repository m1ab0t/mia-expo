import React, { useState, useCallback, useEffect, type FC } from 'react'
import {
  View,
  Text,
  Animated,
  Linking,
  StyleSheet,
  Pressable
} from 'react-native'
import Reanimated, {
  FadeIn,
  FadeOut,
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  cancelAnimation,
  Easing
} from 'react-native-reanimated'
import Clipboard from '@react-native-clipboard/clipboard'
import Markdown from 'react-native-markdown-display'
import { AlertCircle, Bookmark, Check } from 'lucide-react-native'
import {
  C,
  Spacing,
  FontSize,
  FontWeight,
  BorderRadius,
  getDensity,
  type LayoutDensityOption
} from './Colors'
import { getMarkdownStyles, autoLinkify, markdownRules } from './MarkdownStyles'
import type { FontSizeOption } from './MarkdownStyles'
import {
  useRelativeTime,
  formatAbsoluteTime,
  hapticLight,
  hapticSuccess,
  hapticWarning,
  COPY_FEEDBACK_DURATION,
  useDoubleTap
} from './Utils'
import { showToast } from './Toast'
import type { TimelineEntry } from './TimelineTypes'

// ── Streaming cursor ──────────────────────────────────────────────────
// A pulsing accent bar that appears inline after the last line of text
// while the assistant is still streaming. Gives a clear visual cue that
// the response is still arriving — even when the TypingIndicator at the
// bottom of the chat has been scrolled out of view.

const StreamingCursor: FC = React.memo(function StreamingCursor() {
  const opacity = useSharedValue(1)

  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.2, { duration: 500, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 500, easing: Easing.inOut(Easing.ease) })
      ),
      -1
    )
    return () => cancelAnimation(opacity)
  }, [opacity])

  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value }))

  return <Reanimated.View style={[streamingStyles.cursor, animStyle]} />
})

export const AssistantTextEntry: FC<{
  entry: TimelineEntry
  onLongPress?: (entry: TimelineEntry) => void
  isSelected?: boolean
  fontSize?: FontSizeOption
  /** Layout density — controls vertical spacing and padding. */
  density?: LayoutDensityOption
  /** Whether this message has been bookmarked by the user. */
  isBookmarked?: boolean
}> = React.memo(function AssistantTextEntry({
  entry,
  onLongPress,
  isSelected,
  fontSize = 'medium',
  density = 'comfortable',
  isBookmarked
}) {
  const densityCfg = getDensity(density)
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const [isPressed, setIsPressed] = useState(false)
  const [showAbsoluteTime, setShowAbsoluteTime] = useState(false)
  const relativeTime = useRelativeTime(new Date(entry.timestamp))

  const handleCopy = useCallback(async (): Promise<void> => {
    hapticLight()
    try {
      await Clipboard.setString(entry.content)
      hapticSuccess()
      setCopied(true)
      setTimeout(() => setCopied(false), COPY_FEEDBACK_DURATION)
    } catch {
      hapticWarning()
      setCopyFailed(true)
      setTimeout(() => setCopyFailed(false), COPY_FEEDBACK_DURATION)
    }
  }, [entry.content])

  const handleLongPress = useCallback(() => {
    hapticLight()
    onLongPress?.(entry)
  }, [entry, onLongPress])

  const handlePress = useDoubleTap(handleCopy)
  const handlePressIn = useCallback(() => setIsPressed(true), [])
  const handlePressOut = useCallback(() => setIsPressed(false), [])

  const handleTimestampPress = useCallback(() => {
    hapticLight()
    setShowAbsoluteTime((prev) => !prev)
  }, [])

  return (
    <Pressable
      onPress={handlePress}
      onLongPress={handleLongPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      delayLongPress={500}
    >
      <Animated.View
        style={[
          styles.row,
          {
            marginVertical: densityCfg.entryGap - 1,
            paddingHorizontal: densityCfg.bubblePaddingH,
            paddingTop: densityCfg.bubblePaddingV - 4
          },
          isPressed && styles.rowPressed,
          isSelected && styles.rowSelected,
          {
            opacity: entry.fadeAnim,
            transform: [
              {
                translateY: entry.slideAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [10, 0]
                })
              }
            ]
          }
        ]}
      >
        <View>
          {entry.content ? (
            <Markdown
              style={getMarkdownStyles(fontSize)}
              rules={markdownRules}
              onLinkPress={(url) => {
                hapticLight()
                Linking.openURL(url).catch(() => {
                  showToast('Cannot open link on this device', 'error')
                })
                return false
              }}
            >
              {autoLinkify(entry.content)}
            </Markdown>
          ) : null}
          {entry.isStreaming && <StreamingCursor />}
        </View>

        <View style={styles.footer}>
          {isBookmarked && (
            <Reanimated.View
              entering={FadeIn.duration(200)}
              exiting={FadeOut.duration(150)}
            >
              <Bookmark
                size={10}
                color={C.warning}
                fill={C.warning}
                strokeWidth={2}
              />
            </Reanimated.View>
          )}
          {entry.isStreaming ? (
            <Text
              style={styles.streamingText}
              accessibilityLabel='Response is streaming'
            >
              Streaming…
            </Text>
          ) : (
            <Pressable
              onPress={handleTimestampPress}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole='button'
              accessibilityLabel={
                showAbsoluteTime ? 'Show relative time' : 'Show exact time'
              }
              accessibilityHint='Tap to toggle between relative and absolute time'
            >
              <Text style={styles.timeText}>
                {showAbsoluteTime
                  ? formatAbsoluteTime(new Date(entry.timestamp))
                  : relativeTime}
              </Text>
            </Pressable>
          )}
          {copied && (
            <Reanimated.View
              style={styles.copiedBadge}
              entering={FadeIn.duration(200)}
              exiting={FadeOut.duration(150)}
            >
              <Check size={10} color={C.success} strokeWidth={2.5} />
              <Text style={styles.copiedText}>Copied</Text>
            </Reanimated.View>
          )}
          {copyFailed && (
            <Reanimated.View
              style={styles.copyFailedBadge}
              entering={FadeIn.duration(200)}
              exiting={FadeOut.duration(150)}
            >
              <AlertCircle size={10} color={C.error} strokeWidth={2.5} />
              <Text style={styles.copyFailedText}>Failed</Text>
            </Reanimated.View>
          )}
        </View>
      </Animated.View>
    </Pressable>
  )
})

// ── Streaming cursor styles ─────────────────────────────────────────

const streamingStyles = StyleSheet.create({
  cursor: {
    width: 2,
    height: 16,
    borderRadius: 1,
    backgroundColor: C.accent,
    marginTop: 2,
    marginBottom: 2
  }
})

const styles = StyleSheet.create({
  row: {
    marginVertical: 2,
    paddingHorizontal: Spacing.lg,
    paddingTop: 6,
    paddingBottom: 2,
    alignSelf: 'stretch'
  },
  rowPressed: {
    opacity: 0.7
  },
  rowSelected: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)'
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 6,
    marginTop: 4
  },
  timeText: {
    fontSize: FontSize.sm,
    color: C.textMuted,
    letterSpacing: 0.3
  },
  streamingText: {
    fontSize: FontSize.sm,
    color: C.accentDim,
    letterSpacing: 0.3
  },
  copiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
    backgroundColor: 'rgba(74, 222, 128, 0.12)'
  },
  copiedText: {
    fontSize: 10,
    fontWeight: FontWeight.semibold,
    color: C.success,
    letterSpacing: 0.5
  },
  copyFailedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
    backgroundColor: 'rgba(239, 68, 68, 0.12)'
  },
  copyFailedText: {
    fontSize: 10,
    fontWeight: FontWeight.semibold,
    color: C.error,
    letterSpacing: 0.5
  }
})
