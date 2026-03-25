import React, { useMemo, type FC } from 'react'
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Animated as RNAnimated
} from 'react-native'
import Reanimated, { FadeIn } from 'react-native-reanimated'
import { X, Copy, CheckCircle2, AlertCircle, Code2 } from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Clipboard from '@react-native-clipboard/clipboard'
import {
  C,
  FontSize,
  FontWeight,
  BorderRadius,
  Spacing,
  MonoFont
} from './Colors'
import { hapticLight, hapticSuccess, hapticWarning } from './Utils'
import { useSheetSwipeDismiss } from '../hooks/useSheetSwipeDismiss'
import type { TimelineEntry } from './TimelineTypes'

// ── Main component ────────────────────────────────────────────────────

interface MessageRawSheetProps {
  entry: TimelineEntry | null
  onClose: () => void
}

export const MessageRawSheet: FC<MessageRawSheetProps> = ({
  entry,
  onClose
}) => {
  const insets = useSafeAreaInsets()
  const { panHandlers, translateY } = useSheetSwipeDismiss(onClose)

  const [copied, setCopied] = React.useState(false)
  const [failed, setFailed] = React.useState(false)
  const copyTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null
  )
  const failedTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null
  )

  // Clean up on unmount
  React.useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current)
      if (failedTimeoutRef.current) clearTimeout(failedTimeoutRef.current)
    }
  }, [])

  const rawJson = useMemo(() => {
    if (!entry) return ''
    // Strip internal React Native rendering fields — Animated.Value refs and
    // ephemeral renderer flags are meaningless noise for a user looking at
    // message data. We destructure them out so they never reach JSON.stringify.
    const {
      fadeAnim: _fadeAnim,
      slideAnim: _slideAnim,
      isStreaming: _isStreaming,
      isQueued: _isQueued,
      isHistory: _isHistory,
      ...displayEntry
    } = entry
    // Inline-expand the `metadata` field: it's stored as an escaped JSON string
    // in the entry, but showing it as a nested object is far more readable.
    let cleanEntry: Record<string, unknown> = { ...displayEntry }
    if (
      typeof displayEntry.metadata === 'string' &&
      displayEntry.metadata.trim().startsWith('{')
    ) {
      try {
        cleanEntry = {
          ...displayEntry,
          metadata: JSON.parse(displayEntry.metadata)
        }
      } catch {
        // leave as escaped string if parsing fails
      }
    }
    return JSON.stringify(cleanEntry, null, 2)
  }, [entry])

  const handleCopy = (): void => {
    // Two-phase haptic: light click on press, success confirmation after write.
    hapticLight()
    try {
      Clipboard.setString(rawJson)
      hapticSuccess()
      setCopied(true)
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current)
      copyTimeoutRef.current = setTimeout(() => setCopied(false), 1500)
    } catch {
      hapticWarning()
      setFailed(true)
      if (failedTimeoutRef.current) clearTimeout(failedTimeoutRef.current)
      failedTimeoutRef.current = setTimeout(() => setFailed(false), 1500)
    }
  }

  if (!entry) return null

  return (
    <Modal
      visible
      transparent
      animationType='none'
      onRequestClose={() => {
        hapticLight()
        onClose()
      }}
      statusBarTranslucent
    >
      {/* Tap-outside backdrop — fades in */}
      <Reanimated.View entering={FadeIn.duration(200)} style={styles.backdrop}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          onPress={() => {
            hapticLight()
            onClose()
          }}
          activeOpacity={1}
          accessibilityLabel='Close raw data'
          accessibilityRole='button'
        />
      </Reanimated.View>

      {/* Outer shell — carries swipe-dismiss translateY */}
      <RNAnimated.View
        style={[styles.sheetOuter, { transform: [{ translateY }] }]}
      >
        {/* Bottom sheet — spring entrance */}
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
              <Code2 size={16} color={C.textMuted} strokeWidth={2} />
              <Text style={styles.title}>Raw Data</Text>
            </View>
            <View style={styles.headerRight}>
              <TouchableOpacity
                onPress={handleCopy}
                style={[
                  styles.iconBtn,
                  copied && styles.iconBtnActive,
                  failed && styles.iconBtnFailed
                ]}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel={
                  copied ? 'Copied' : failed ? 'Copy failed' : 'Copy raw JSON'
                }
                accessibilityRole='button'
              >
                {copied ? (
                  <CheckCircle2
                    size={15}
                    color={C.statusSuccess}
                    strokeWidth={2}
                  />
                ) : failed ? (
                  <AlertCircle size={15} color={C.error} strokeWidth={2} />
                ) : (
                  <Copy size={15} color={C.textSecondary} strokeWidth={2} />
                )}
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  hapticLight()
                  onClose()
                }}
                style={styles.iconBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel='Close'
                accessibilityRole='button'
              >
                <X size={18} color={C.textSecondary} strokeWidth={2} />
              </TouchableOpacity>
            </View>
          </View>

          {/* JSON content — outer scroll is vertical, inner is horizontal so
            long lines don't word-wrap in the monospace block */}
          <ScrollView
            bounces
            showsVerticalScrollIndicator
            contentContainerStyle={styles.scrollContent}
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              bounces={false}
            >
              <Text style={styles.json} selectable>
                {rawJson}
              </Text>
            </ScrollView>
          </ScrollView>
        </Reanimated.View>
      </RNAnimated.View>
    </Modal>
  )
}

// ── Styles ────────────────────────────────────────────────────────────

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
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: BorderRadius.sm,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  iconBtnActive: {
    borderColor: C.statusSuccess
  },
  iconBtnFailed: {
    borderColor: C.error
  },
  scrollContent: {
    paddingBottom: 8
  },
  json: {
    fontFamily: MonoFont,
    fontSize: FontSize.sm,
    color: C.textSecondary,
    lineHeight: 18
  }
})
