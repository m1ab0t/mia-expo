import React, { useState, useMemo, useCallback, type FC } from 'react'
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
import {
  X,
  Copy,
  CheckCircle2,
  AlertCircle,
  Clock,
  Hash,
  AlignLeft,
  Type,
  MessageSquare,
  Layers
} from 'lucide-react-native'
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

// ── Helpers ───────────────────────────────────────────────────────────

function formatFullTimestamp(ts: number): string {
  const d = new Date(ts)
  return d.toLocaleString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}

function getTypeLabel(type: string): string {
  switch (type) {
    case 'user_message':
      return 'User Message'
    case 'assistant_text':
      return 'Assistant'
    case 'tool_call':
      return 'Tool Call'
    case 'tool_result':
      return 'Tool Result'
    case 'thinking':
      return 'Thinking'
    case 'status':
      return 'Status'
    case 'error':
      return 'Error'
    case 'route_info':
      return 'Route Info'
    default:
      return type.charAt(0).toUpperCase() + type.slice(1)
  }
}

function countWords(text: string): number {
  return text.trim() === '' ? 0 : text.trim().split(/\s+/).length
}

// ── Info row ──────────────────────────────────────────────────────────

interface InfoRowProps {
  icon: React.ReactNode
  label: string
  value: string
  mono?: boolean
  copyable?: boolean
}

const InfoRow: FC<InfoRowProps> = ({ icon, label, value, mono, copyable }) => {
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)

  const handleCopy = useCallback((): void => {
    // Two-phase haptic: light click on press, success confirmation after write.
    hapticLight()
    try {
      Clipboard.setString(value)
      hapticSuccess()
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      hapticWarning()
      setFailed(true)
      setTimeout(() => setFailed(false), 1500)
    }
  }, [value])

  return (
    <View style={rowStyles.row}>
      <View style={rowStyles.left}>
        {icon}
        <Text style={rowStyles.label}>{label}</Text>
      </View>
      <View style={rowStyles.right}>
        <Text
          style={[rowStyles.value, mono && rowStyles.valueMono]}
          numberOfLines={2}
          selectable
        >
          {value}
        </Text>
        {copyable && (
          <TouchableOpacity
            onPress={handleCopy}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={rowStyles.copyBtn}
            accessibilityLabel={
              copied ? 'Copied' : failed ? 'Copy failed' : `Copy ${label}`
            }
            accessibilityRole='button'
          >
            {copied ? (
              <CheckCircle2 size={13} color={C.success} strokeWidth={2} />
            ) : failed ? (
              <AlertCircle size={13} color={C.error} strokeWidth={2} />
            ) : (
              <Copy size={13} color={C.textMuted} strokeWidth={2} />
            )}
          </TouchableOpacity>
        )}
      </View>
    </View>
  )
}

// ── Badge row (flags) ─────────────────────────────────────────────────

interface BadgeRowProps {
  isHistory: boolean
  isQueued: boolean
  isStreaming: boolean
}

