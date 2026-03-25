import React, {
  useRef,
  useEffect,
  useState,
  useMemo,
  useCallback,
  type FC
} from 'react'
import {
  View,
  Text,
  StyleSheet,
  Platform,
  TouchableOpacity,
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent
} from 'react-native'
import Reanimated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming
} from 'react-native-reanimated'
import { ArrowDown, ScrollText } from 'lucide-react-native'
import { C, BorderRadius, Spacing } from './Colors'
import { formatTime, hapticLight } from './Utils'
import type { LogEntry, LogLevel } from './Types'

// ─── Level Config ─────────────────────────────────────────────────────

const LEVEL_COLORS: Record<LogLevel, string> = {
  error: C.error,
  warn: C.warning,
  success: C.statusSuccess,
  info: C.textSecondary,
  debug: C.textMuted
}

const LEVEL_LABELS: Record<LogLevel, string> = {
  error: 'ERR',
  warn: 'WRN',
  success: 'OK',
  info: 'INF',
  debug: 'DBG'
}

// Known source prefixes and their colors
const SOURCE_COLORS: [RegExp, string][] = [
  [/^\[P2P\]/, C.accent],
  [/^\[Backend\]/, C.userBlue],
  [/^\[classifier\]/, C.thinking],
  [/^\[agent\]/, C.statusSuccess],
  [/^\[tool-retry\]/, C.warning],
  [/^\[Compaction\]/, C.thinking]
]

function parseSource(
  message: string
): { source: string; body: string; color: string } | null {
  for (const [pattern, color] of SOURCE_COLORS) {
    const match = message.match(pattern)
    if (match) {
      return {
        source: match[0],
        body: message.slice(match[0].length).trimStart(),
        color
      }
    }
  }
  // Generic bracket prefix
  const generic = message.match(/^\[[\w-]+\]/)
  if (generic) {
    return {
      source: generic[0],
      body: message.slice(generic[0].length).trimStart(),
      color: C.textMuted
    }
  }
  return null
}

// ─── Filter Bar ───────────────────────────────────────────────────────

const FILTER_LEVELS: (LogLevel | 'all')[] = [
  'all',
  'error',
  'warn',
  'success',
  'info',
  'debug'
]

const FilterBar: FC<{
  active: LogLevel | 'all'
  counts: Record<LogLevel | 'all', number>
  onSelect: (level: LogLevel | 'all') => void
}> = ({ active, counts, onSelect }) => (
  <View style={styles.filterBar}>
    {FILTER_LEVELS.map((level) => {
      const isActive = active === level
      const color = level === 'all' ? C.textPrimary : LEVEL_COLORS[level]
      return (
        <TouchableOpacity
          key={level}
          style={[
            styles.filterPill,
            isActive && {
              backgroundColor: color + '22',
              borderColor: color + '55'
            }
          ]}
          onPress={() => {
            hapticLight()
            onSelect(level)
          }}
          activeOpacity={0.7}
        >
          <Text
            style={[
              styles.filterPillText,
              { color: isActive ? color : C.textMuted }
            ]}
          >
            {level === 'all' ? 'ALL' : LEVEL_LABELS[level]}
          </Text>
          {counts[level] > 0 && (
            <Text
              style={[
                styles.filterCount,
                { color: isActive ? color : C.textMuted }
              ]}
            >
              {counts[level]}
            </Text>
          )}
        </TouchableOpacity>
      )
    })}
  </View>
)

// ─── Log Row ──────────────────────────────────────────────────────────

const LogRow: FC<{ log: LogEntry }> = React.memo(({ log }) => {
  const levelColor = LEVEL_COLORS[log.level] || C.textSecondary
  const parsed = parseSource(log.message)

  return (
    <View style={styles.logEntry}>
      <View style={styles.logMeta}>
        <Text style={styles.logTimestamp}>
          {formatTime(log.timestamp, true)}
        </Text>
        <Text style={[styles.logLevel, { color: levelColor }]}>
          {LEVEL_LABELS[log.level] || log.level.toUpperCase()}
        </Text>
      </View>
      <Text style={styles.logMessage} selectable>
        {parsed ? (
          <>
            <Text style={{ color: parsed.color }}>{parsed.source}</Text>{' '}
            <Text style={{ color: levelColor }}>{parsed.body}</Text>
          </>
        ) : (
          <Text style={{ color: levelColor }}>{log.message}</Text>
        )}
      </Text>
    </View>
  )
})

// ─── Logs View ────────────────────────────────────────────────────────

