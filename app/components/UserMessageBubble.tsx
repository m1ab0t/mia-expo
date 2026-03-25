import React, { useState, useCallback, type FC } from 'react'
import {
  View,
  Text,
  Animated,
  Linking,
  StyleSheet,
  Dimensions,
  Pressable
} from 'react-native'
import Clipboard from '@react-native-clipboard/clipboard'
import Markdown from 'react-native-markdown-display'
import {
  AlertCircle,
  Bookmark,
  Check,
  Clock,
  RefreshCw
} from 'lucide-react-native'
import {
  C,
  BorderRadius,
  Spacing,
  FontSize,
  FontWeight,
  getDensity,
  type LayoutDensityOption
} from './Colors'
import {
  getBodyFontSize,
  getUserMarkdownStyles,
  autoLinkify,
  markdownRules
} from './MarkdownStyles'
import type { FontSizeOption } from './MarkdownStyles'
import { showToast } from './Toast'
import {
  formatRelativeTime,
  formatAbsoluteTime,
  hapticLight,
  hapticSuccess,
  hapticWarning,
  COPY_FEEDBACK_DURATION,
  useDoubleTap
} from './Utils'
import type { TimelineEntry } from './TimelineTypes'
import { HighlightedText } from './HighlightedText'

const { width: SCREEN_WIDTH } = Dimensions.get('window')
const MAX_BUBBLE_WIDTH = SCREEN_WIDTH * 0.78

export const UserMessageBubble: FC<{
  entry: TimelineEntry
  onLongPress?: (entry: TimelineEntry) => void
  isSelected?: boolean
  fontSize?: FontSizeOption
  /** Layout density — controls bubble padding and vertical spacing. */
  density?: LayoutDensityOption
  /** When provided, matching substrings are highlighted inline. */
  searchQuery?: string
  /** Whether this message has been bookmarked by the user. */
  isBookmarked?: boolean
  /** Called when the user taps "Tap to retry" on a failed message. */
  onRetry?: (entry: TimelineEntry) => void
}> = React.memo(function UserMessageBubble({
  entry,
  onLongPress,
  isSelected,
  fontSize = 'medium',
  density = 'comfortable',
  searchQuery,
  isBookmarked,
  onRetry
}) {
  const densityCfg = getDensity(density)
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const [isPressed, setIsPressed] = useState(false)
  const [showAbsoluteTime, setShowAbsoluteTime] = useState(false)

  const handleCopy = useCallback(async (): Promise<void> => {
    // Two-phase haptic: light click on press, success confirmation after write.
    // Matches the pattern in AssistantTextEntry, MessageActionBar, and CopyButton.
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
          styles.bubbleRow,
          {
            marginVertical: densityCfg.entryGap,
            opacity: entry.fadeAnim,
            transform: [
              {
                translateY: entry.slideAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [16, 0]
                })
              },
              {
                scale: entry.fadeAnim.interpolate({
                  inputRange: [0, 0.5, 1],
                  outputRange: [0.95, 1.0, 1]
                })
              }
            ]
          }
        ]}
      >
        <Animated.View
          style={[
            styles.bubble,
            {
              paddingVertical: densityCfg.bubblePaddingV,
              paddingHorizontal: densityCfg.bubblePaddingH
            },
            isPressed && styles.bubblePressed,
            isSelected && styles.bubbleSelected
          ]}
        >
          {searchQuery ? (
            <HighlightedText
              text={entry.content}
              query={searchQuery}
              style={[
                styles.text,
                {
                  fontSize: getBodyFontSize(fontSize),
                  lineHeight: Math.round(getBodyFontSize(fontSize) * 1.47)
                }
              ]}
              highlightStyle={styles.searchHighlight}
            />
          ) : (
            <Markdown
              style={getUserMarkdownStyles(fontSize)}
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
          )}
          <View style={styles.footer}>
            {isBookmarked && (
              <Bookmark
                size={10}
                color={C.warning}
                fill={C.warning}
                strokeWidth={2}
              />
            )}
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
                  : formatRelativeTime(new Date(entry.timestamp))}
              </Text>
            </Pressable>
            {copied && (
              <View style={styles.copiedBadge}>
                <Check size={10} color={C.success} strokeWidth={2.5} />
                <Text style={styles.copiedText}>Copied</Text>
              </View>
            )}
            {copyFailed && (
              <View style={styles.copyFailedBadge}>
                <AlertCircle size={10} color={C.error} strokeWidth={2.5} />
                <Text style={styles.copyFailedText}>Failed</Text>
              </View>
            )}
            {entry.isQueued && (
              <View style={styles.queuedBadge}>
                <Clock size={10} color={C.warning} strokeWidth={2} />
                <Text style={styles.queuedText}>Queued</Text>
              </View>
            )}
            {entry.isSendFailed && (
              <Pressable
                style={styles.failedBadge}
                onPress={() => {
                  hapticLight()
                  onRetry?.(entry)
                }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole='button'
                accessibilityLabel='Retry sending message'
              >
                <AlertCircle size={10} color={C.error} strokeWidth={2} />
                <Text style={styles.failedText}>Failed</Text>
                {onRetry && (
                  <>
                    <View style={styles.failedDivider} />
                    <RefreshCw size={10} color={C.error} strokeWidth={2} />
                    <Text style={styles.failedText}>Retry</Text>
                  </>
                )}
              </Pressable>
            )}
          </View>
        </Animated.View>
      </Animated.View>
    </Pressable>
  )
})

const styles = StyleSheet.create({
  bubbleRow: {
    marginVertical: 3,
    maxWidth: MAX_BUBBLE_WIDTH,
    alignSelf: 'flex-end'
  },
  bubble: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    borderRadius: BorderRadius.xl,
    borderBottomRightRadius: 6,
    backgroundColor: C.userBubble,
    shadowColor: C.userBubble,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 3
  },
  bubblePressed: {
    backgroundColor: C.userBubbleHi
  },
  bubbleSelected: {
    backgroundColor: C.userBubbleHi,
    borderWidth: 2,
    borderColor: C.accent
  },
  text: {
    fontSize: 15,
    lineHeight: 22,
    letterSpacing: 0.1,
    color: C.textPrimary
  },
  searchHighlight: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    color: '#fff',
    fontWeight: FontWeight.semibold,
    borderRadius: 2
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    marginTop: 4
  },
  timeText: {
    fontSize: FontSize.sm,
    color: 'rgba(255,255,255,0.5)',
    letterSpacing: 0.3
  },
  copiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
    backgroundColor: 'rgba(74, 222, 128, 0.15)'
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
    backgroundColor: 'rgba(239, 68, 68, 0.15)'
  },
  copyFailedText: {
    fontSize: 10,
    fontWeight: FontWeight.semibold,
    color: C.error,
    letterSpacing: 0.5
  },
  queuedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
    backgroundColor: 'rgba(245, 158, 11, 0.15)'
  },
  queuedText: {
    fontSize: 10,
    fontWeight: FontWeight.semibold,
    color: C.warning,
    letterSpacing: 0.5
  },
  failedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
    backgroundColor: 'rgba(239, 68, 68, 0.15)'
  },
  failedText: {
    fontSize: 10,
    fontWeight: FontWeight.semibold,
    color: C.error,
    letterSpacing: 0.5
  },
  failedDivider: {
    width: 1,
    height: 10,
    backgroundColor: 'rgba(239, 68, 68, 0.3)',
    marginHorizontal: 2
  }
})
