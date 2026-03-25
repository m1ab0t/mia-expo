import React, { useCallback, useMemo, type FC } from 'react'
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Animated as RNAnimated
} from 'react-native'
import Reanimated, { FadeIn } from 'react-native-reanimated'
import {
  X,
  Bookmark,
  User,
  Bot,
  BookmarkX,
  Brain,
  AlertTriangle,
  Terminal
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
import { hapticLight, useRelativeTime } from './Utils'
import { useSheetSwipeDismiss } from '../hooks/useSheetSwipeDismiss'
import type {
  TimelineEntry,
  ToolCallMetadata,
  ToolResultMetadata
} from './TimelineTypes'
import { parseMetadata } from './TimelineTypes'

// ── Types ────────────────────────────────────────────────────────────

interface BookmarkItem {
  entry: TimelineEntry
  preview: string
}

interface BookmarksSheetProps {
  visible: boolean
  timeline: TimelineEntry[]
  bookmarkedIds: ReadonlySet<string>
  onClose: () => void
  /** Called when the user taps a bookmark to navigate to it. */
  onNavigate: (entryId: string) => void
  /** Called to remove a bookmark. */
  onRemoveBookmark: (entryId: string) => void
}

// ── Helpers ──────────────────────────────────────────────────────────

const MAX_PREVIEW_LENGTH = 120

function truncate(text: string, max: number): string {
  const clean = text.replace(/\n+/g, ' ').trim()
  if (clean.length <= max) return clean
  return clean.slice(0, max).trimEnd() + '…'
}

/**
 * Extract a meaningful preview from any timeline entry.
 *
 * For tool_call / tool_result the raw `.content` is just the tool name
 * (e.g. "BashTool") which is useless as a preview. Pull the command,
 * description, or result from metadata instead.
 */
function getEntryPreview(entry: TimelineEntry): string {
  if (entry.type === 'tool_call') {
    const meta = parseMetadata<ToolCallMetadata>(entry)
    return truncate(
      meta?.command ?? meta?.description ?? meta?.toolInput ?? entry.content,
      MAX_PREVIEW_LENGTH
    )
  }
  if (entry.type === 'tool_result') {
    const meta = parseMetadata<ToolResultMetadata>(entry)
    return truncate(meta?.toolResult ?? entry.content, MAX_PREVIEW_LENGTH)
  }
  return truncate(entry.content, MAX_PREVIEW_LENGTH)
}

// ── BookmarkRow ─────────────────────────────────────────────────────

function getBookmarkMeta(
  type: string,
  entry?: TimelineEntry
): {
  Icon: typeof User
  label: string
  color: string
} {
  switch (type) {
    case 'user_message':
      return { Icon: User, label: 'You', color: C.textSecondary }
    case 'thinking':
      return { Icon: Brain, label: 'Thinking', color: C.thinking }
    case 'error':
      return { Icon: AlertTriangle, label: 'Error', color: C.error }
    case 'tool_call': {
      const meta = entry ? parseMetadata<ToolCallMetadata>(entry) : null
      const name = meta?.toolName ?? 'Tool'
      return { Icon: Terminal, label: name, color: C.accent }
    }
    case 'tool_result': {
      const meta = entry ? parseMetadata<ToolResultMetadata>(entry) : null
      const name = meta?.toolName ?? 'Result'
      return { Icon: Terminal, label: name, color: C.statusSuccess }
    }
    default:
      return { Icon: Bot, label: 'Mia', color: C.accent }
  }
}

const BookmarkRow: FC<{
  item: BookmarkItem
  onNavigate: (entryId: string) => void
  onRemove: (entryId: string) => void
}> = React.memo(({ item, onNavigate, onRemove }) => {
  const {
    Icon,
    label: roleLabel,
    color: iconColor
  } = getBookmarkMeta(item.entry.type, item.entry)
  const timeStr = useRelativeTime(new Date(item.entry.timestamp))

  return (
    <TouchableOpacity
      style={styles.row}
      onPress={() => {
        hapticLight()
        onNavigate(item.entry.id)
      }}
      onLongPress={() => {
        hapticLight()
        onRemove(item.entry.id)
      }}
      activeOpacity={0.7}
      accessibilityRole='button'
      accessibilityLabel={`${roleLabel}: ${item.preview}`}
      accessibilityHint='Tap to scroll to message, long press to remove bookmark'
    >
      <View style={styles.rowIcon}>
        <Icon size={14} color={iconColor} strokeWidth={2} />
      </View>
      <View style={styles.rowContent}>
        <View style={styles.rowHeader}>
          <Text style={styles.rowRole}>{roleLabel}</Text>
          <Text style={styles.rowTime}>{timeStr}</Text>
        </View>
        <Text style={styles.rowPreview} numberOfLines={2}>
          {item.preview}
        </Text>
      </View>
      <View style={styles.rowBookmark}>
        <Bookmark
          size={12}
          color={C.warning}
          strokeWidth={2}
          fill={C.warning}
        />
      </View>
    </TouchableOpacity>
  )
})

// ── Empty state ─────────────────────────────────────────────────────

const EmptyState: FC = () => (
  <View style={styles.emptyWrap}>
    <BookmarkX size={32} color={C.textMuted} strokeWidth={1.5} />
    <Text style={styles.emptyTitle}>No bookmarks yet</Text>
    <Text style={styles.emptyHint}>
      Long-press a message and tap the bookmark icon to save it here.
    </Text>
  </View>
)

// ── Main component ──────────────────────────────────────────────────

export const BookmarksSheet: FC<BookmarksSheetProps> = ({
  visible,
  timeline,
  bookmarkedIds,
  onClose,
  onNavigate,
  onRemoveBookmark
}) => {
  const insets = useSafeAreaInsets()
  const { panHandlers, translateY } = useSheetSwipeDismiss(onClose)

  const bookmarks = useMemo<BookmarkItem[]>(() => {
    if (bookmarkedIds.size === 0) return []
    const bookmarkableTypes = new Set([
      'user_message',
      'assistant_text',
      'thinking',
      'error',
      'tool_call',
      'tool_result'
    ])
    return timeline
      .filter((e) => bookmarkedIds.has(e.id) && bookmarkableTypes.has(e.type))
      .map((entry) => ({
        entry,
        preview: getEntryPreview(entry)
      }))
  }, [timeline, bookmarkedIds])

  const handleCloseWithHaptic = useCallback((): void => {
    hapticLight()
    onClose()
  }, [onClose])

  const handleNavigate = useCallback(
    (entryId: string): void => {
      onNavigate(entryId)
      onClose()
    },
    [onNavigate, onClose]
  )

  const keyExtractor = useCallback(
    (item: BookmarkItem): string => item.entry.id,
    []
  )

  const renderItem = useCallback(
    ({ item }: { item: BookmarkItem }): React.JSX.Element => (
      <BookmarkRow
        item={item}
        onNavigate={handleNavigate}
        onRemove={onRemoveBookmark}
      />
    ),
    [handleNavigate, onRemoveBookmark]
  )

  const renderSeparator = useCallback(
    (): React.JSX.Element => <View style={styles.separator} />,
    []
  )

  return (
    <Modal
      visible={visible}
      transparent
      animationType='none'
      onRequestClose={handleCloseWithHaptic}
      statusBarTranslucent
    >
      {/* Backdrop */}
      <Reanimated.View entering={FadeIn.duration(200)} style={styles.backdrop}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          onPress={handleCloseWithHaptic}
          activeOpacity={1}
          accessibilityLabel='Close bookmarks'
          accessibilityRole='button'
        />
      </Reanimated.View>

      {/* Outer shell — carries the swipe-dismiss translateY */}
      <RNAnimated.View
        style={[styles.sheetOuter, { transform: [{ translateY }] }]}
      >
        {/* Bottom sheet — carries the spring entrance animation */}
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
              <Bookmark
                size={18}
                color={C.warning}
                strokeWidth={2}
                fill={C.warning}
              />
              <Text style={styles.title}>
                Bookmarks
                {bookmarks.length > 0 && (
                  <Text style={styles.titleCount}> · {bookmarks.length}</Text>
                )}
              </Text>
            </View>
            <TouchableOpacity
              onPress={handleCloseWithHaptic}
              style={styles.closeBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel='Close'
              accessibilityRole='button'
            >
              <X size={18} color={C.textSecondary} strokeWidth={2} />
            </TouchableOpacity>
          </View>

          {/* Content */}
          {bookmarks.length === 0 ? (
            <EmptyState />
          ) : (
            <FlatList
              data={bookmarks}
              keyExtractor={keyExtractor}
              renderItem={renderItem}
              ItemSeparatorComponent={renderSeparator}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.listContent}
              bounces={bookmarks.length > 5}
            />
          )}
        </Reanimated.View>
      </RNAnimated.View>
    </Modal>
  )
}

// ── Styles ───────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)'
  },
  sheetOuter: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    maxHeight: '80%'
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
    flex: 1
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
    marginBottom: Spacing.lg,
    gap: Spacing.md
  },
  headerLeft: {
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
  titleCount: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.regular,
    color: C.textMuted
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
    paddingBottom: Spacing.sm
  },

  // ── Row ─────────────────────────────────────────────────────────
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: Spacing.md,
    gap: Spacing.md
  },
  rowIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1
  },
  rowContent: {
    flex: 1,
    gap: 3
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  rowRole: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: C.textPrimary,
    letterSpacing: 0.2
  },
  rowTime: {
    fontSize: FontSize.sm,
    color: C.textMuted,
    fontFamily: MonoFont,
    letterSpacing: 0.3
  },
  rowPreview: {
    fontSize: FontSize.md,
    color: C.textSecondary,
    lineHeight: 17,
    letterSpacing: 0.1
  },
  rowBookmark: {
    marginTop: 4,
    opacity: 0.6
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: C.border
  },

  // ── Empty ───────────────────────────────────────────────────────
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
    gap: Spacing.sm
  },
  emptyTitle: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.semibold,
    color: C.textSecondary,
    letterSpacing: 0.2,
    marginTop: Spacing.sm
  },
  emptyHint: {
    fontSize: FontSize.md,
    color: C.textMuted,
    textAlign: 'center',
    lineHeight: 18,
    letterSpacing: 0.1,
    maxWidth: 240
  }
})