const BadgeRow: FC<BadgeRowProps> = ({ isHistory, isQueued, isStreaming }) => {
  const badges: Array<{ label: string; color: string }> = []
  if (isStreaming) badges.push({ label: 'Streaming', color: C.accent })
  if (isQueued) badges.push({ label: 'Queued', color: C.warning })
  if (isHistory) badges.push({ label: 'History', color: C.textMuted })

  if (badges.length === 0) return null

  return (
    <View style={badgeStyles.row}>
      <View style={badgeStyles.left}>
        <Layers size={14} color={C.textMuted} strokeWidth={2} />
        <Text style={badgeStyles.label}>Flags</Text>
      </View>
      <View style={badgeStyles.right}>
        {badges.map((b) => (
          <View
            key={b.label}
            style={[badgeStyles.badge, { borderColor: `${b.color}60` }]}
          >
            <Text style={[badgeStyles.badgeText, { color: b.color }]}>
              {b.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
}

// ── Divider ───────────────────────────────────────────────────────────

const Divider: FC = () => <View style={sheetStyles.divider} />

// ── Main component ────────────────────────────────────────────────────

interface MessageInfoSheetProps {
  entry: TimelineEntry | null
  onClose: () => void
}

export const MessageInfoSheet: FC<MessageInfoSheetProps> = ({
  entry,
  onClose
}) => {
  const insets = useSafeAreaInsets()
  const { panHandlers, translateY } = useSheetSwipeDismiss(onClose)

  const stats = useMemo(() => {
    if (!entry) return null
    const chars = entry.content.length
    const words = countWords(entry.content)
    return { chars, words }
  }, [entry])

  if (!entry || !stats) return null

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
      <Reanimated.View
        entering={FadeIn.duration(200)}
        style={sheetStyles.backdrop}
      >
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          onPress={() => {
            hapticLight()
            onClose()
          }}
          activeOpacity={1}
          accessibilityLabel='Close message info'
          accessibilityRole='button'
        />
      </Reanimated.View>

      {/* Outer shell — carries swipe-dismiss translateY */}
      <RNAnimated.View
        style={[sheetStyles.sheetOuter, { transform: [{ translateY }] }]}
      >
        {/* Bottom sheet — spring entrance */}
        <Reanimated.View
          entering={FadeIn.duration(200)}
          style={[
            sheetStyles.sheet,
            { paddingBottom: Math.max(insets.bottom, 16) }
          ]}
        >
          {/* Drag handle — swipe down to dismiss */}
          <View {...panHandlers} style={sheetStyles.handleZone}>
            <View style={sheetStyles.handle} />
          </View>

          {/* Header */}
          <View style={sheetStyles.header}>
            <Text style={sheetStyles.title}>Message Info</Text>
            <TouchableOpacity
              onPress={() => {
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
            {/* Type */}
            <InfoRow
              icon={
                <MessageSquare size={14} color={C.textMuted} strokeWidth={2} />
              }
              label='Type'
              value={getTypeLabel(entry.type)}
            />

            <Divider />

            {/* Timestamp */}
            <InfoRow
              icon={<Clock size={14} color={C.textMuted} strokeWidth={2} />}
              label='Time'
              value={formatFullTimestamp(entry.timestamp)}
            />

            <Divider />

            {/* Character count */}
            <InfoRow
              icon={<AlignLeft size={14} color={C.textMuted} strokeWidth={2} />}
              label='Characters'
              value={stats.chars.toLocaleString()}
              mono
            />

            <Divider />

            {/* Word count */}
            <InfoRow
              icon={<Type size={14} color={C.textMuted} strokeWidth={2} />}
              label='Words'
              value={stats.words.toLocaleString()}
              mono
            />

            <Divider />

            {/* Message ID */}
            <InfoRow
              icon={<Hash size={14} color={C.textMuted} strokeWidth={2} />}
              label='ID'
              value={entry.id}
              mono
              copyable
            />

            {/* Flags */}
            <BadgeRow
              isHistory={!!entry.isHistory}
              isQueued={!!entry.isQueued}
              isStreaming={!!entry.isStreaming}
            />
          </ScrollView>
        </Reanimated.View>
      </RNAnimated.View>
    </Modal>
  )
}

// ── Styles ────────────────────────────────────────────────────────────

const sheetStyles = StyleSheet.create({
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
    marginBottom: 16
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
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
    justifyContent: 'flex-end'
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
  copyBtn: {
    padding: 2
  }
})

const badgeStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.sm,
    marginTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm
  },
  label: {
    fontSize: FontSize.lg,
    color: C.textMuted,
    fontWeight: FontWeight.medium,
    letterSpacing: 0.2,
    minWidth: 80
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flexWrap: 'wrap',
    justifyContent: 'flex-end'
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.pill,
    borderWidth: 1,
    backgroundColor: C.surfaceLight
  },
  badgeText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    letterSpacing: 0.4
  }
})
