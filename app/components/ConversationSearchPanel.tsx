/**
 * ConversationSearchPanel
 *
 * Self-contained search UI for the Sidebar chats tab.  Owns all search
 * state (query, pending/awaiting/timed-out flags), the debounce + safety
 * timeout refs, and the search-result renderer.  The parent only needs to:
 *   • forward `onSearch` / `searchResults` / `onClearSearch` from its own props
 *   • pass `visible` so the panel can reset itself when the sidebar closes
 *   • pass `onSelectConversation` so tapping a result navigates correctly
 */

import React, {
  useState,
  useCallback,
  useEffect,
  useRef,
  type FC
} from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator
} from 'react-native'
import Reanimated from 'react-native-reanimated'
import {
  Search,
  SearchX,
  X,
  AlertTriangle
} from 'lucide-react-native'
import { C } from './Colors'
import { hapticLight, hapticWarning, formatRelativeTime } from './Utils'
import type { ConversationSearchResult } from './Types'
import { HighlightedText } from './HighlightedText'

// How long the sidebar close animation takes — we wait this long before
// resetting so the panel doesn't visibly snap while sliding off-screen.
const CLOSE_DURATION_MS = 250

type ConversationSearchPanelProps = {
  /** Mirror of Sidebar's `visible` — used to reset on close. */
  visible: boolean
  /** Called (debounced) when the user types a search query. */
  onSearch: (query: string) => void
  /** Search results delivered by the daemon. */
  searchResults: ConversationSearchResult[]
  /** Called to clear daemon-side results when search is dismissed. */
  onClearSearch: () => void
  /** Navigate to the tapped conversation. */
  onSelectConversation: (id: string) => void
  /**
   * Called whenever the search active state changes so the parent can
   * conditionally hide the conversation history list.
   */
  onSearchActiveChange?: (isActive: boolean) => void
}

export const ConversationSearchPanel: FC<ConversationSearchPanelProps> = ({
  visible,
  onSearch,
  searchResults,
  onClearSearch,
  onSelectConversation,
  onSearchActiveChange
}) => {
  const [searchQuery, setSearchQuery] = useState('')
  const [isSearchPending, setIsSearchPending] = useState(false)
  /** True from the moment the RPC is dispatched until searchResults changes. */
  const [isAwaitingResults, setIsAwaitingResults] = useState(false)
  /** True when the daemon failed to respond within the timeout window. */
  const [isSearchTimedOut, setIsSearchTimedOut] = useState(false)

  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const awaitingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const closeResetTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // ── Reset search state after the sidebar close animation finishes ──
  useEffect(() => {
    if (!visible) {
      if (awaitingTimeoutRef.current) clearTimeout(awaitingTimeoutRef.current)
      if (closeResetTimeoutRef.current) clearTimeout(closeResetTimeoutRef.current)
      closeResetTimeoutRef.current = setTimeout(() => {
        setSearchQuery('')
        setIsSearchPending(false)
        setIsAwaitingResults(false)
        setIsSearchTimedOut(false)
        onSearchActiveChange?.(false)
        onClearSearch()
        closeResetTimeoutRef.current = null
      }, CLOSE_DURATION_MS)
    }
    return () => {
      if (closeResetTimeoutRef.current) clearTimeout(closeResetTimeoutRef.current)
    }
  }, [visible, onClearSearch])

  // ── Clear awaiting/timed-out flags when daemon delivers results ──
  useEffect(() => {
    if (isAwaitingResults || isSearchTimedOut) {
      setIsAwaitingResults(false)
      setIsSearchTimedOut(false)
      if (awaitingTimeoutRef.current) {
        clearTimeout(awaitingTimeoutRef.current)
        awaitingTimeoutRef.current = null
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchResults])

  const handleSearchChange = useCallback(
    (text: string): void => {
      setSearchQuery(text)
      onSearchActiveChange?.(text.length > 0)
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
      if (awaitingTimeoutRef.current) clearTimeout(awaitingTimeoutRef.current)
      if (text.trim().length > 0) {
        setIsSearchPending(true)
        setIsSearchTimedOut(false)
        searchDebounceRef.current = setTimeout(() => {
          setIsSearchPending(false)
          setIsAwaitingResults(true)
          // Safety valve: show timeout error after 5 s if daemon never responds
          awaitingTimeoutRef.current = setTimeout(() => {
            setIsAwaitingResults(false)
            setIsSearchTimedOut(true)
            hapticWarning()
          }, 5000)
          onSearch(text)
        }, 300)
      } else {
        setIsSearchPending(false)
        setIsAwaitingResults(false)
        setIsSearchTimedOut(false)
        onSearch(text)
      }
    },
    [onSearch, onSearchActiveChange]
  )

  const clearSearch = useCallback((): void => {
    hapticLight()
    setSearchQuery('')
    setIsSearchPending(false)
    setIsAwaitingResults(false)
    setIsSearchTimedOut(false)
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
    if (awaitingTimeoutRef.current) clearTimeout(awaitingTimeoutRef.current)
    onSearchActiveChange?.(false)
    onClearSearch()
  }, [onClearSearch, onSearchActiveChange])

  const retrySearch = useCallback((): void => {
    if (searchQuery.trim().length > 0) {
      hapticLight()
      setIsSearchTimedOut(false)
      setIsAwaitingResults(true)
      awaitingTimeoutRef.current = setTimeout(() => {
        setIsAwaitingResults(false)
        setIsSearchTimedOut(true)
        hapticWarning()
      }, 5000)
      onSearch(searchQuery)
    }
  }, [searchQuery, onSearch])

  const searchResultKeyExtractor = useCallback(
    (item: ConversationSearchResult): string => item.conversationId,
    []
  )

  const renderSearchResultItem = useCallback(
    ({ item }: { item: ConversationSearchResult }) => {
      const date = new Date(item.updatedAt)
      return (
        <TouchableOpacity
          style={styles.historyItem}
          onPress={() => {
            hapticLight()
            clearSearch()
            onSelectConversation(item.conversationId)
          }}
          activeOpacity={0.7}
        >
          <View style={styles.historyItemLeft}>
            <HighlightedText
              text={item.title}
              query={searchQuery}
              style={styles.historyItemTitle}
              highlightStyle={styles.searchHighlight}
              numberOfLines={1}
            />
            <HighlightedText
              text={item.excerpt}
              query={searchQuery}
              style={styles.searchExcerpt}
              highlightStyle={styles.searchHighlight}
              numberOfLines={2}
            />
            <Text style={styles.historyItemDate}>
              {formatRelativeTime(date)}
            </Text>
          </View>
        </TouchableOpacity>
      )
    },
    [clearSearch, onSelectConversation, searchQuery]
  )

  return (
    <>
      {/* Search input */}
      <View style={styles.searchContainer}>
        <Search
          size={14}
          color={C.textMuted}
          strokeWidth={2}
          style={styles.searchIcon}
        />
        <TextInput
          style={styles.searchInput}
          value={searchQuery}
          onChangeText={handleSearchChange}
          placeholder='Search conversations…'
          placeholderTextColor={C.textMuted}
          selectionColor={C.accent}
          returnKeyType='search'
          clearButtonMode='while-editing'
          autoCorrect={false}
          autoCapitalize='none'
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity
            onPress={clearSearch}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <X size={14} color={C.textMuted} strokeWidth={2} />
          </TouchableOpacity>
        )}
      </View>

      {/* Search results */}
      {searchQuery.length > 0 && (
        <>
          {isSearchPending || isAwaitingResults ? (
            <View style={styles.searchStatusRow}>
              <ActivityIndicator
                size='small'
                color={C.textMuted}
                style={styles.searchSpinner}
              />
              <Text style={styles.searchResultsLabel}>Searching…</Text>
            </View>
          ) : isSearchTimedOut ? (
            <View style={styles.searchEmptyWrap}>
              <AlertTriangle size={24} color={C.warning} strokeWidth={1.5} />
              <Text style={styles.searchEmptyText}>Search timed out</Text>
              <TouchableOpacity onPress={retrySearch} activeOpacity={0.7}>
                <Text style={styles.searchRetryText}>Tap to retry</Text>
              </TouchableOpacity>
            </View>
          ) : searchResults.length > 0 ? (
            <>
              <View style={styles.searchStatusRow}>
                <Text style={styles.searchResultsLabel}>
                  {`${searchResults.length} result${searchResults.length === 1 ? '' : 's'}`}
                </Text>
              </View>
              <FlatList
                data={searchResults}
                keyExtractor={searchResultKeyExtractor}
                renderItem={renderSearchResultItem}
                contentContainerStyle={styles.historyList}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps='handled'
                keyboardDismissMode='on-drag'
                initialNumToRender={10}
                maxToRenderPerBatch={8}
              />
            </>
          ) : (
            <View style={styles.searchEmptyWrap}>
              <SearchX size={24} color={C.textMuted} strokeWidth={1.5} />
              <Text style={styles.searchEmptyText}>
                No results for &quot;{searchQuery}&quot;
              </Text>
              <Text style={styles.searchEmptyHint}>Try different keywords</Text>
              <TouchableOpacity onPress={clearSearch} activeOpacity={0.7}>
                <Text style={styles.searchRetryText}>Clear search</Text>
              </TouchableOpacity>
            </View>
          )}
        </>
      )}
    </>
  )
}

