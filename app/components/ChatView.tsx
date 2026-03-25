import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator
} from 'react-native'
import type {
  NativeScrollEvent,
  NativeSyntheticEvent,
  LayoutChangeEvent
} from 'react-native'
import Reanimated, {
  FadeIn,
  FadeOut,
  FadeInUp,
  FadeInDown,
  FadeOutUp,
  ZoomIn,
  ZoomOut,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  runOnJS
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import {
  ArrowDown,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  MessageSquare,
  Sparkles,
  Layers
} from 'lucide-react-native'
import {
  C,
  FontSize,
  FontWeight,
  BorderRadius,
  Spacing,
  MonoFont
} from './Colors'
import { hapticLight, hapticWarning } from './Utils'
import type { Suggestion } from './Types'
import type {
  TimelineEntry,
  ToolCallMetadata,
  ToolResultMetadata
} from './TimelineTypes'
import { parseMetadata } from './TimelineTypes'
import { TimelineRenderer } from './TimelineRenderer'
import { SkeletonLoader } from './SkeletonLoader'
import { TypingIndicator } from './TypingIndicator'
import type { AppSettings } from '../hooks/useSettings'
import { useUIState } from '../hooks/useUIState'
import { ContextProgressBar } from './ContextProgressBar'
import type {
  InChatSearchState,
  InChatSearchActions
} from '../hooks/useInChatSearch'
import { ScrollProgressBar, type ScrollMetrics } from './ScrollProgressBar'

// ── Animated component factories ─────────────────────────────────────
const AnimatedText = Reanimated.createAnimatedComponent(Text)

// ── CyclingGreeting ───────────────────────────────────────────────────
// Crossfades between multiple greeting messages on a timer.
// Shows a single static message when only one is available.

interface CyclingGreetingProps {
  /** AI-generated greeting strings from the daemon. */
  greetings: string[]
  /** Fallback from the daily-greeting service when greetings[] is empty. */
  dailyGreeting: string
}

const CyclingGreeting: React.FC<CyclingGreetingProps> = ({
  greetings,
  dailyGreeting
}) => {
  const messages = useMemo(() => {
    const base = greetings.length > 0 ? [...greetings] : []
    // Ensure dailyGreeting is in the rotation (deduplicated, first position)
    if (dailyGreeting && !base.includes(dailyGreeting)) {
      base.unshift(dailyGreeting)
    }
    return base.length > 0 ? base : ['Connected.']
  }, [greetings, dailyGreeting])

  const idxRef = useRef(0)
  const countRef = useRef(messages.length)
  const [currentIdx, setCurrentIdx] = useState(0)
  const opacity = useSharedValue(1)

  // Keep ref in sync so the Reanimated callback can read it
  useEffect(() => {
    countRef.current = messages.length
  }, [messages.length])

  const advance = useCallback(() => {
    const next = (idxRef.current + 1) % countRef.current
    idxRef.current = next
    setCurrentIdx(next)
    // Fade back in after text update
    opacity.value = withTiming(1, { duration: 380 })
  }, [opacity])

  useEffect(() => {
    if (messages.length <= 1) return

    const timer = setInterval(() => {
      opacity.value = withTiming(0, { duration: 340 }, (done) => {
        if (done) runOnJS(advance)()
      })
    }, 6500)

    return () => clearInterval(timer)
  }, [messages.length, advance, opacity])

  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value }))

  return (
    <AnimatedText style={[styles.welcomeText, animStyle]}>
      {messages[currentIdx] ?? messages[0]}
    </AnimatedText>
  )
}

// ── SuggestionCarousel ────────────────────────────────────────────────
// Cycles through active suggestions one at a time with prev/next nav.

interface SuggestionCarouselProps {
  suggestions: Suggestion[]
  onStartTask: (s: Suggestion) => void
  onViewAll: () => void
}

const PAGE_SIZE = 3

