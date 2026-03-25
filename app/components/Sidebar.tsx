import React, {
  useState,
  useCallback,
  useEffect,
  useRef,
  useMemo,
  type FC
} from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Keyboard,
  Platform,
  StatusBar,
  Alert
} from 'react-native'
import Reanimated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
  FadeIn
} from 'react-native-reanimated'
import {
  SquarePen,
  X,
  LogOut,
  Settings as SettingsIcon,
  Clock,
  Sparkles
} from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { C, type ConversationLabelColor } from './Colors'
import {
  hapticLight,
  hapticWarning
} from './Utils'
import type { Conversation, ConversationSearchResult } from './Types'
import type { ConversationSortOrder } from '../hooks/useSettings'
import type { PersonaInfo } from '../hooks/usePersonas'
import type { SystemMessageInfo } from '../hooks/useSystemMessages'
import { LogsView } from './LogsView'
import { useUIState } from '../hooks/useUIState'
import { useWorkletLogs } from '../hooks/useWorkletLogs'
import { ConversationActionsModal } from './ConversationActionsModal'
import { ConversationSearchPanel } from './ConversationSearchPanel'
import { SidebarConfigTab } from './SidebarConfigTab'
import { SidebarTabBar, type SidebarTab } from './SidebarTabBar'
import { ConversationHistoryTab } from './ConversationHistoryTab'

const { width: SCREEN_WIDTH } = Dimensions.get('window')
const SIDEBAR_WIDTH = SCREEN_WIDTH * 0.82
const TIMING_CONFIG = { duration: 300, easing: Easing.out(Easing.cubic) }
const CLOSE_DURATION_MS = 250
const CLOSE_TIMING_CONFIG = {
  duration: CLOSE_DURATION_MS,
  easing: Easing.in(Easing.cubic)
}

type SidebarProps = {
  visible: boolean
  onClose: () => void
  onNewConversation: () => void
  onSelectConversation: (id: string) => void
  onViewSettings: () => void
  onViewScheduler: () => void
  onDisconnect: () => void
  conversations: Conversation[]
  /**
   * True from when the worklet connects until the first conversations
   * response arrives.  Shows skeleton rows instead of the empty state so the
   * user knows we're loading rather than seeing a (wrong) "No conversations"
   * message during the brief connection-setup window.
   */
  isLoadingConversations?: boolean
  currentConversationId: string | null
  onRenameConversation: (id: string, title: string) => void
  onDeleteConversation: (id: string) => void
  onDeleteAllConversations: () => void
  onDeleteMultipleConversations: (ids: string[]) => void
  schedulerTaskCount: number
  /** Called when the user types in the search box (debounced). */
  onSearch: (query: string) => void
  /** Search results from the daemon. */
  searchResults: ConversationSearchResult[]
  /** Called to clear results when search is dismissed. */
  onClearSearch: () => void
  /** IDs of pinned conversations, in pin order (newest last). */
  pinnedConversationIds: string[]
  /** Called when the user pins or unpins a conversation. */
  onTogglePin: (id: string) => void
  /** IDs of archived conversations. */
  archivedConversationIds: string[]
  /** Called when the user archives or unarchives a conversation. */
  onToggleArchive: (id: string) => void
  /** IDs of conversations that have a non-empty saved draft. */
  draftIds?: ReadonlySet<string>
  /** IDs of conversations with unseen activity. */
  unreadIds?: ReadonlySet<string>
  /** Per-conversation last message preview text. */
  messagePreviews?: Readonly<
    Record<string, { text: string; timestamp: number }>
  >
  /** Map of conversation ID → color label name. */
  conversationColorLabels?: Readonly<Record<string, string>>
  /** Called to set or remove a color label on a conversation. */
  onSetColorLabel?: (
    id: string,
    color: import('./Colors').ConversationLabelColor | null
  ) => void
  /** Current sort order for unpinned conversations. */
  sortOrder?: ConversationSortOrder
  /** Called when the user cycles to a different sort order. */
  onChangeSortOrder?: (order: ConversationSortOrder) => void
  /** Called when the user taps the suggestions button. */
  onViewSuggestions?: () => void
  /** Number of active suggestions — drives the badge on the button. */
  suggestionsCount?: number
  /** Whether the app is in offline cache mode. */
  isOffline?: boolean
  // Personas
  personas?: PersonaInfo[]
  activePersona?: string | null
  isPersonaSwitching?: boolean
  isPersonasLoading?: boolean
  onSwitchPersona?: (name: string) => void
  onRefreshPersonas?: () => void
  onCreatePersona?: (name: string, content: string) => void
  onUpdatePersona?: (name: string, content: string) => void
  onDeletePersona?: (name: string) => void
  onGetPersonaContent?: (name: string) => void
  isPersonaSaving?: boolean
  isPersonaContentLoading?: boolean
  editingPersona?: { name: string; content: string } | null
  onSetEditingPersona?: (
    persona: { name: string; content: string } | null
  ) => void
  isPersonaGenerating?: boolean
  onGeneratePersona?: (description: string) => void
  // System messages
  systemMessages?: SystemMessageInfo[]
  activeSystemMessage?: string | null
  isSystemMessageSwitching?: boolean
  isSystemMessagesLoading?: boolean
  onSwitchSystemMessage?: (name: string) => void
  onRefreshSystemMessages?: () => void
  onCreateSystemMessage?: (name: string, content: string) => void
  onUpdateSystemMessage?: (name: string, content: string) => void
  onDeleteSystemMessage?: (name: string) => void
  onGetSystemMessageContent?: (name: string) => void
  isSystemMessageSaving?: boolean
  isSystemMessageContentLoading?: boolean
  editingSystemMessage?: { name: string; content: string } | null
  onSetEditingSystemMessage?: (
    msg: { name: string; content: string } | null
  ) => void
}