const styles = StyleSheet.create({
  // ── Search input row ───────────────────────────────────────────────
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginBottom: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: C.surfaceLight,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    gap: 6
  },
  searchIcon: {
    flexShrink: 0
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: C.textPrimary,
    paddingVertical: 0,
    includeFontPadding: false
  },

  // ── Search status / result list ────────────────────────────────────
  searchStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 6,
    gap: 6
  },
  searchSpinner: {
    width: 14,
    height: 14
  },
  searchResultsLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: C.textMuted,
    letterSpacing: 1.2
  },
  searchEmptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
    gap: 6
  },
  searchEmptyText: {
    fontSize: 13,
    color: C.textMuted,
    letterSpacing: 0.3,
    textAlign: 'center'
  },
  searchEmptyHint: {
    fontSize: 11,
    color: C.textMuted,
    opacity: 0.6,
    letterSpacing: 0.2
  },
  searchRetryText: {
    fontSize: 12,
    color: C.accent,
    fontWeight: '500' as const,
    marginTop: 4,
    letterSpacing: 0.2
  },

  // ── Result list items (mirrors Sidebar historyItem styles) ─────────
  historyList: {
    paddingHorizontal: 10,
    paddingBottom: 12
  },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.bg,
    borderRadius: 12,
    padding: 14,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: C.border
  },
  historyItemLeft: {
    flex: 1
  },
  historyItemTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: C.textPrimary,
    marginBottom: 3,
    letterSpacing: 0.2
  },
  historyItemDate: {
    fontSize: 11,
    color: C.textMuted,
    letterSpacing: 0.3
  },
  searchExcerpt: {
    fontSize: 12,
    color: C.textSecondary,
    marginBottom: 3,
    lineHeight: 16,
    letterSpacing: 0.1
  },
  searchHighlight: {
    color: C.textPrimary,
    fontWeight: '700',
    backgroundColor: C.accentGlow
  }
})