const SuggestionCarousel: React.FC<SuggestionCarouselProps> = React.memo(
  ({ suggestions, onStartTask, onViewAll }) => {
    const [pageIdx, setPageIdx] = useState(0)
    const isAnimatingRef = useRef(false)

    const totalPages = Math.ceil(suggestions.length / PAGE_SIZE)

    // Crossfade animation — mirrors the CyclingGreeting pattern above
    const cardOpacity = useSharedValue(1)
    const cardTranslateX = useSharedValue(0)

    const cardAnimStyle = useAnimatedStyle(() => ({
      opacity: cardOpacity.value,
      transform: [{ translateX: cardTranslateX.value }]
    }))

    const clearAnimating = useCallback(() => {
      isAnimatingRef.current = false
    }, [])

    const navigateTo = useCallback(
      (nextPage: number, direction: 'left' | 'right') => {
        if (isAnimatingRef.current) return
        isAnimatingRef.current = true
        hapticLight()

        const slideOut = direction === 'left' ? -12 : 12
        const slideIn = direction === 'left' ? 12 : -12

        cardOpacity.value = withTiming(0, { duration: 140 })
        cardTranslateX.value = withTiming(
          slideOut,
          { duration: 140 },
          (done) => {
            if (!done) return
            runOnJS(setPageIdx)(nextPage)
            cardTranslateX.value = slideIn
            cardOpacity.value = withTiming(1, { duration: 180 })
            cardTranslateX.value = withTiming(
              0,
              { duration: 180 },
              (finished) => {
                if (finished) runOnJS(clearAnimating)()
              }
            )
          }
        )
      },
      [cardOpacity, cardTranslateX, clearAnimating]
    )

    // Clamp page when the list shrinks
    const safePage = Math.min(pageIdx, Math.max(0, totalPages - 1))
    useEffect(() => {
      if (pageIdx !== safePage) setPageIdx(safePage)
    }, [safePage, pageIdx])

    if (suggestions.length === 0) return null

    const pageItems = suggestions.slice(
      safePage * PAGE_SIZE,
      safePage * PAGE_SIZE + PAGE_SIZE
    )
    if (pageItems.length === 0) return null

    const hasPrev = safePage > 0
    const hasNext = safePage < totalPages - 1

    return (
      <Reanimated.View
        style={cs.root}
        entering={FadeInUp.duration(300).damping(18)}
      >
        {/* Header row */}
        <View style={cs.headerRow}>
          <View style={cs.headerLeft}>
            <Sparkles size={11} color={C.accent} strokeWidth={2} />
            <Text style={cs.headerLabel}>Suggestions</Text>
          </View>
          <TouchableOpacity
            style={cs.viewAllBtn}
            onPress={() => {
              hapticLight()
              onViewAll()
            }}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Layers size={11} color={C.textSecondary} strokeWidth={2} />
            <Text style={cs.viewAllText}>View all</Text>
          </TouchableOpacity>
        </View>

        {/* Cards — animated crossfade with directional slide */}
        <Reanimated.View style={[cardAnimStyle, cs.cardList]}>
          {pageItems.map((item) => (
            <TouchableOpacity
              key={item.name}
              style={cs.card}
              onPress={() => {
                hapticLight()
                onStartTask(item)
              }}
              activeOpacity={0.7}
            >
              <Text style={cs.cardName} numberOfLines={1}>
                {item.name}
              </Text>
              <Text style={cs.cardDesc} numberOfLines={2}>
                {item.description}
              </Text>
              <Text style={cs.cardCta}>Tap to start →</Text>
            </TouchableOpacity>
          ))}
        </Reanimated.View>

        {/* Navigation */}
        {totalPages > 1 && (
          <View style={cs.navRow}>
            <TouchableOpacity
              style={[cs.navBtn, !hasPrev && cs.navBtnDisabled]}
              onPress={() => {
                if (hasPrev) navigateTo(safePage - 1, 'right')
              }}
              disabled={!hasPrev}
              activeOpacity={0.7}
              hitSlop={{ top: 6, bottom: 6, left: 10, right: 10 }}
            >
              <ChevronLeft
                size={14}
                color={hasPrev ? C.textSecondary : C.textMuted}
                strokeWidth={2}
              />
            </TouchableOpacity>

            <Text style={cs.navCounter}>
              {safePage + 1} / {totalPages}
            </Text>

            <TouchableOpacity
              style={[cs.navBtn, !hasNext && cs.navBtnDisabled]}
              onPress={() => {
                if (hasNext) navigateTo(safePage + 1, 'left')
              }}
              disabled={!hasNext}
              activeOpacity={0.7}
              hitSlop={{ top: 6, bottom: 6, left: 10, right: 10 }}
            >
              <ChevronRight
                size={14}
                color={hasNext ? C.textSecondary : C.textMuted}
                strokeWidth={2}
              />
            </TouchableOpacity>
          </View>
        )}
      </Reanimated.View>
    )
  }
)