export const LogsView: FC<{ logs: LogEntry[] }> = ({ logs }) => {
  const listRef = useRef<FlatList>(null)
  const [filter, setFilter] = useState<LogLevel | 'all'>('all')
  const [isAtBottom, setIsAtBottom] = useState(true)
  const [newLogsCount, setNewLogsCount] = useState(0)
  const prevFilteredLengthRef = useRef(0)
  const jumpButtonScale = useSharedValue(0)

  const clearFilter = useCallback(() => {
    hapticLight()
    setFilter('all')
  }, [])

  const counts = useMemo(() => {
    const c: Record<string, number> = {
      all: logs.length,
      error: 0,
      warn: 0,
      success: 0,
      info: 0,
      debug: 0
    }
    for (const log of logs) c[log.level] = (c[log.level] || 0) + 1
    return c as Record<LogLevel | 'all', number>
  }, [logs])

  const filtered = useMemo(
    () => (filter === 'all' ? logs : logs.filter((l) => l.level === filter)),
    [logs, filter]
  )

  // Track new logs that arrive while scrolled up
  useEffect(() => {
    const prev = prevFilteredLengthRef.current
    const incoming = filtered.length - prev
    prevFilteredLengthRef.current = filtered.length

    if (!isAtBottom && incoming > 0) {
      setNewLogsCount((n) => n + incoming)
    }
  }, [filtered.length, isAtBottom])

  // Spring in / fade out the jump button as the user scrolls away from bottom
  const jumpButtonAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: jumpButtonScale.value }],
    opacity: jumpButtonScale.value
  }))

  useEffect(() => {
    if (isAtBottom) {
      jumpButtonScale.value = withTiming(0, { duration: 150 })
      setNewLogsCount(0)
    } else {
      jumpButtonScale.value = withSpring(1, { damping: 18, stiffness: 180 })
    }
  }, [isAtBottom, jumpButtonScale])

  const scrollToLatest = useCallback(() => {
    hapticLight()
    listRef.current?.scrollToEnd({ animated: true })
    setNewLogsCount(0)
  }, [])

  // Auto-scroll only when already at bottom
  useEffect(() => {
    if (isAtBottom && filtered.length > 0) {
      const timer = setTimeout(() => {
        listRef.current?.scrollToEnd({ animated: false })
      }, 50)
      return () => clearTimeout(timer)
    }
  }, [filtered.length, isAtBottom])

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent
      const distanceFromBottom =
        contentSize.height - layoutMeasurement.height - contentOffset.y
      setIsAtBottom(distanceFromBottom < 60)
    },
    []
  )

  const renderItem = useCallback(
    ({ item }: { item: LogEntry }) => <LogRow log={item} />,
    []
  )

  const keyExtractor = useCallback((item: LogEntry) => item.id, [])

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Logs</Text>
        <Text style={styles.entryCount}>{filtered.length}</Text>
      </View>
      <FilterBar active={filter} counts={counts} onSelect={setFilter} />
      {filtered.length === 0 ? (
        <View style={styles.empty}>
          {logs.length === 0 ? (
            <>
              <ScrollText
                size={28}
                color={C.textMuted}
                strokeWidth={1.5}
                style={styles.emptyIcon}
              />
              <Text style={styles.emptyTitle}>No logs yet</Text>
              <Text style={styles.emptyText}>
                Logs from the backend will appear here.
              </Text>
            </>
          ) : (
            <>
              <Text style={styles.emptyTitle}>
                No {LEVEL_LABELS[filter as LogLevel] ?? filter.toUpperCase()}{' '}
                logs
              </Text>
              <Text style={styles.emptyText}>
                Nothing matching this filter right now.
              </Text>
              <TouchableOpacity
                style={styles.clearFilterButton}
                onPress={clearFilter}
                activeOpacity={0.7}
              >
                <Text style={styles.clearFilterText}>Show all logs</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={filtered}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          onScroll={handleScroll}
          scrollEventThrottle={200}
          initialNumToRender={30}
          maxToRenderPerBatch={20}
          windowSize={11}
          removeClippedSubviews={Platform.OS === 'android'}
        />
      )}

      {/* Jump to latest button — springs in when scrolled away from bottom */}
      <Reanimated.View
        style={[styles.jumpButton, jumpButtonAnimStyle]}
        pointerEvents={isAtBottom ? 'none' : 'auto'}
      >
        <TouchableOpacity
          style={styles.jumpButtonInner}
          onPress={scrollToLatest}
          activeOpacity={0.8}
        >
          <ArrowDown size={14} color='#fff' strokeWidth={2.5} />
          {newLogsCount > 0 && (
            <Text style={styles.jumpButtonLabel}>
              {newLogsCount > 99 ? '99+' : newLogsCount} new
            </Text>
          )}
        </TouchableOpacity>
      </Reanimated.View>
    </View>
  )
}

// ─── Styles ───────────────────────────────────────────────────────────

const mono = Platform.OS === 'ios' ? 'Menlo' : 'monospace'

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.bg
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    gap: 8
  },
  title: {
    fontSize: 12,
    fontWeight: '600',
    color: C.textMuted,
    letterSpacing: 1,
    textTransform: 'uppercase'
  },
  entryCount: {
    fontSize: 10,
    fontFamily: mono,
    color: C.textMuted
  },

  // Filter bar
  filterBar: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 4
  },
  filterPillText: {
    fontSize: 10,
    fontFamily: mono,
    fontWeight: '600',
    letterSpacing: 0.5
  },
  filterCount: {
    fontSize: 9,
    fontFamily: mono
  },

  // Log entries
  list: {
    flex: 1
  },
  listContent: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    paddingBottom: 20
  },
  logEntry: {
    paddingVertical: 3,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border + '40'
  },
  logMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 1
  },
  logTimestamp: {
    fontSize: 9,
    color: C.textMuted,
    fontFamily: mono,
    letterSpacing: 0.3
  },
  logLevel: {
    fontSize: 9,
    fontFamily: mono,
    fontWeight: '700',
    letterSpacing: 0.5
  },
  logMessage: {
    fontSize: 11,
    fontFamily: mono,
    lineHeight: 16,
    letterSpacing: 0.2
  },

  // Empty state
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: Spacing.xl,
    gap: 6
  },
  emptyIcon: {
    marginBottom: 4
  },
  emptyTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: C.textSecondary,
    textAlign: 'center'
  },
  emptyText: {
    fontSize: 12,
    color: C.textMuted,
    textAlign: 'center',
    lineHeight: 18
  },
  clearFilterButton: {
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surfaceLight
  },
  clearFilterText: {
    fontSize: 12,
    color: C.textSecondary,
    fontWeight: '500'
  },

  // Jump to latest button
  jumpButton: {
    position: 'absolute',
    bottom: 16,
    right: 16,
    zIndex: 10
  },
  jumpButtonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: C.accent,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 4
  },
  jumpButtonLabel: {
    fontSize: 11,
    color: '#fff',
    fontWeight: '600',
    fontFamily: mono
  }
})