export const Sidebar: FC<SidebarProps> = ({
  visible,
  onClose,
  onNewConversation,
  onSelectConversation,
  onViewSettings,
  onViewScheduler,
  onDisconnect,
  conversations,
  isLoadingConversations = false,
  currentConversationId,
  onRenameConversation,
  onDeleteConversation,
  onDeleteAllConversations,
  onDeleteMultipleConversations,
  schedulerTaskCount,
  onSearch,
  searchResults,
  onClearSearch,
  pinnedConversationIds,
  onTogglePin,
  archivedConversationIds,
  onToggleArchive,
  draftIds,
  unreadIds,
  messagePreviews,
  conversationColorLabels = {},
  onSetColorLabel,
  sortOrder = 'recent',
  onChangeSortOrder,
  onViewSuggestions,
  suggestionsCount = 0,
  isOffline = false,
  personas = [],
  activePersona = null,
  isPersonaSwitching = false,
  isPersonasLoading = false,
  onSwitchPersona,
  onRefreshPersonas,
  onCreatePersona,
  onUpdatePersona,
  onDeletePersona,
  onGetPersonaContent,
  isPersonaSaving = false,
  isPersonaContentLoading = false,
  editingPersona = null,
  isPersonaGenerating = false,
  onGeneratePersona,
  systemMessages = [],
  activeSystemMessage = null,
  isSystemMessageSwitching = false,
  isSystemMessagesLoading = false,
  onSwitchSystemMessage,
  onRefreshSystemMessages,
  onCreateSystemMessage,
  onUpdateSystemMessage,
  onDeleteSystemMessage,
  onGetSystemMessageContent,
  isSystemMessageSaving = false,
  isSystemMessageContentLoading = false,
  editingSystemMessage = null,
}) => {
  const insets = useSafeAreaInsets()
  useUIState() // keep hook active for shared state — ConversationHistoryTab consumes isTyping
  const logs = useWorkletLogs()

  // Android fallbacks: StatusBar.currentHeight for top, minimum 16 for bottom nav bar
  const safePaddingTop =
    Platform.OS === 'android'
      ? Math.max(insets.top, StatusBar.currentHeight || 0)
      : insets.top
  const safePaddingBottom =
    Platform.OS === 'android' ? Math.max(insets.bottom, 16) : insets.bottom

  const translateX = useSharedValue(-SIDEBAR_WIDTH)
  const backdropOpacity = useSharedValue(0)

  const [activeTab, setActiveTab] = useState<SidebarTab>('chats')

  // Count error and warn logs for the Logs tab badge — only meaningful levels
  // are surfaced so the badge stays actionable (not a raw "2000+ logs" counter).
  const logErrorCount = useMemo(
    () => logs.filter((l) => l.level === 'error').length,
    [logs]
  )
  const logWarnCount = useMemo(
    () => logs.filter((l) => l.level === 'warn').length,
    [logs]
  )
  const logAlertCount = logErrorCount + logWarnCount

  // Conversation long-press → actions modal state (owned here, modal rendered at Sidebar level)
  const [selectedConv, setSelectedConv] = useState<Conversation | null>(null)
  const [popoverAnchor, setPopoverAnchor] = useState<{
    x: number
    y: number
  } | null>(null)
  const [isSearchActive, setIsSearchActive] = useState(false)
  const closeResetTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  )

  useEffect(() => {
    if (visible) {
      // Cancel any pending close-reset so reopening quickly doesn't wipe state
      if (closeResetTimeoutRef.current) {
        clearTimeout(closeResetTimeoutRef.current)
        closeResetTimeoutRef.current = null
      }
      Keyboard.dismiss()
      translateX.value = withTiming(0, TIMING_CONFIG)
      backdropOpacity.value = withTiming(1, TIMING_CONFIG)
    } else {
      translateX.value = withTiming(-SIDEBAR_WIDTH, CLOSE_TIMING_CONFIG)
      backdropOpacity.value = withTiming(0, CLOSE_TIMING_CONFIG)
      // Defer state resets until after the close animation finishes so the
      // sidebar doesn't visibly snap back to the Chats tab while still
      // sliding off-screen.  Search state is reset by ConversationSearchPanel.
      if (closeResetTimeoutRef.current)
        clearTimeout(closeResetTimeoutRef.current)
      closeResetTimeoutRef.current = setTimeout(() => {
        setActiveTab('chats')
        closeResetTimeoutRef.current = null
      }, CLOSE_DURATION_MS)
    }
  }, [visible, translateX, backdropOpacity])

  const panelStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }]
  }))

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value
  }))

  // Clean up close-reset timer on unmount
  useEffect(() => {
    return () => {
      if (closeResetTimeoutRef.current)
        clearTimeout(closeResetTimeoutRef.current)
    }
  }, [])

  const closeActionsModal = useCallback((): void => {
    setSelectedConv(null)
    setPopoverAnchor(null)
  }, [])

  const handleLongPressConversation = useCallback(
    (conv: Conversation, anchor: { x: number; y: number }): void => {
      setSelectedConv(conv)
      setPopoverAnchor(anchor)
    },
    []
  )

  return (
    <View
      style={[StyleSheet.absoluteFill, styles.root]}
      pointerEvents={visible ? 'auto' : 'none'}
    >
      {/* Backdrop */}
      <Reanimated.View style={[styles.backdrop, backdropStyle]}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />
      </Reanimated.View>

      {/* Sidebar panel */}
      <Reanimated.View
        style={[
          styles.panel,
          panelStyle,
          { paddingTop: safePaddingTop, paddingBottom: safePaddingBottom }
        ]}
      >
        {/* Header */}
        <View style={[styles.header, { paddingTop: 14 }]}>
          <TouchableOpacity
            style={[
              styles.newChatButton,
              isOffline && styles.newChatButtonDisabled
            ]}
            onPress={() => {
              if (isOffline) return
              hapticLight()
              onNewConversation()
            }}
            activeOpacity={isOffline ? 1 : 0.7}
            disabled={isOffline}
            accessibilityLabel={isOffline ? 'Offline' : 'New chat'}
            accessibilityRole='button'
          >
            <SquarePen
              size={18}
              color={isOffline ? C.textMuted : C.bg}
              strokeWidth={2}
            />
            <Text
              style={[
                styles.newChatText,
                isOffline && styles.newChatTextDisabled
              ]}
            >
              {isOffline ? 'Offline' : 'New Chat'}
            </Text>
          </TouchableOpacity>
          <View style={styles.headerRight}>
            {/* Suggestions */}
            {onViewSuggestions && (
              <TouchableOpacity
                style={styles.headerIconBtn}
                onPress={() => {
                  hapticLight()
                  onViewSuggestions()
                }}
                activeOpacity={0.7}
                accessibilityLabel={
                  suggestionsCount > 0
                    ? `Suggestions, ${suggestionsCount} active`
                    : 'Suggestions'
                }
                accessibilityRole='button'
              >
                <View style={styles.toolbarIconWrap}>
                  <Sparkles size={18} color={C.textSecondary} strokeWidth={2} />
                  {suggestionsCount > 0 && (
                    <View style={styles.toolbarBadge}>
                      <Text style={styles.toolbarBadgeText}>
                        {suggestionsCount}
                      </Text>
                    </View>
                  )}
                </View>
              </TouchableOpacity>
            )}
            {/* Scheduler */}
            <TouchableOpacity
              style={styles.headerIconBtn}
              onPress={() => {
                hapticLight()
                onViewScheduler()
              }}
              activeOpacity={0.7}
              accessibilityLabel={
                schedulerTaskCount > 0
                  ? `Scheduled tasks, ${schedulerTaskCount} active`
                  : 'Scheduled tasks'
              }
              accessibilityRole='button'
            >
              <View style={styles.toolbarIconWrap}>
                <Clock size={18} color={C.textSecondary} strokeWidth={2} />
                {schedulerTaskCount > 0 && (
                  <View style={styles.toolbarBadge}>
                    <Text style={styles.toolbarBadgeText}>
                      {schedulerTaskCount}
                    </Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>
            {/* Settings */}
            <TouchableOpacity
              style={styles.headerIconBtn}
              onPress={() => {
                hapticLight()
                onViewSettings()
              }}
              activeOpacity={0.7}
              accessibilityLabel='Settings'
              accessibilityRole='button'
            >
              <SettingsIcon size={18} color={C.textSecondary} strokeWidth={2} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => {
                hapticLight()
                onClose()
              }}
              activeOpacity={0.7}
              accessibilityLabel='Close sidebar'
              accessibilityRole='button'
            >
              <X size={20} color={C.textSecondary} strokeWidth={2} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Tab bar */}
        <SidebarTabBar
          activeTab={activeTab}
          onTabChange={setActiveTab}
          logAlertCount={logAlertCount}
          logErrorCount={logErrorCount}
        />

        {/* Tab content — keyed on activeTab so Reanimated fires FadeIn on every switch */}
        <Reanimated.View
          key={activeTab}
          entering={FadeIn.duration(150)}
          style={styles.tabContent}
        >
          {activeTab === 'chats' ? (
            <View style={styles.historySection}>
              {/* Search input + results — owns its own state */}
              <ConversationSearchPanel
                visible={visible}
                onSearch={onSearch}
                searchResults={searchResults}
                onClearSearch={onClearSearch}
                onSelectConversation={onSelectConversation}
                onSearchActiveChange={setIsSearchActive}
              />

              {/* Normal history — hidden while search is active */}
              {!isSearchActive && (
                <ConversationHistoryTab
                  conversations={conversations}
                  isLoadingConversations={isLoadingConversations}
                  currentConversationId={currentConversationId}
                  onSelectConversation={onSelectConversation}
                  onDeleteMultipleConversations={onDeleteMultipleConversations}
                  onLongPressConversation={handleLongPressConversation}
                  pinnedConversationIds={pinnedConversationIds}
                  archivedConversationIds={archivedConversationIds}
                  draftIds={draftIds}
                  unreadIds={unreadIds}
                  messagePreviews={messagePreviews}
                  conversationColorLabels={conversationColorLabels}
                  sortOrder={sortOrder}
                  onChangeSortOrder={onChangeSortOrder}
                  isOffline={isOffline}
                />
              )}
            </View>
          ) : activeTab === 'logs' ? (
            <View style={styles.historySection}>
              <LogsView logs={logs} />
            </View>
          ) : (
            <SidebarConfigTab
              personas={personas}
              activePersona={activePersona}
              isPersonaSwitching={isPersonaSwitching}
              isPersonasLoading={isPersonasLoading}
              onSwitchPersona={onSwitchPersona}
              onRefreshPersonas={onRefreshPersonas}
              onCreatePersona={onCreatePersona}
              onUpdatePersona={onUpdatePersona}
              onDeletePersona={onDeletePersona}
              onGetPersonaContent={onGetPersonaContent}
              isPersonaSaving={isPersonaSaving}
              isPersonaContentLoading={isPersonaContentLoading}
              editingPersona={editingPersona}
              isPersonaGenerating={isPersonaGenerating}
              onGeneratePersona={onGeneratePersona}
              systemMessages={systemMessages}
              activeSystemMessage={activeSystemMessage}
              isSystemMessageSwitching={isSystemMessageSwitching}
              isSystemMessagesLoading={isSystemMessagesLoading}
              onSwitchSystemMessage={onSwitchSystemMessage}
              onRefreshSystemMessages={onRefreshSystemMessages}
              onCreateSystemMessage={onCreateSystemMessage}
              onUpdateSystemMessage={onUpdateSystemMessage}
              onDeleteSystemMessage={onDeleteSystemMessage}
              onGetSystemMessageContent={onGetSystemMessageContent}
              isSystemMessageSaving={isSystemMessageSaving}
              isSystemMessageContentLoading={isSystemMessageContentLoading}
              editingSystemMessage={editingSystemMessage}
            />
          )}
        </Reanimated.View>

        {/* Footer */}
        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.disconnectButton}
            onPress={() => {
              hapticWarning()
              Alert.alert(
                'Disconnect',
                'End the current session? You\u2019ll need to reconnect to continue.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Disconnect',
                    style: 'destructive',
                    onPress: () => {
                      hapticWarning()
                      onDisconnect()
                    }
                  }
                ]
              )
            }}
            activeOpacity={0.7}
            accessibilityLabel='Disconnect session'
            accessibilityRole='button'
          >
            <LogOut size={16} color={C.error} strokeWidth={2} />
            <Text style={styles.disconnectText}>Disconnect</Text>
          </TouchableOpacity>
        </View>
      </Reanimated.View>

      {/* Conversation management modal */}
      <ConversationActionsModal
        conversation={selectedConv}
        anchorPoint={popoverAnchor}
        onClose={closeActionsModal}
        onRename={onRenameConversation}
        onDelete={onDeleteConversation}
        onDeleteAll={onDeleteAllConversations}
        onTogglePin={onTogglePin}
        onToggleArchive={onToggleArchive}
        pinnedConversationIds={pinnedConversationIds}
        archivedConversationIds={archivedConversationIds}
        conversationColorLabels={conversationColorLabels}
        onSetColorLabel={onSetColorLabel}
      />

    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    zIndex: 50
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.5)'
  },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: SIDEBAR_WIDTH,
    backgroundColor: C.surface,
    borderRightWidth: 1,
    borderRightColor: C.border,
    flexDirection: 'column'
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  newChatButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: C.accent,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14
  },
  newChatText: {
    fontSize: 14,
    fontWeight: '600',
    color: C.bg,
    letterSpacing: 0.2
  },
  newChatButtonDisabled: {
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  newChatTextDisabled: {
    color: C.textMuted
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center'
  },

  // Tab content wrapper — flex:1 so all three tabs fill the remaining space
  tabContent: {
    flex: 1
  },

  // History section wrapper (search + ConversationHistoryTab)
  historySection: {
    flex: 1,
    paddingTop: 12
  },

  toolbarIconWrap: {
    position: 'relative'
  },
  toolbarBadge: {
    position: 'absolute',
    top: -5,
    right: -8,
    backgroundColor: C.accent,
    borderRadius: 7,
    minWidth: 14,
    height: 14,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center'
  },
  toolbarBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: C.bg
  },

  // Footer
  footer: {
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingVertical: 10,
    paddingHorizontal: 16
  },
  disconnectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8
  },
  disconnectText: {
    fontSize: 13,
    fontWeight: '600',
    color: C.error,
    letterSpacing: 0.2
  },

})