const cs = StyleSheet.create({
  root: {
    marginTop: 20,
    width: '100%',
    paddingHorizontal: 8,
    maxWidth: 320,
    alignSelf: 'center'
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
    paddingHorizontal: 2
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5
  },
  headerLabel: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: C.textMuted,
    letterSpacing: 0.5,
    textTransform: 'uppercase'
  },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: BorderRadius.sm,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  viewAllText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: C.textSecondary,
    letterSpacing: 0.2
  },
  cardList: {
    gap: 6
  },
  card: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    gap: 4
  },
  cardName: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: C.textPrimary,
    letterSpacing: 0.1
  },
  cardDesc: {
    fontSize: FontSize.md,
    color: C.textSecondary,
    lineHeight: 17,
    letterSpacing: 0.1
  },
  cardCta: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: C.accent,
    letterSpacing: 0.2,
    marginTop: 4
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    marginTop: Spacing.sm
  },
  navBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  navBtnDisabled: {
    opacity: 0.35
  },
  navCounter: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    color: C.textMuted,
    fontFamily: MonoFont,
    letterSpacing: 0.5,
    minWidth: 36,
    textAlign: 'center'
  }
})

// ── ChatViewProps ─────────────────────────────────────────────────────

interface ChatViewProps {
  timeline: TimelineEntry[]
  hasMoreHistory: boolean
  loadingHistory: boolean
  /** True when a history_request timed out without a server response. */
  historyLoadError?: boolean
  /** True while a load_conversation request is in-flight. Prevents the welcome
   *  screen from flashing while history is being fetched after tapping a convo. */
  isLoadingConversation?: boolean
  currentConversationId: string | null
  scrollButtonScale: SharedValue<number>
  settings: AppSettings
  onLoadMoreHistory: () => void
  onRefresh: () => void
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void
  onScrollToBottom: () => void
  onEntryLongPress: (entry: TimelineEntry) => void
  /** In-chat search state & actions — omit to disable search UI entirely. */
  inChatSearch?: InChatSearchState & InChatSearchActions
  /** Set of bookmarked timeline entry IDs. */
  bookmarkedIds?: ReadonlySet<string>
  /** ID of an entry to scroll into view (e.g. from bookmark navigation). */
  scrollToEntryId?: string
  /** Called with the y-offset of the target entry for scroll-to-entry. */
  onScrollToEntry?: (y: number) => void
  /** Called when the user taps retry on a failed user message. */
  onRetrySend?: (entry: TimelineEntry) => void
  /** Called when the user taps retry after initial conversation load times out. */
  onRetryLoadConversation?: () => void
  /** Active suggestions to show in the welcome carousel. */
  suggestions?: Suggestion[]
  /** Called when the user taps a suggestion to start it. */
  onStartSuggestion?: (suggestion: Suggestion) => void
  /** Called when the user taps "View All" to open the suggestions sheet. */
  onViewAllSuggestions?: () => void
}

export function ChatView({
  timeline,
  hasMoreHistory,
  loadingHistory,
  historyLoadError = false,
  isLoadingConversation = false,
  currentConversationId,
  scrollButtonScale,
  settings,
  onLoadMoreHistory,
  onRefresh,
  onScroll,
  onScrollToBottom,
  onEntryLongPress,
  inChatSearch,
  bookmarkedIds,
  scrollToEntryId,
  onScrollToEntry,
  onRetrySend,
  onRetryLoadConversation,
  suggestions,
  onStartSuggestion,
  onViewAllSuggestions
}: ChatViewProps): React.JSX.Element {
  const {
    isTyping,
    isConnected,
    isRefreshing,
    selectedMessage,
    showScrollToBottom,
    scrollViewRef,
    routeInfoRef,
    dailyGreeting,
    greetings,
    newMessageCount,
    tokenUsage
  } = useUIState()

  // ── Derive live tool activity from timeline for TypingIndicator ────
  const toolActivity = useMemo(() => {
    if (!isTyping)
      return {
        currentTool: undefined,
        currentToolCommand: undefined,
        completedTools: 0
      }

    let completedTools = 0
    let currentTool: string | undefined
    let currentToolCommand: string | undefined
    const pendingCallIds = new Set<string>()

    for (let i = timeline.length - 1; i >= 0; i--) {
      const entry = timeline[i]

      // Stop at the last user message — only count tools from the current turn
      if (entry.type === 'user_message') break

      if (entry.type === 'tool_result') {
        const meta = parseMetadata<ToolResultMetadata>(entry)
        if (meta) pendingCallIds.add(meta.toolCallId)
        completedTools++
      }

      if (entry.type === 'tool_call') {
        const meta = parseMetadata<ToolCallMetadata>(entry)
        if (meta && !pendingCallIds.has(meta.toolCallId)) {
          // This tool_call has no matching result yet — it's the active one
          if (!currentTool) {
            currentTool = meta.toolName
            currentToolCommand =
              meta.filePath || meta.command || meta.description
          }
        }
      }
    }

    return { currentTool, currentToolCommand, completedTools }
  }, [isTyping, timeline])

  // ── Stable callback wrappers ─────────────────────────────────────
  const handleSearchPrev = useCallback((): void => {
    hapticLight()
    inChatSearch?.goToPrev()
  }, [inChatSearch])

  const handleSearchNext = useCallback((): void => {
    hapticLight()
    inChatSearch?.goToNext()
  }, [inChatSearch])

  const handleSearchClose = useCallback((): void => {
    hapticLight()
    inChatSearch?.closeSearch()
  }, [inChatSearch])

  const handleLoadMore = useCallback((): void => {
    hapticLight()
    onLoadMoreHistory()
  }, [onLoadMoreHistory])

  const handleScrollToBottomPress = useCallback((): void => {
    hapticLight()
    onScrollToBottom()
  }, [onScrollToBottom])

  // ── Scroll-to-bottom button animated style ────────────────────────
  const scrollButtonAnimStyle = useAnimatedStyle(() => ({
    opacity: scrollButtonScale.value
  }))

  // ── Search bar auto-focus ─────────────────────────────────────────
  const searchInputRef = useRef<TextInput>(null)
  useEffect(() => {
    if (inChatSearch?.isOpen) {
      // Small delay to let the layout animate in before focusing
      const t = setTimeout(() => searchInputRef.current?.focus(), 120)
      return () => clearTimeout(t)
    } else {
      searchInputRef.current?.blur()
    }
  }, [inChatSearch?.isOpen])

  // ── Scroll to focused match whenever focusedMatchId changes ──────
  // TimelineRenderer reports the y-offset of each focused match via
  // onScrollToMatch. We nudge it up by 80px so the entry isn't flush
  // with the top of the viewport.
  const handleScrollToMatch = useCallback(
    (y: number): void => {
      scrollViewRef.current?.scrollTo({
        y: Math.max(0, y - 80),
        animated: true
      })
    },
    [scrollViewRef]
  )

  // ── Haptic warning when search yields no results ──────────────────
  const prevSearchMatchRef = useRef<number | null>(null)
  useEffect(() => {
    const count = inChatSearch?.matchCount ?? 0
    const hasQuery = (inChatSearch?.query?.length ?? 0) > 0
    if (hasQuery && count === 0 && prevSearchMatchRef.current !== 0) {
      hapticWarning()
    }
    prevSearchMatchRef.current = hasQuery ? count : null
  }, [inChatSearch?.matchCount, inChatSearch?.query])

  // ── Scroll progress tracking ──────────────────────────────────────
  const [scrollMetrics, setScrollMetrics] = useState<ScrollMetrics>({
    offsetY: 0,
    contentHeight: 0,
    viewportHeight: 0
  })
  const [scrollAreaHeight, setScrollAreaHeight] = useState(0)

  const handleScrollAreaLayout = useCallback((e: LayoutChangeEvent): void => {
    setScrollAreaHeight(e.nativeEvent.layout.height)
  }, [])

  // Wrap the parent onScroll to also capture metrics for the progress bar
  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>): void => {
      onScroll(event)
      const { contentOffset, contentSize, layoutMeasurement } =
        event.nativeEvent
      setScrollMetrics({
        offsetY: contentOffset.y,
        contentHeight: contentSize.height,
        viewportHeight: layoutMeasurement.height
      })
    },
    [onScroll]
  )

  return (
    <>
      {/* In-chat search bar */}
      {inChatSearch?.isOpen && (
        <Reanimated.View
          entering={FadeInDown.duration(200)}
          exiting={FadeOutUp.duration(150)}
          style={styles.searchBar}
        >
          <TextInput
            ref={searchInputRef}
            style={styles.searchInput}
            value={inChatSearch.query}
            onChangeText={inChatSearch.setQuery}
            placeholder='Search messages…'
            placeholderTextColor={C.textMuted}
            selectionColor={C.accent}
            returnKeyType='search'
            onSubmitEditing={() => searchInputRef.current?.blur()}
            autoCorrect={false}
            autoCapitalize='none'
            clearButtonMode='never'
            accessibilityLabel='Search messages'
          />
          {/* Match counter */}
          {inChatSearch.query.length > 0 && (
            <Text
              style={[
                styles.searchCount,
                inChatSearch.matchCount === 0 && styles.searchCountNoMatch
              ]}
            >
              {inChatSearch.matchCount > 0
                ? `${inChatSearch.focusIndex + 1}/${inChatSearch.matchCount}`
                : 'No matches'}
            </Text>
          )}
          {/* Previous match */}
          <TouchableOpacity
            style={[
              styles.searchNavBtn,
              inChatSearch.matchCount === 0 && styles.searchNavBtnDisabled
            ]}
            onPress={handleSearchPrev}
            disabled={inChatSearch.matchCount === 0}
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
            accessibilityLabel='Previous match'
            accessibilityRole='button'
          >
            <ChevronUp
              size={16}
              color={inChatSearch.matchCount > 0 ? C.accent : C.textMuted}
              strokeWidth={2.5}
            />
          </TouchableOpacity>
          {/* Next match */}
          <TouchableOpacity
            style={[
              styles.searchNavBtn,
              inChatSearch.matchCount === 0 && styles.searchNavBtnDisabled
            ]}
            onPress={handleSearchNext}
            disabled={inChatSearch.matchCount === 0}
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
            accessibilityLabel='Next match'
            accessibilityRole='button'
          >
            <ChevronDown
              size={16}
              color={inChatSearch.matchCount > 0 ? C.accent : C.textMuted}
              strokeWidth={2.5}
            />
          </TouchableOpacity>
          {/* Close */}
          <TouchableOpacity
            style={styles.searchCloseBtn}
            onPress={handleSearchClose}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel='Close search'
            accessibilityRole='button'
          >
            <X size={15} color={C.textSecondary} strokeWidth={2} />
          </TouchableOpacity>
        </Reanimated.View>
      )}

      {/* Context window progress bar — visible during generation */}
      <ContextProgressBar tokenUsage={tokenUsage} />

      {/* Offline banner — shown when disconnected mid-conversation */}
      {!isConnected && timeline.length > 0 && (
        <Reanimated.View
          style={styles.offlineBanner}
          entering={FadeInDown.duration(300)}
          exiting={FadeOut.duration(200)}
        >
          <ActivityIndicator
            size='small'
            color={C.warning}
            style={styles.offlineBannerSpinner}
          />
          <Text style={styles.offlineBannerText}>Reconnecting…</Text>
        </Reanimated.View>
      )}

      <View style={styles.scrollAreaWrap} onLayout={handleScrollAreaLayout}>
        <ScrollView
          ref={scrollViewRef}
          style={styles.messagesContainer}
          contentContainerStyle={styles.messagesContent}
          showsVerticalScrollIndicator={false}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          keyboardDismissMode='on-drag'
          keyboardShouldPersistTaps='handled'
          refreshControl={
            currentConversationId ? (
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={onRefresh}
                enabled={isConnected}
                tintColor={C.accent}
                colors={[C.accent]}
                progressBackgroundColor={C.surface}
              />
            ) : undefined
          }
        >
          {hasMoreHistory && (
            <TouchableOpacity
              style={[
                styles.loadMoreButton,
                loadingHistory && styles.loadMoreButtonLoading,
                historyLoadError && styles.loadMoreButtonError
              ]}
              onPress={handleLoadMore}
              disabled={loadingHistory}
              activeOpacity={0.7}
            >
              {loadingHistory ? (
                <ActivityIndicator size='small' color={C.textSecondary} />
              ) : historyLoadError ? (
                <Text style={styles.loadMoreTextError}>
                  Failed to load — tap to retry
                </Text>
              ) : (
                <Text style={styles.loadMoreText}>Load earlier messages</Text>
              )}
            </TouchableOpacity>
          )}

          {!hasMoreHistory && timeline.length > 0 && !isLoadingConversation && (
            <Reanimated.View
              style={styles.beginningWrap}
              entering={FadeIn.duration(300)}
            >
              <View style={styles.beginningLine} />
              <View style={styles.beginningContent}>
                <MessageSquare
                  size={12}
                  color={C.textMuted}
                  strokeWidth={1.5}
                />
                <Text style={styles.beginningText}>
                  Beginning of conversation
                </Text>
              </View>
              <View style={styles.beginningLine} />
            </Reanimated.View>
          )}

          {timeline.length === 0 && isLoadingConversation && (
            <Reanimated.View
              style={styles.skeletonWrap}
              entering={FadeIn.duration(200)}
              exiting={FadeOut.duration(250)}
            >
              <SkeletonLoader />
            </Reanimated.View>
          )}

          {timeline.length === 0 &&
            !isLoadingConversation &&
            historyLoadError && (
              <Reanimated.View
                style={styles.loadErrorWrap}
                entering={FadeInUp.duration(300).damping(18)}
              >
                <Text style={styles.loadErrorTitle}>
                  Couldn't load conversation
                </Text>
                <Text style={styles.loadErrorSubtitle}>
                  The server didn't respond in time
                </Text>
                <TouchableOpacity
                  style={styles.loadErrorButton}
                  onPress={() => {
                    hapticLight()
                    onRetryLoadConversation?.()
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={styles.loadErrorButtonText}>Tap to retry</Text>
                </TouchableOpacity>
              </Reanimated.View>
            )}

          {timeline.length === 0 &&
            !isLoadingConversation &&
            !historyLoadError && (
              <Reanimated.View
                style={styles.welcomeWrap}
                entering={FadeInUp.duration(300).damping(18)}
              >
                {/* Greeting — cycling if multiple messages available */}
                {isConnected ? (
                  <CyclingGreeting
                    greetings={greetings}
                    dailyGreeting={dailyGreeting}
                  />
                ) : (
                  <View style={styles.connectingRow}>
                    <ActivityIndicator size='small' color={C.textMuted} />
                    <Text style={[styles.welcomeText, styles.welcomeTextMuted]}>
                      Connecting…
                    </Text>
                  </View>
                )}

                {/* Suggestion carousel — shown when connected + suggestions available */}
                {isConnected &&
                  suggestions &&
                  suggestions.length > 0 &&
                  onStartSuggestion &&
                  onViewAllSuggestions && (
                    <SuggestionCarousel
                      suggestions={suggestions}
                      onStartTask={onStartSuggestion}
                      onViewAll={onViewAllSuggestions}
                    />
                  )}
              </Reanimated.View>
            )}

          <TimelineRenderer
            entries={timeline}
            onEntryLongPress={onEntryLongPress}
            selectedEntryId={selectedMessage?.id}
            fontSize={settings.fontSize}
            density={settings.layoutDensity}
            searchMatchIds={
              inChatSearch?.isOpen && inChatSearch.query.trim()
                ? inChatSearch.matchIds
                : undefined
            }
            focusedSearchMatchId={
              inChatSearch?.isOpen
                ? (inChatSearch.focusedMatchId ?? undefined)
                : undefined
            }
            onScrollToMatch={
              inChatSearch?.isOpen ? handleScrollToMatch : undefined
            }
            searchQuery={
              inChatSearch?.isOpen && inChatSearch.query.trim()
                ? inChatSearch.query.trim()
                : undefined
            }
            bookmarkedIds={bookmarkedIds}
            scrollToEntryId={scrollToEntryId}
            onScrollToEntry={onScrollToEntry}
            onRetrySend={onRetrySend}
          />
          {isTyping && (
            <Reanimated.View exiting={FadeOut.duration(200)}>
              <TypingIndicator
                routeInfo={routeInfoRef.current}
                currentTool={toolActivity.currentTool}
                currentToolCommand={toolActivity.currentToolCommand}
                completedTools={toolActivity.completedTools}
              />
            </Reanimated.View>
          )}
        </ScrollView>

        {/* Scroll progress indicator */}
        {scrollAreaHeight > 0 && (
          <ScrollProgressBar
            metrics={scrollMetrics}
            trackHeight={scrollAreaHeight}
            reduceMotion={settings.reduceMotion}
          />
        )}
      </View>

      {/* Scroll to bottom button */}
      <Reanimated.View
        style={[styles.scrollToBottomButton, scrollButtonAnimStyle]}
        pointerEvents={showScrollToBottom ? 'auto' : 'none'}
      >
        <TouchableOpacity
          style={styles.scrollToBottomButtonInner}
          onPress={handleScrollToBottomPress}
          activeOpacity={0.8}
          accessibilityRole='button'
          accessibilityLabel={
            newMessageCount > 0
              ? `Scroll to bottom, ${newMessageCount} new message${newMessageCount === 1 ? '' : 's'}`
              : 'Scroll to bottom'
          }
        >
          <ArrowDown size={20} color='#fff' strokeWidth={2.5} />
        </TouchableOpacity>
        {newMessageCount > 0 && (
          <Reanimated.View
            style={styles.newMessageBadge}
            entering={ZoomIn.duration(200)}
            exiting={ZoomOut.duration(150)}
          >
            <Text style={styles.newMessageBadgeText}>
              {newMessageCount > 99 ? '99+' : newMessageCount}
            </Text>
          </Reanimated.View>
        )}
      </Reanimated.View>
    </>
  )
}

const styles = StyleSheet.create({
  // ── In-chat search bar ─────────────────────────────────────────
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: C.surface,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    gap: 6
  },
  searchInput: {
    flex: 1,
    height: 34,
    paddingHorizontal: 10,
    paddingVertical: 0,
    backgroundColor: C.surfaceLight,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.accentDim,
    fontSize: 14,
    color: C.textPrimary,
    includeFontPadding: false
  },
  searchCount: {
    fontSize: 12,
    color: C.textMuted,
    fontFamily: MonoFont,
    minWidth: 36,
    maxWidth: 80,
    textAlign: 'center',
    letterSpacing: 0.3
  },
  searchCountNoMatch: {
    color: C.error
  },
  searchNavBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  searchNavBtnDisabled: {
    opacity: 0.4
  },
  searchCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  scrollAreaWrap: {
    flex: 1,
    position: 'relative' as const
  },
  messagesContainer: {
    flex: 1
  },
  messagesContent: {
    paddingHorizontal: 14,
    paddingTop: 16,
    paddingBottom: 12
  },
  loadMoreButton: {
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
    marginBottom: 12,
    borderRadius: 16,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  loadMoreButtonLoading: {
    paddingHorizontal: 28,
    opacity: 0.6
  },
  loadMoreButtonError: {
    borderColor: C.error + '55',
    backgroundColor: C.error + '11'
  },
  loadMoreText: {
    fontSize: 13,
    color: C.textSecondary,
    letterSpacing: 0.3
  },
  loadMoreTextError: {
    fontSize: 13,
    color: C.error,
    letterSpacing: 0.3
  },

  // ── Beginning of conversation ───────────────────────────────
  beginningWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 14,
    gap: 10
  },
  beginningLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: C.border
  },
  beginningContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5
  },
  beginningText: {
    fontSize: 11,
    color: C.textMuted,
    letterSpacing: 0.3
  },

  skeletonWrap: {
    paddingHorizontal: 14,
    paddingTop: 16,
    gap: 12
  },

  // ── Conversation load error ───────────────────────────────────
  loadErrorWrap: {
    alignItems: 'center',
    paddingVertical: 60,
    paddingHorizontal: 24,
    gap: 8
  },
  loadErrorTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: C.textPrimary,
    textAlign: 'center'
  },
  loadErrorSubtitle: {
    fontSize: 13,
    color: C.textMuted,
    textAlign: 'center',
    marginBottom: 8
  },
  loadErrorButton: {
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.error + '55',
    backgroundColor: C.error + '11'
  },
  loadErrorButtonText: {
    fontSize: 14,
    color: C.error,
    fontWeight: '500',
    letterSpacing: 0.3
  },

  // ── Welcome screen ─────────────────────────────────────────────
  welcomeWrap: {
    alignItems: 'center',
    paddingVertical: 20,
    paddingHorizontal: 16
  },
  welcomeIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    overflow: 'hidden'
  },
  welcomeLogo: {
    width: 40,
    height: 40
  },
  welcomeText: {
    fontSize: 13,
    color: C.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    letterSpacing: 0.2,
    maxWidth: 280,
    marginBottom: 2
  },
  welcomeTextMuted: {
    color: C.textMuted
  },
  connectingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.10)',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(245, 158, 11, 0.25)'
  },
  offlineBannerSpinner: {
    transform: [{ scale: 0.75 }]
  },
  offlineBannerText: {
    fontSize: FontSize.sm,
    color: C.warning,
    fontWeight: FontWeight.medium
  },

  // ── Scroll-to-bottom button ────────────────────────────────────
  scrollToBottomButton: {
    position: 'absolute',
    bottom: 140,
    right: 10,
    zIndex: 10
  },
  scrollToBottomButtonInner: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.accent,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 5
  },
  newMessageBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: C.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    borderWidth: 2,
    borderColor: C.bg
  },
  newMessageBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: C.bg,
    letterSpacing: 0.2,
    includeFontPadding: false
  }
})
