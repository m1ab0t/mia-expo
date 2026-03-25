import React, {
  useRef,
  useEffect,
  useCallback,
  useMemo,
  useState,
  JSX
} from 'react'
import {
  View,
  Text,
  StyleSheet,
  Platform,
  AppState,
  AppStateStatus,
  AccessibilityInfo,
  BackHandler,
  Share,
  TouchableOpacity
} from 'react-native'
import { Worklet } from 'react-native-bare-kit'
// @ts-ignore - bundle is generated
import bundle from './app.bundle.mjs'
import RPC from 'bare-rpc'
import type { Duplex } from 'bare-stream'
import { RPC_MESSAGE, RPC_HEALTH_CHECK } from '../rpc-commands.mjs'
import {
  SafeAreaProvider,
  useSafeAreaInsets
} from 'react-native-safe-area-context'
import { Image as RNImage } from 'react-native'
import {
  KeyboardProvider,
  useKeyboardHandler
} from 'react-native-keyboard-controller'
import Reanimated, {
  FadeIn,
  FadeOut,
  useSharedValue,
  useAnimatedStyle,
  useAnimatedReaction,
  runOnJS
} from 'react-native-reanimated'

import {
  C,
  DOCUMENT_DIR,
  INPUT_DEFAULT_HEIGHT,
  generateId,
  hapticLight,
  hapticMedium,
  hapticSuccess,
  hapticWarning,
  setHapticsEnabled,
  MessageActionBar,
  Sidebar,
  QRScanner,
  ConnectionOverlay,
  getSavedKeyProfiles,
  addSavedKeyProfile,
  Settings,
  initializeNotifications,
  startAppStateTracking,
  addNotificationResponseListener,
  startForegroundService,
  stopForegroundService,
  AppHeader,
  ChatView,
  InputBar,
  ConnectScreen,
  SchedulerModal,
  MessageInfoSheet,
  MessageRawSheet,
  ConversationInfoSheet,
  SuggestionDialog,
  SuggestionsSheet,
  Toast,
  registerToast,
  CodeViewerModal,
  BookmarksSheet,
  EditKeyLabelModal
} from './components'
import type {
  TimelineEntry,
  ScheduledTask,
  ToastRef,
  ConversationLabelColor,
  ToolCallMetadata,
  ToolResultMetadata
} from './components'
import { parseMetadata } from './components'
import { validateTopicKey } from './components/validate-topic-key'
import { useRPCMessageHandler } from './components/useRPCMessageHandler'
import { SlashCommandPicker } from './components/SlashCommandPicker'
import { findSlashCommand, type SlashCommand } from './slash-commands/registry'

import {
  useBiometricAuth,
  useSettings,
  useMessageQueue,
  useConversationManager,
  useTimeline,
  useDraftPersistence,
  useAppAnimations,
  useUIState,
  UIStateProvider,
  usePlugins,
  useMode,
  usePersonas,
  useSystemMessages,
  useInChatSearch,
  useUnreadTracker,
  useMessagePreviews,
  useInputHistory,
  useMessageActions,
  useModals,
  useOfflineCache,
  useSuggestionActions,
  WorkletLogsProvider,
  useSetWorkletLogs,
  useConversationOrganizer,
  useImagePicker,
  useConversationSearch,
  useConversationLoadState,
  useConversationActions
} from './hooks'
import { useScrollBehavior } from './hooks/useScrollBehavior'

// ═════════════════════════════════════════════════════════════════════
//  Constants
// ═════════════════════════════════════════════════════════════════════

const AnimatedView = Reanimated.createAnimatedComponent(View)

// ═════════════════════════════════════════════════════════════════════
//  Main App Component
// ═════════════════════════════════════════════════════════════════════

function AppContent(): JSX.Element {
  const insets = useSafeAreaInsets()
  const toastRef = useRef<ToastRef>(null)

  // Register global toast bridge so deep components (markdown link handlers,
  // etc.) can trigger toasts without threading refs through props.
  useEffect(() => {
    registerToast((msg, type) => toastRef.current?.show(msg, type))
    return () => registerToast(() => {})
  }, [])

  // ── Keyboard ──────────────────────────────────────────────────────
  const keyboardHeight = useSharedValue(0)
  useKeyboardHandler(
    {
      onMove: (e) => {
        'worklet'
        keyboardHeight.value = e.height
      },
      onEnd: (e) => {
        'worklet'
        keyboardHeight.value = e.height
      }
    },
    []
  )
  const containerAnimatedStyle = useAnimatedStyle(() => ({
    paddingBottom: keyboardHeight.value
  }))
  const inputAreaAnimatedStyle = useAnimatedStyle(() => {
    const isKeyboardOpen = keyboardHeight.value > 0
    return { paddingBottom: isKeyboardOpen ? 12 : insets.bottom + 16 }
  }, [insets.bottom])

  // ── All UI state ──────────────────────────────────────────────────
  const ui = useUIState()
  // Stable setter — won't re-render AppContent when logs change
  const setWorkletLogs = useSetWorkletLogs()

  // ── Modal orchestration ─────────────────────────────────────────────
  const modals = useModals(ui)

  // ── Conversation ID ref (shared with RPC handler) ─────────────────
  // Declared early so navigation callbacks (newConversation, selectConversation)
  // can write to it synchronously *before* the React render cycle runs.
  // The RPC handler uses the same ref object for its event filter so the
  // filter sees the updated value immediately without waiting for a render.
  const currentConversationIdRef = useRef<string | null>(null)

  // ── Plugin management ─────────────────────────────────────────────
  const {
    plugins,
    activePlugin: activePluginName,
    isSwitching: isPluginSwitching,
    isLoading: isPluginsLoading,
    isTimedOut: isPluginsTimedOut,
    setPlugins,
    setActivePlugin,
    setIsSwitching,
    setTestResult,
    isTesting: isPluginTesting,
    testResult: pluginTestResult,
    requestPlugins,
    switchPlugin,
    testPlugin
  } = usePlugins()

  // ── Mode switching (coding / general) ───────────────────────────
  const {
    activeMode,
    isSwitching: isModeSwitching,
    setActiveMode,
    setIsSwitching: setIsModeSwitching,
    switchMode
  } = useMode()

  // ── Persona management ──────────────────────────────────────────
  const {
    personas,
    activePersona: activePersonaName,
    isSwitching: isPersonaSwitching,
    isLoading: isPersonasLoading,
    isSaving: isPersonaSaving,
    isContentLoading: isPersonaContentLoading,
    editingPersona,
    setPersonas: setPersonasList,
    setActivePersona: setActivePersonaName,
    setIsSwitching: setIsPersonaSwitching,
    setIsSaving: setIsPersonaSaving,
    setIsContentLoading: setIsPersonaContentLoading,
    setEditingPersona,
    requestPersonas,
    switchPersona,
    createPersona,
    updatePersona,
    deletePersona,
    getPersonaContent,
    isGenerating: isPersonaGenerating,
    setIsGenerating: setIsPersonaGenerating,
    generatePersona
  } = usePersonas()

  // ── System message management ────────────────────────────────────
  const {
    systemMessages,
    activeSystemMessage: activeSystemMessageName,
    isSwitching: isSystemMessageSwitching,
    isLoading: isSystemMessagesLoading,
    isSaving: isSystemMessageSaving,
    isContentLoading: isSystemMessageContentLoading,
    setSystemMessages: setSystemMessagesList,
    setActiveSystemMessage: setActiveSystemMessageName,
    setIsSwitching: setIsSystemMessageSwitching,
    setIsSaving: setIsSystemMessageSaving,
    setIsContentLoading: setIsSystemMessageContentLoading,
    editingSystemMessage,
    setEditingSystemMessage,
    requestSystemMessages,
    switchSystemMessage,
    createSystemMessage,
    updateSystemMessage,
    deleteSystemMessage,
    getSystemMessageContent
  } = useSystemMessages()

  // ── History load + pull-to-refresh timeout state ─────────────────
  // Safety timeouts prevent the skeleton/spinner from spinning forever when
  // the server never responds to a history_request or load_conversation.
  // See hooks/useConversationLoadState.ts for implementation details.
  const {
    historyLoadError,
    setHistoryLoadError,
    isLoadingConversation,
    setIsLoadingConversation,
    cancelHistoryTimeout,
    cancelRefreshTimeout,
    startHistoryTimeout,
    startRefreshTimeout
  } = useConversationLoadState()

  // Tracks whether the user explicitly requested a new conversation (vs a
  // passive reconnect).  Used by the RPC message handler to drop stale
  // history that arrives in-flight after new_conversation is pressed.
  const pendingNewConversationRef = useRef<boolean>(false)
  // True on init and after disconnect so the next conversations update will
  // auto-select and show the skeleton while restoring the previous session.
  // Cleared by newConversation() so pressing New Chat never shows the skeleton.
  const restoringPreviousConversationRef = useRef<boolean>(true)

  // Stable ref pointing to the RPC handler's resetStreamingState function.
  // We need a ref bridge because clearConversationUI is defined before
  // useRPCMessageHandler is called (hooks must preserve order), so we can't
  // reference resetStreamingState directly in its dependency array.
  const resetStreamingStateRef = useRef<() => void>(() => {})
  // Same pattern for abortStreaming — lets stopGenerating call it before
  // useRPCMessageHandler has run.
  const abortStreamingRef = useRef<() => void>(() => {})
  // Guards the "Reconnected" toast so it only fires after an actual
  // mid-session disconnect (never on initial connection).
  const wasDisconnectedRef = useRef(false)
  // Prevents auto-connect-on-launch from firing more than once per session.
  const autoConnectAttemptedRef = useRef(false)

  // ── Scheduler tasks ───────────────────────────────────────────────
  const [schedulerTasks, setSchedulerTasks] = React.useState<ScheduledTask[]>(
    []
  )

  // ── Conversation search ───────────────────────────────────────────
  const {
    searchResults,
    handleSearch,
    handleSearchResults,
    clearSearchResults
  } = useConversationSearch(ui.workletRPC)

  // ── Cross-cutting hooks ───────────────────────────────────────────
  const { settings, updateSetting } = useSettings({
    onError: (msg) => toastRef.current?.show(msg, 'error')
  })
  const {
    queueRef: messageQueueRef,
    enqueue: enqueueMessage,
    dequeue: dequeueMessage
  } = useMessageQueue()
  const [isUnlocked, retryBiometric, authFailed] = useBiometricAuth()
  const { addToHistory } = useInputHistory()

  // ── Timeline (replaces messages[], toolExecutions, rawLogEntries, messagesWithTools) ──
  const tl = useTimeline()

  const {
    conversations,
    isLoadingConversations,
    setConversations,
    resetConversations,
    renameConversation
  } = useConversationManager({
    workletRPC: ui.workletRPC
  })

  // ── Unread tracking ────────────────────────────────────────────────
  const {
    unreadIds,
    unreadCount,
    markAsRead,
    syncConversations: syncUnread,
    reset: resetUnread
  } = useUnreadTracker()

  // ── Message previews (sidebar snippets) ─────────────────────────
  const {
    previews: messagePreviews,
    updatePreview,
    removePreview,
    removePreviews
  } = useMessagePreviews()

  // ── Offline cache ──────────────────────────────────────────────────
  const offlineCache = useOfflineCache()
  const [isOfflineMode, setIsOfflineMode] = useState(false)

  // Track the ID of the last entry used for the preview so we avoid
  // redundant state updates during streaming / tool-call bursts.
  const lastPreviewEntryIdRef = useRef<string | null>(null)

  useEffect(() => {
    const convId = tl.currentConversationId
    if (!convId || tl.timeline.length === 0) return

    // Walk backwards to find the most recent completed user or assistant message.
    for (let i = tl.timeline.length - 1; i >= 0; i--) {
      const entry = tl.timeline[i]
      if (
        (entry.type === 'user_message' || entry.type === 'assistant_text') &&
        !entry.isStreaming &&
        entry.content.trim()
      ) {
        if (entry.id !== lastPreviewEntryIdRef.current) {
          lastPreviewEntryIdRef.current = entry.id
          updatePreview(
            convId,
            entry.type === 'user_message' ? 'user' : 'assistant',
            entry.content,
            entry.timestamp
          )
        }
        break
      }
    }
  }, [tl.timeline, tl.currentConversationId, updatePreview])

  // ── Offline cache: load on mount if no connection ──────────────────
  useEffect(() => {
    // Skip if already connected
    if (ui.workletRPC) return
    ;(async () => {
      try {
        const meta = await offlineCache.loadCacheMeta()
        if (!meta) return
        // Double-check connection didn't arrive while loading
        if (ui.workletRPC) return

        const cachedConvs = await offlineCache.loadCachedConversations()
        if (!cachedConvs || cachedConvs.length === 0) return

        setConversations(cachedConvs)

        if (meta.currentConversationId) {
          const cachedTimeline = await offlineCache.loadCachedTimeline(
            meta.currentConversationId
          )
          if (cachedTimeline && cachedTimeline.length > 0) {
            tl.setTimeline(cachedTimeline)
            tl.setCurrentConversationId(meta.currentConversationId)
            currentConversationIdRef.current = meta.currentConversationId
          }
        }

        setIsOfflineMode(true)
      } catch {
        // Silent — no cache means no offline mode
      }
    })()
  }, [])

  // ── Conversation operations ───────────────────────────────────────
  const {
    clearConversationUI,
    newConversation,
    selectConversation,
    retryLoadConversation,
    deleteConversation,
    handleRenameConversation,
    deleteAllConversations,
    deleteMultipleConversations
  } = useConversationActions({
    tl,
    ui,
    toastRef,
    currentConversationIdRef,
    pendingNewConversationRef,
    restoringPreviousConversationRef,
    resetStreamingStateRef,
    cancelHistoryTimeout,
    startHistoryTimeout,
    setIsLoadingConversation,
    setHistoryLoadError,
    markAsRead,
    removePreview,
    removePreviews,
    renameConversation
  })

  // ── Animations ────────────────────────────────────────────────────
  const { connectFade, headerSlide, scrollButtonScale } = useAppAnimations(
    ui.showScrollToBottom
  )

  // ── Draft persistence ─────────────────────────────────────────────
  const { draftIds } = useDraftPersistence({
    currentConversationId: tl.currentConversationId,
    inputMessage: ui.inputMessage,
    setInputMessage: ui.setInputMessage
  })

  // ── Suggestion actions ──────────────────────────────────────────
  const {
    suggestionsFullStore,
    setSuggestionsFullStore,
    handleSuggestionStartTask,
    handleSuggestionDismiss,
    handleSuggestionRestore,
    handleSuggestionDelete,
    handleRefreshSuggestions,
    handleRequestFullStore,
    handleClearHistory
  } = useSuggestionActions({
    ui,
    tl,
    newConversation,
    closeSuggestionsSheet: modals.closeSuggestionsSheet,
    toastRef
  })

  // ── Stable RPC callbacks (prevent handleRPCMessage recreation on every render)
  const onPersonaSaved = useCallback(() => {
    if (ui.workletRPC) requestPersonas(ui.workletRPC)
  }, [ui.workletRPC, requestPersonas])
  const onPersonaSaveError = useCallback((errorMsg: string) => {
    hapticWarning()
    toastRef.current?.show(errorMsg, 'error')
  }, [])
  const onPersonaContentLoaded = useCallback((name: string, content: string) => {
    setEditingPersona({ name, content })
  }, [setEditingPersona])
  const onPersonaGenerated = useCallback((content: string) => {
    setEditingPersona({ name: '', content })
  }, [setEditingPersona])
  const onSystemMessageSaved = useCallback(() => {
    if (ui.workletRPC) requestSystemMessages(ui.workletRPC)
  }, [ui.workletRPC, requestSystemMessages])
  const onSystemMessageSaveError = useCallback((errorMsg: string) => {
    hapticWarning()
    toastRef.current?.show(errorMsg, 'error')
  }, [])
  const onSystemMessageContentLoaded = useCallback((name: string, content: string) => {
    setEditingSystemMessage({ name, content })
  }, [setEditingSystemMessage])
  const onSystemMessageSwitchError = useCallback((errorMsg: string) => {
    hapticWarning()
    toastRef.current?.show(errorMsg, 'error')
  }, [])
  const onPluginSwitchError = useCallback((errorMsg: string) => {
    hapticWarning()
    toastRef.current?.show(errorMsg, 'error')
  }, [])
  const onPersonaSwitchError = useCallback((errorMsg: string) => {
    hapticWarning()
    toastRef.current?.show(errorMsg, 'error')
  }, [])
  const onConnectionLost = useCallback(() => {
    if (!wasDisconnectedRef.current) {
      wasDisconnectedRef.current = true
      hapticWarning()
      toastRef.current?.show('Connection lost — reconnecting…', 'error')
    }
  }, [])
  const onConnectionRestored = useCallback(() => {
    if (wasDisconnectedRef.current) {
      wasDisconnectedRef.current = false
      hapticSuccess()
      toastRef.current?.show('Reconnected', 'success')
    }
  }, [])
  const onConversationLoaded = useCallback(() => {
    cancelRefreshTimeout()
    ui.setIsRefreshing(false)
    setIsLoadingConversation(false)
  }, [cancelRefreshTimeout, setIsLoadingConversation])

  // ── RPC message handler ───────────────────────────────────────────
  const { handleRPCMessage, viewModeRef, resetStreamingState, abortStreaming } =
    useRPCMessageHandler({
      timeline: tl,
      setIsTyping: ui.setIsTyping,
      setIsGenerating: ui.setIsGenerating,
      setIsConnected: ui.setIsConnected,
      setConnectionStage: ui.setConnectionStage,
      setShowConnectionOverlay: ui.setShowConnectionOverlay,
      setConnectionStatusText: ui.setConnectionStatusText,
      setWorkletLogs,
      setConversations,
      setRouteInfo: ui.setRouteInfo,
      showConnectionOverlayRef: ui.showConnectionOverlayRef,
      reduceMotionRef: ui.reduceMotionRef,
      conversationIdRef: currentConversationIdRef,
      pendingNewConversationRef,
      restoringPreviousConversationRef,
      setPlugins,
      setActivePlugin,
      setIsSwitching,
      setActiveMode,
      setIsModeSwitching,
      onModeSwitched: () => hapticSuccess(),
      setPersonas: setPersonasList,
      setActivePersona: setActivePersonaName,
      setIsPersonaSwitching,
      setIsPersonaSaving,
      setIsPersonaContentLoading,
      onPersonaSwitched: () => hapticSuccess(),
      onPersonaSaved,
      onPersonaSaveError,
      onPersonaContentLoaded,
      setIsPersonaGenerating,
      onPersonaGenerated,
      setSystemMessages: setSystemMessagesList,
      setActiveSystemMessage: setActiveSystemMessageName,
      setIsSystemMessageSwitching,
      setIsSystemMessageSaving,
      setIsSystemMessageContentLoading,
      onSystemMessageSaved,
      onSystemMessageSaveError,
      onSystemMessageContentLoaded,
      onSystemMessageSwitched: (name: string | null) => {
        hapticSuccess()
        toastRef.current?.show(
          name ? `Switched to ${name}` : 'System message cleared',
          'success'
        )
      },
      onSystemMessageSwitchError,
      onPluginSwitchError,
      onPersonaSwitchError,
      onPluginTestResult: (result) => {
        setTestResult(result)
      },
      onConnectionLost,
      onConnectionRestored,
      setSchedulerTasks,
      setShowSettings: ui.setShowSettings,
      setViewMode: ui.setViewMode,
      onSearchResults: handleSearchResults,
      onConversationLoaded,
      onHistoryLoaded: () => {
        cancelHistoryTimeout()
        setHistoryLoadError(false)
      },
      setSuggestions: ui.setSuggestions,
      setIsGeneratingSuggestions: ui.setIsGeneratingSuggestions,
      setDailyGreeting: ui.setDailyGreeting,
      setGreetings: ui.setGreetings,
      onSuggestionsFull: setSuggestionsFullStore,
      setIsLoadingConversation,
      setTokenUsage: ui.setTokenUsage,
      setSessionCost: ui.setSessionCost,
      onCacheConversations: (convs) => {
        offlineCache.cacheConversations(convs)
        offlineCache.pruneOldTimelines(convs.map((c) => c.id))
      },
      onCacheTimeline: offlineCache.cacheTimeline,
      onCacheMeta: offlineCache.cacheMeta,
    })

  const handleRPCMessageRef = useRef(handleRPCMessage)
  useEffect(() => {
    handleRPCMessageRef.current = handleRPCMessage
  }, [handleRPCMessage])

  // Keep resetStreamingStateRef pointing at the latest version of the function.
  useEffect(() => {
    resetStreamingStateRef.current = resetStreamingState
  }, [resetStreamingState])

  // Keep abortStreamingRef in sync with the latest hook instance.
  useEffect(() => {
    abortStreamingRef.current = abortStreaming
  }, [abortStreaming])

  // Keep refs in sync
  useEffect(() => {
    viewModeRef.current = ui.viewMode
  }, [ui.viewMode, viewModeRef])
  useEffect(() => {
    tl.loadingHistoryRef.current = tl.loadingHistory
  }, [tl.loadingHistory])
  // NOTE: intentionally NOT syncing currentConversationIdRef from state here.
  // All navigation paths (selectConversation, newConversation, history handler,
  // conversations handler) already update the ref synchronously. A useEffect
  // that also does it fires AFTER the render and can race with rapid conversation
  // switches — e.g. A→B→C: the B state-update effect overwrites the ref back
  // to 'B' even though the user is already on C, causing event filter mismatches
  // and message bleed-through.

  // ── Effects ───────────────────────────────────────────────────────

  // Clear offline mode when the daemon connects
  useEffect(() => {
    if (ui.isConnected && isOfflineMode) {
      setIsOfflineMode(false)
    }
  }, [ui.isConnected, isOfflineMode])

  // Sync haptics setting to the Utils module-level gate
  useEffect(() => {
    setHapticsEnabled(settings.hapticsEnabled)
  }, [settings.hapticsEnabled])

  // Sync unread indicators whenever the conversation list or active conversation changes
  useEffect(() => {
    syncUnread(conversations, tl.currentConversationId)
  }, [conversations, tl.currentConversationId, syncUnread])

  useEffect(() => {
    if (isUnlocked)
      getSavedKeyProfiles()
        .then(ui.setSavedKeys)
        .catch(() => {})
  }, [isUnlocked])

  useEffect(() => {
    if (!isUnlocked) return
    initializeNotifications()
    const appSub = startAppStateTracking()
    const tapSub = addNotificationResponseListener(() => {
      ui.scrollViewRef.current?.scrollToEnd({ animated: true })
    })
    return () => {
      appSub.remove()
      tapSub.remove()
    }
  }, [isUnlocked])

  useEffect(() => {
    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (nextAppState === 'background' || nextAppState === 'inactive') {
        ui.inputRef.current?.blur()
        keyboardHeight.value = 0
      }
    }
    const subscription = AppState.addEventListener(
      'change',
      handleAppStateChange
    )
    return () => subscription.remove()
  }, [])

  // Tracks the OS-level reduce-motion accessibility flag separately so we can
  // combine it with the user's in-app preference (either alone enables it).
  const systemReduceMotionRef = useRef(false)

  useEffect(() => {
    const applyReduceMotion = (systemEnabled: boolean): void => {
      systemReduceMotionRef.current = systemEnabled
      const combined = systemEnabled || settings.reduceMotion
      ui.setReduceMotion(combined)
      ui.reduceMotionRef.current = combined
    }
    AccessibilityInfo.isReduceMotionEnabled().then(applyReduceMotion)
    const sub = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      applyReduceMotion
    )
    return () => sub.remove()
  }, [settings.reduceMotion])

  useEffect(() => {
    if (Platform.OS !== 'android') return
    const backHandler = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (ui.selectedMessage) {
          ui.setSelectedMessage(null)
          return true
        }
        return false
      }
    )
    return () => backHandler.remove()
  }, [ui.selectedMessage])

  // Auto-scroll to bottom
  useEffect(() => {
    if (!ui.isNearBottomRef.current) return
    const timer = setTimeout(
      () => ui.scrollViewRef.current?.scrollToEnd({ animated: false }),
      100
    )
    return () => clearTimeout(timer)
  }, [tl.timeline, ui.isTyping])

  // Auto-scroll when keyboard opens so the last message stays visible
  const scrollForKeyboard = useCallback(() => {
    if (!ui.isNearBottomRef.current) return
    setTimeout(
      () => ui.scrollViewRef.current?.scrollToEnd({ animated: true }),
      50
    )
  }, [])

  useAnimatedReaction(
    () => keyboardHeight.value,
    (cur, prev) => {
      if (cur > 0 && (prev === null || prev === 0)) {
        runOnJS(scrollForKeyboard)()
      }
    }
  )

  // Request plugin list when connected or when Settings is opened
  useEffect(() => {
    if (ui.isConnected && ui.workletRPC) {
      requestPlugins(ui.workletRPC)
    }
  }, [ui.isConnected, ui.workletRPC, ui.showSettings, requestPlugins])

  // Request persona list when connected or when Settings is opened
  useEffect(() => {
    if (ui.isConnected && ui.workletRPC) {
      requestPersonas(ui.workletRPC)
    }
  }, [ui.isConnected, ui.workletRPC, ui.showSettings, requestPersonas])

  // Request system message list when connected
  useEffect(() => {
    if (ui.isConnected && ui.workletRPC) {
      requestSystemMessages(ui.workletRPC)
    }
  }, [ui.isConnected, ui.workletRPC, requestSystemMessages])

  const handleViewSuggestions = modals.openSuggestionsSheet

  // Re-assert new_conversation on reconnect when the user tapped the button
  // before the worklet disconnected.  If the worklet died before the message
  // reached the daemon, the daemon still holds the old conversation ID and
  // would replay stale history on the new connection.  Resending ensures the
  // daemon state is consistent with what the user intended.
  useEffect(() => {
    if (!ui.isConnected || !ui.workletRPC) return
    if (!pendingNewConversationRef.current) return
    const req = ui.workletRPC.request(RPC_MESSAGE)
    req.send(JSON.stringify({ type: 'new_conversation' }))
  }, [ui.isConnected, ui.workletRPC])

  // Flush queued messages when reconnected
  useEffect(() => {
    if (
      !ui.isConnected ||
      !ui.workletRPC ||
      messageQueueRef.current.length === 0
    )
      return
    const pending = [...messageQueueRef.current]
    let sentCount = 0
    for (const queued of pending) {
      let payload = queued.text
      if (queued.image)
        payload = JSON.stringify({
          text: queued.text || 'Sent an image',
          image: queued.image
        })
      try {
        const req = ui.workletRPC.request(RPC_MESSAGE)
        req.send(payload)
        tl.updateEntry(queued.id, { isQueued: false })
        dequeueMessage(queued.id)
        sentCount++
      } catch {
        // Mark the failed message and all remaining as failed so the user
        // can tap-to-retry each one individually instead of leaving them
        // stuck in a "Queued" limbo state.
        const remaining = pending.slice(pending.indexOf(queued))
        for (const msg of remaining) {
          tl.updateEntry(msg.id, { isQueued: false, isSendFailed: true })
          dequeueMessage(msg.id)
        }
        hapticWarning()
        toastRef.current?.show(
          remaining.length > 1
            ? `${remaining.length} messages failed — tap to retry`
            : 'Failed to send — check connection',
          'error'
        )
        break
      }
    }
    if (sentCount > 0) ui.setIsTyping(true)
  }, [ui.isConnected, ui.workletRPC, dequeueMessage])

  // ── Connection management ─────────────────────────────────────────
  const startWorklet = useCallback(
    (keyOverride?: string, { silent = false } = {}): void => {
      const raw = keyOverride || ui.topicKey.trim()
      if (!raw) {
        toastRef.current?.show('Please enter a P2P topic key', 'error')
        return
      }

      const validation = validateTopicKey(raw)
      if (!validation.valid || !validation.hex) {
        hapticWarning()
        toastRef.current?.show(
          validation.error || 'Invalid connection key',
          'error'
        )
        return
      }
      const key = validation.hex

      if (ui.workletInstanceRef.current) {
        try {
          ui.workletInstanceRef.current.terminate()
        } catch {}
        ui.workletInstanceRef.current = null
      }

      const worklet = new Worklet()
      worklet.start('/app.bundle', bundle, [DOCUMENT_DIR, key])
      ui.workletInstanceRef.current = worklet
      ui.setWorkletInstance(worklet)

      if (ui.keepAliveRef.current) ui.keepAliveRef.current.remove()
      if (ui.keepAliveIntervalRef.current) {
        clearInterval(ui.keepAliveIntervalRef.current)
        ui.keepAliveIntervalRef.current = null
      }

      // Create RPC channel before AppState listener so the closure can
      // reference `rpc` directly (avoids stale React state captures).
      const { IPC } = worklet
      const rpc = new RPC(
        IPC as unknown as Duplex,
        (req: RPC.IncomingRequest) => handleRPCMessageRef.current(req)
      )
      ui.setWorkletRPC(rpc)

      let backgroundSince = 0

      ui.keepAliveRef.current = AppState.addEventListener(
        'change',
        async (state: AppStateStatus) => {
          if (state === 'background') {
            backgroundSince = Date.now()
            try {
              worklet.resume()
            } catch {}
            // Re-assert the foreground service every time we go to background.
            // Android can silently kill a foreground service under memory pressure;
            // calling startService() again is idempotent and ensures it's running.
            startForegroundService()
            if (ui.keepAliveIntervalRef.current)
              clearInterval(ui.keepAliveIntervalRef.current)
            ui.keepAliveIntervalRef.current = setInterval(() => {
              try {
                worklet.resume()
              } catch {}
              // Periodically re-assert the foreground service so Android cannot
              // silently kill it between transitions.
              startForegroundService()
            }, 10_000)
          } else if (state === 'active') {
            try {
              worklet.resume()
            } catch {}
            if (ui.keepAliveIntervalRef.current) {
              clearInterval(ui.keepAliveIntervalRef.current)
              ui.keepAliveIntervalRef.current = null
            }

            if (!ui.topicKey) return

            const wasBackgroundedMs = backgroundSince
              ? Date.now() - backgroundSince
              : 0
            backgroundSince = 0

            // If backgrounded for a very long time, the worklet is almost
            // certainly dead. Restart it.
            if (wasBackgroundedMs > 300_000) {
              console.log(
                `[Reconnect] Backgrounded ${Math.round(wasBackgroundedMs / 1000)}s — restarting worklet`
              )
              startWorklet(undefined, { silent: true })
              return
            }

            // For shorter background durations, probe the worklet with a
            // health-check RPC. If the worklet is dead or the P2P connection
            // dropped, restart silently. Give the backend's Bare.on('resume')
            // handler time to refresh DHT discovery before we check.
            const HEALTH_TIMEOUT_MS = 8_000
            let settled = false
            const timeout = setTimeout(() => {
              if (settled) return
              settled = true
              console.log(
                '[Reconnect] Health check timed out — worklet unresponsive, restarting'
              )
              startWorklet(undefined, { silent: true })
            }, HEALTH_TIMEOUT_MS)

            await new Promise((r) => setTimeout(r, 2_000))

            try {
              const req = rpc.request(RPC_HEALTH_CHECK)
              req.send('ping')
              req
                .reply('utf-8')
                .then((raw: any) => {
                  if (settled) return
                  settled = true
                  clearTimeout(timeout)
                  try {
                    const { connected } = JSON.parse(raw)
                    if (!connected) {
                      console.log(
                        '[Reconnect] Health check: P2P disconnected — backend reconnect in progress'
                      )
                    } else {
                      console.log('[Reconnect] Health check: still connected ✓')
                    }
                  } catch {
                    console.log(
                      '[Reconnect] Health check: bad response — restarting'
                    )
                    startWorklet(undefined, { silent: true })
                  }
                })
                .catch(() => {
                  if (settled) return
                  settled = true
                  clearTimeout(timeout)
                  console.log(
                    '[Reconnect] Health check RPC error — restarting worklet'
                  )
                  startWorklet(undefined, { silent: true })
                })
            } catch {
              if (!settled) {
                settled = true
                clearTimeout(timeout)
                console.log(
                  '[Reconnect] Failed to send health check — restarting worklet'
                )
                startWorklet(undefined, { silent: true })
              }
            }
          }
        }
      )

      if (!silent) {
        ui.setConnectionStage('connecting')
        ui.setShowConnectionOverlay(true)
        ui.showConnectionOverlayRef.current = true
      }

      addSavedKeyProfile(key)
        .then(() => getSavedKeyProfiles().then(ui.setSavedKeys))
        .catch(() => {
          hapticWarning()
          toastRef.current?.show('Failed to save key profile', 'error')
        })
    },
    [ui.topicKey]
  )

  const disconnect = useCallback((): void => {
    stopForegroundService()
    if (ui.keepAliveRef.current) {
      ui.keepAliveRef.current.remove()
      ui.keepAliveRef.current = null
    }
    if (ui.keepAliveIntervalRef.current) {
      clearInterval(ui.keepAliveIntervalRef.current)
      ui.keepAliveIntervalRef.current = null
    }
    if (ui.workletInstance) {
      try {
        ui.workletInstance.terminate()
      } catch {}
    }
    ui.workletInstanceRef.current = null
    ui.setWorkletRPC(null)
    ui.setWorkletInstance(null)
    ui.setIsConnected(false)
    wasDisconnectedRef.current = false
    ui.setIsGeneratingSuggestions(false)
    tl.clearTimeline()
    setWorkletLogs([])
    ui.setIsTyping(false)
    ui.setIsGenerating(false)
    ui.setViewMode('chat')
    ui.setSidebarOpen(false)
    ui.setShowConnectionOverlay(false)
    ui.showConnectionOverlayRef.current = false
    tl.setCurrentConversationId(null)
    // Sync ref immediately — no useEffect does this anymore (removed to fix
    // rapid-switch race where a stale state update would overwrite the ref).
    currentConversationIdRef.current = null
    // Allow the next reconnect to auto-restore the previous conversation
    // with a skeleton while history is loading.
    restoringPreviousConversationRef.current = true
    // Reset conversations and clear the loading flag so the Sidebar shows the
    // skeleton (not "No conversations yet") the next time we reconnect.
    resetConversations()
    resetUnread()
  }, [
    ui.workletInstance,
    tl,
    resetConversations,
    resetUnread,
    currentConversationIdRef,
    restoringPreviousConversationRef
  ])

  const handleRestartServer = useCallback((): void => {
    if (!ui.workletRPC) return
    const req = ui.workletRPC.request(RPC_MESSAGE)
    req.send(JSON.stringify({ type: 'restart_request' }))
  }, [ui.workletRPC])

  // Auto-connect on launch: if the user has a saved key and is not already
  // connected, reconnect using the most-recently-used key (first in the list,
  // since addSavedKeyProfile always prepends). The flag prevents this from
  // firing again when savedKeys reloads after a label edit or disconnect.
  useEffect(() => {
    if (!isUnlocked) return
    if (ui.workletRPC) return
    if (autoConnectAttemptedRef.current) return
    if (ui.savedKeys.length === 0) return
    autoConnectAttemptedRef.current = true
    const lastKey = ui.savedKeys[0].key
    ui.setTopicKey(lastKey)
    startWorklet(lastKey)
  }, [isUnlocked, ui.savedKeys, ui.workletRPC, startWorklet])

  // If the connection gets stuck in 'syncing' for more than 4 seconds without
  // transitioning to 'connected', trigger a fresh connection via the overlay.
  // This handles the case where the app resumes from background and the P2P
  // handshake completes but connection_ready never arrives.
  useEffect(() => {
    if (ui.connectionStage !== 'syncing') return
    // Don't interfere if the connection overlay is already visible.
    if (ui.showConnectionOverlayRef.current) return
    const timer = setTimeout(() => {
      console.log(
        '[Reconnect] Stuck in syncing for 4s — restarting via connection overlay'
      )
      disconnect()
      setTimeout(() => startWorklet(), 300)
    }, 4_000)
    return () => clearTimeout(timer)
  }, [ui.connectionStage, disconnect, startWorklet, ui.showConnectionOverlayRef])

  // ── Export conversation ───────────────────────────────────────────
  const handleExportConversation = useCallback(async (): Promise<void> => {
    const EXPORTABLE_TYPES = new Set([
      'user_message',
      'assistant_text',
      'tool_call',
      'tool_result',
      'thinking',
      'error'
    ])
    const exportEntries = tl.timeline.filter((e) =>
      EXPORTABLE_TYPES.has(e.type)
    )
    if (exportEntries.length === 0) return

    const title =
      conversations.find((c) => c.id === tl.currentConversationId)?.title ??
      'Conversation'

    const dateStr = new Date().toLocaleDateString(undefined, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })

    const lines: string[] = [
      `# ${title}`,
      `*Exported from Mia · ${dateStr}*`,
      ''
    ]

    for (const entry of exportEntries) {
      switch (entry.type) {
        case 'user_message':
          lines.push('**You**')
          lines.push(entry.content)
          lines.push('')
          break
        case 'assistant_text':
          lines.push('**Mia**')
          lines.push(entry.content)
          lines.push('')
          break
        case 'tool_call': {
          const meta = parseMetadata<ToolCallMetadata>(entry)
          const label = meta?.toolName ?? 'Tool'
          const cmd = meta?.command ?? meta?.toolInput ?? entry.content
          lines.push(`> **${label}**`)
          lines.push(`> \`\`\``)
          lines.push(`> ${cmd}`)
          lines.push(`> \`\`\``)
          lines.push('')
          break
        }
        case 'tool_result': {
          const meta = parseMetadata<ToolResultMetadata>(entry)
          const output = meta?.toolResult ?? entry.content
          if (output) {
            const statusIcon = meta?.status === 'error' ? '✗' : '✓'
            lines.push(`> ${statusIcon} Output:`)
            // Limit exported output to avoid giant share payloads
            const trimmed =
              output.length > 2000
                ? output.slice(0, 2000) + '\n… (truncated)'
                : output
            lines.push(`> \`\`\``)
            for (const line of trimmed.split('\n')) {
              lines.push(`> ${line}`)
            }
            lines.push(`> \`\`\``)
            lines.push('')
          }
          break
        }
        case 'thinking':
          lines.push('*💭 Thinking…*')
          lines.push(`> ${entry.content}`)
          lines.push('')
          break
        case 'error':
          lines.push(`**⚠️ Error:** ${entry.content}`)
          lines.push('')
          break
      }
    }

    try {
      const result = await Share.share({ message: lines.join('\n'), title })
      if (result.action === Share.sharedAction) {
        hapticSuccess()
        toastRef.current?.show('Conversation exported', 'success')
      }
    } catch {
      hapticWarning()
      toastRef.current?.show('Failed to export — please try again', 'error')
    }
  }, [tl.timeline, tl.currentConversationId, conversations])

  // ── History / refresh ─────────────────────────────────────────────
  const loadMoreHistory = useCallback((): void => {
    if (!ui.workletRPC || !tl.oldestTimestamp || tl.loadingHistory) return
    // Clear any previous error and arm a safety timeout so the spinner can't
    // get permanently stuck if the server never responds.
    setHistoryLoadError(false)
    tl.setLoadingHistory(true)
    startHistoryTimeout(() => {
      tl.setLoadingHistory(false)
      tl.loadingHistoryRef.current = false
      setHistoryLoadError(true)
    })
    const req = ui.workletRPC.request(RPC_MESSAGE)
    req.send(
      JSON.stringify({
        type: 'history_request',
        conversationId: tl.currentConversationId,
        before: tl.oldestTimestamp,
        limit: 100
      })
    )
  }, [
    ui.workletRPC,
    tl.oldestTimestamp,
    tl.loadingHistory,
    tl.currentConversationId,
    startHistoryTimeout
  ])

  const handleRefresh = useCallback((): void => {
    if (!ui.workletRPC || !tl.currentConversationId || ui.isRefreshing) return
    ui.setIsRefreshing(true)
    hapticLight()
    clearConversationUI()
    startRefreshTimeout(() => {
      ui.setIsRefreshing(false)
      toastRef.current?.show('Refresh timed out — pull to retry', 'error')
    })
    const req = ui.workletRPC.request(RPC_MESSAGE)
    req.send(
      JSON.stringify({
        type: 'load_conversation',
        conversationId: tl.currentConversationId
      })
    )
  }, [
    ui.workletRPC,
    tl.currentConversationId,
    ui.isRefreshing,
    clearConversationUI,
    startRefreshTimeout
  ])

  // ── Message actions (hook) ──────────────────────────────────────────
  const {
    handleEntryLongPress,
    handleActionBarCopy,
    handleActionBarQuote,
    handleActionBarInfo,
    handleActionBarRaw,
    handleActionBarShare,
    bookmarkedIds,
    handleToggleBookmark,
    handleRemoveBookmark,
    currentBookmarkCount
  } = useMessageActions({
    selectedMessage: ui.selectedMessage,
    setSelectedMessage: ui.setSelectedMessage,
    setInputMessage: ui.setInputMessage,
    inputRef: ui.inputRef as React.RefObject<{ focus(): void } | null>,
    timeline: tl.timeline,
    settings,
    updateSetting,
    toastRef,
    onShowInfo: modals.openInfoSheet,
    onShowRaw: modals.openRawSheet
  })

  // ── Pin / archive / colour-label management ──────────────────────
  const { handleTogglePin, handleToggleArchive, handleSetColorLabel } =
    useConversationOrganizer({ settings, updateSetting, toastRef })

  // ── Scroll behaviour (new-message counter + scroll handlers) ─────
  const { handleScroll, scrollToBottom } = useScrollBehavior({
    timeline: tl.timeline,
    isNearBottomRef: ui.isNearBottomRef,
    scrollViewRef: ui.scrollViewRef,
    setShowScrollToBottom: ui.setShowScrollToBottom,
    setNewMessageCount: ui.setNewMessageCount
  })

  // ── Image picker ──────────────────────────────────────────────────
  const { isPickingImage, pickImage } = useImagePicker({
    onImagePicked: (image) => ui.setAttachedImage(image),
    onError: (msg) => toastRef.current?.show(msg, 'error')
  })

  // ── Slash command dispatch ────────────────────────────────────────
  // Shared helper — fires a slash command prompt directly without going
  // through the normal sendMessage path (used by the picker on tap).
  const dispatchSlashCommand = useCallback(
    (command: SlashCommand, args: string, displayText: string): void => {
      if (!ui.workletRPC) return
      hapticLight()
      tl.streamingEntryIdRef.current = null
      ui.setRouteInfo(null)
      tl.appendEntry({
        conversationId: tl.currentConversationId || '',
        type: 'user_message',
        content: displayText,
        timestamp: Date.now()
      })
      ui.setIsTyping(true)
      const req = ui.workletRPC.request(RPC_MESSAGE)
      // Daemon-handled commands: send raw "/command args" so the daemon
      // intercepts it before plugin dispatch. Avoids multi-line prompt
      // expansion being split by P2P newline framing.
      const payload = command.daemonHandled
        ? `/${command.name}${args ? ` ${args}` : ''}`
        : command.buildPrompt(args)
      req.send(payload)
      ui.setInputMessage('')
      ui.setInputHeight(INPUT_DEFAULT_HEIGHT)
    },
    [
      ui.workletRPC,
      tl,
      ui.setRouteInfo,
      ui.setIsTyping,
      ui.setInputMessage,
      ui.setInputHeight
    ]
  )

  // Called when the user taps a row in SlashCommandPicker.
  const handleSlashCommandSelect = useCallback(
    (command: SlashCommand): void => {
      if (command.requiresArg) {
        // Fill the prefix and keep focus so the user can type the argument.
        ui.setInputMessage(`/${command.name} `)
        // inputRef lives in UIState; cast is safe — it wraps a TextInput.
        ;(ui.inputRef as React.RefObject<{ focus(): void }>).current?.focus()
      } else {
        dispatchSlashCommand(command, '', `/${command.name}`)
      }
    },
    [dispatchSlashCommand, ui]
  )

  // ── Send ──────────────────────────────────────────────────────────
  const sendMessage = useCallback((): void => {
    const message = ui.inputMessage.trim()
    if (!message && !ui.attachedImage) return
    if (!ui.workletRPC) {
      toastRef.current?.show('Not connected to agent', 'error')
      return
    }

    if (!ui.isConnected) {
      // Warn the user tactilely that the message is being queued rather
      // than delivered immediately — a subtly different feel from a live send.
      hapticWarning()
      const queuedId = generateId()
      const displayText = ui.attachedImage
        ? `${message || 'Sent an image'} 📷`
        : message
      tl.appendEntry({
        conversationId: tl.currentConversationId || '',
        type: 'user_message',
        content: displayText,
        timestamp: Date.now(),
        isQueued: true
      })
      enqueueMessage({
        id: queuedId,
        text: message,
        image: ui.attachedImage
          ? { data: ui.attachedImage.base64, mimeType: 'image/jpeg' }
          : undefined,
        timestamp: Date.now()
      })
      ui.setInputMessage('')
      ui.setInputHeight(INPUT_DEFAULT_HEIGHT)
      ui.setAttachedImage(null)
      return
    }

    // ── Slash command intercept ──────────────────────────────────────
    // If the user typed "/<command> [args]" and it matches a registered
    // command, translate it to a prompt and send that instead.
    if (message.startsWith('/')) {
      const [rawName, ...argParts] = message.slice(1).split(' ')
      const command = findSlashCommand(rawName)
      if (command) {
        const args = argParts.join(' ').trim()
        dispatchSlashCommand(command, args, message)
        ui.setAttachedImage(null)
        return
      }
    }

    hapticLight()
    addToHistory(message)

    tl.streamingEntryIdRef.current = null
    ui.setRouteInfo(null)

    const displayText = ui.attachedImage
      ? `${message || 'Sent an image'} 📷`
      : message
    const entryId = tl.appendEntry({
      conversationId: tl.currentConversationId || '',
      type: 'user_message',
      content: displayText,
      timestamp: Date.now()
    })

    let payload = message
    if (ui.attachedImage) {
      const messageData = {
        text: message || 'Sent an image',
        image: { data: ui.attachedImage.base64, mimeType: 'image/jpeg' }
      }
      payload = JSON.stringify(messageData)
    }

    try {
      const req = ui.workletRPC.request(RPC_MESSAGE)
      req.send(payload)
      ui.setIsTyping(true)
      ui.setIsGenerating(true)
    } catch {
      tl.updateEntry(entryId, { isSendFailed: true })
      ui.setIsTyping(false)
      ui.setIsGenerating(false)
      hapticWarning()
      toastRef.current?.show('Failed to send — check connection', 'error')
    }
    ui.setInputMessage('')
    ui.setInputHeight(INPUT_DEFAULT_HEIGHT)
    ui.setAttachedImage(null)
  }, [
    ui.inputMessage,
    ui.attachedImage,
    ui.workletRPC,
    ui.isConnected,
    tl,
    enqueueMessage,
    dispatchSlashCommand,
    addToHistory
  ])

  // ── Quick reply chips (contextual shortcuts above input) ─────────
  // ── Retry a failed user message ──────────────────────────────────
  const handleRetrySend = useCallback(
    (entry: TimelineEntry): void => {
      if (!ui.workletRPC || !ui.isConnected) {
        hapticWarning()
        toastRef.current?.show('Not connected — try again later', 'error')
        return
      }
      hapticLight()
      // Clear the failed flag — optimistic reset
      tl.updateEntry(entry.id, { isSendFailed: false })
      try {
        const req = ui.workletRPC.request(RPC_MESSAGE)
        req.send(entry.content)
        ui.setIsTyping(true)
      } catch {
        tl.updateEntry(entry.id, { isSendFailed: true })
        ui.setIsTyping(false)
        hapticWarning()
        toastRef.current?.show('Failed to send — check connection', 'error')
      }
    },
    [ui.workletRPC, ui.isConnected, tl, ui]
  )

  // ── Stop generating ─────────────────────────────────────────────
  const stopGenerating = useCallback((): void => {
    if (!ui.workletRPC) return
    hapticMedium()

    // Abort client-side streaming first so late-arriving tokens from the
    // race window are dropped immediately (before the daemon fully halts).
    abortStreamingRef.current()

    // Send abort signal to daemon
    try {
      const req = ui.workletRPC.request(RPC_MESSAGE)
      req.send(JSON.stringify({ type: 'abort_generation' }))
    } catch {
      // Best effort — UI cleanup still happens below
    }

    // Immediately clean up local UI state
    if (tl.streamingEntryIdRef.current) {
      tl.finalizeStreaming()
    }
    ui.setIsTyping(false)
    ui.setIsGenerating(false)
    // resetStreamingState also installs a fresh AbortController for the
    // next generation, so it must run after abortStreaming.
    resetStreamingStateRef.current()
  }, [ui.workletRPC])

  // ── Derived state ─────────────────────────────────────────────────
  const canSend = useMemo(
    () =>
      ui.workletRPC !== null &&
      (ui.inputMessage.trim().length > 0 || ui.attachedImage !== null),
    [ui.workletRPC, ui.inputMessage, ui.attachedImage]
  )

  // ── In-chat search ────────────────────────────────────────────────
  const inChatSearch = useInChatSearch(tl.timeline)

  // Close in-chat search when switching conversations so stale results
  // from the previous conversation don't persist in the new one.
  const prevConvIdForSearchRef = useRef(tl.currentConversationId)
  useEffect(() => {
    if (prevConvIdForSearchRef.current !== tl.currentConversationId) {
      prevConvIdForSearchRef.current = tl.currentConversationId
      inChatSearch.closeSearch()
    }
  }, [tl.currentConversationId, inChatSearch.closeSearch])

  // ── Render ────────────────────────────────────────────────────────
  return (
    <View style={styles.container}>
      <AppHeader
        headerSlide={headerSlide}
        paddingTop={insets.top + 10}
        onOpenSidebar={() => ui.setSidebarOpen(true)}
        onNewConversation={newConversation}
        conversationTitle={
          ui.workletRPC || isOfflineMode
            ? conversations.find((c) => c.id === tl.currentConversationId)
                ?.title
            : undefined
        }
        activePlugin={activePluginName}
        plugins={plugins}
        onSwitchPlugin={(name) => {
          if (!ui.workletRPC) return
          switchPlugin(name, ui.workletRPC, () => {
            hapticWarning()
            toastRef.current?.show(
              'Plugin switch timed out — please try again',
              'error'
            )
          })
        }}
        isSwitching={isPluginSwitching}
        isPluginsLoading={isPluginsLoading}
        onRequestPlugins={() => ui.workletRPC && requestPlugins(ui.workletRPC)}
        activeMode={activeMode}
        isModeSwitching={isModeSwitching}
        onSwitchMode={(mode) => {
          if (!ui.workletRPC) return
          switchMode(mode, ui.workletRPC, () => {
            hapticWarning()
            toastRef.current?.show(
              'Mode switch timed out — please try again',
              'error'
            )
          })
        }}
        unreadCount={unreadCount}
        onTitlePress={
          (ui.workletRPC || isOfflineMode) && tl.currentConversationId
            ? modals.openConversationInfo
            : undefined
        }
        bookmarkCount={currentBookmarkCount}
        onOpenBookmarks={
          currentBookmarkCount > 0 ? modals.openBookmarks : undefined
        }
        actionBar={
          ui.selectedMessage ? (
            <MessageActionBar
              onClose={() => ui.setSelectedMessage(null)}
              onCopy={handleActionBarCopy}
              onQuote={handleActionBarQuote}
              onRaw={handleActionBarRaw}
              onInfo={handleActionBarInfo}
              onShare={handleActionBarShare}
              isBookmarked={bookmarkedIds.has(ui.selectedMessage.id)}
              onBookmark={handleToggleBookmark}
            />
          ) : undefined
        }
        isOffline={isOfflineMode}
      />

      {!ui.workletRPC && !isOfflineMode && (
        <Reanimated.View
          style={{ flex: 1 }}
          entering={FadeIn.duration(300)}
        >
          <ConnectScreen
            connectFade={connectFade}
            onShowQRScanner={modals.openQRScanner}
            onConnect={() => startWorklet()}
          />
        </Reanimated.View>
      )}

      {(!!ui.workletRPC || isOfflineMode) && (
        <Reanimated.View
          style={{ flex: 1 }}
          entering={FadeIn.duration(400).delay(150)}
        >
          <AnimatedView style={[{ flex: 1 }, containerAnimatedStyle]}>
            <ChatView
              timeline={tl.timeline}
              hasMoreHistory={tl.hasMoreHistory}
              loadingHistory={tl.loadingHistory}
              historyLoadError={historyLoadError}
              isLoadingConversation={isLoadingConversation}
              currentConversationId={tl.currentConversationId}
              scrollButtonScale={scrollButtonScale}
              settings={settings}
              onLoadMoreHistory={loadMoreHistory}
              onRefresh={handleRefresh}
              onScroll={handleScroll}
              onScrollToBottom={scrollToBottom}
              onEntryLongPress={handleEntryLongPress}
              inChatSearch={inChatSearch}
              bookmarkedIds={bookmarkedIds}
              scrollToEntryId={modals.scrollToEntryId}
              onScrollToEntry={(y: number) => {
                ui.scrollViewRef.current?.scrollTo({
                  y: Math.max(0, y - 80),
                  animated: true
                })
              }}
              onRetrySend={handleRetrySend}
              onRetryLoadConversation={retryLoadConversation}
              suggestions={ui.suggestions}
              onStartSuggestion={ui.setActiveSuggestion}
              onViewAllSuggestions={handleViewSuggestions}
            />

            <SlashCommandPicker onSelect={handleSlashCommandSelect} />

            <InputBar
              canSend={canSend}
              isLoadingConversation={isLoadingConversation}
              isPickingImage={isPickingImage}
              onSend={sendMessage}
              onPickImage={pickImage}
              animatedStyle={inputAreaAnimatedStyle}
              sendOnReturn={settings.sendOnReturn}
              onStop={stopGenerating}
              isOffline={isOfflineMode}
            />
          </AnimatedView>
        </Reanimated.View>
      )}

      {(ui.workletRPC || isOfflineMode) && (
        <Sidebar
          visible={ui.sidebarOpen}
          onClose={() => ui.setSidebarOpen(false)}
          onNewConversation={() => {
            ui.setSidebarOpen(false)
            newConversation()
          }}
          onSelectConversation={(id) => {
            if (isOfflineMode) {
              // Load cached timeline in offline mode
              ui.setSidebarOpen(false)
              tl.clearTimeline()
              tl.setCurrentConversationId(id)
              currentConversationIdRef.current = id
              offlineCache.loadCachedTimeline(id).then((cached) => {
                if (cached && cached.length > 0) {
                  tl.setTimeline(cached)
                }
              })
              return
            }
            ui.setSidebarOpen(false)
            selectConversation(id)
          }}
          onViewScheduler={modals.openScheduler}
          onViewSettings={modals.openSettings}
          onDisconnect={() => {
            ui.setSidebarOpen(false)
            if (isOfflineMode) {
              setIsOfflineMode(false)
              return
            }
            disconnect()
          }}
          isOffline={isOfflineMode}
          conversations={conversations}
          isLoadingConversations={isLoadingConversations}
          currentConversationId={tl.currentConversationId}
          onRenameConversation={handleRenameConversation}
          onDeleteConversation={deleteConversation}
          onDeleteAllConversations={deleteAllConversations}
          onDeleteMultipleConversations={deleteMultipleConversations}
          schedulerTaskCount={schedulerTasks.filter((t) => t.enabled).length}
          onSearch={handleSearch}
          searchResults={searchResults}
          onClearSearch={clearSearchResults}
          pinnedConversationIds={settings.pinnedConversationIds ?? []}
          onTogglePin={handleTogglePin}
          archivedConversationIds={settings.archivedConversationIds ?? []}
          onToggleArchive={handleToggleArchive}
          draftIds={draftIds}
          unreadIds={unreadIds}
          messagePreviews={messagePreviews}
          conversationColorLabels={settings.conversationColorLabels ?? {}}
          onSetColorLabel={handleSetColorLabel}
          sortOrder={settings.conversationSortOrder ?? 'recent'}
          onChangeSortOrder={(order) =>
            updateSetting('conversationSortOrder', order)
          }
          onViewSuggestions={handleViewSuggestions}
          suggestionsCount={ui.suggestions.length}
          // Personas
          personas={personas}
          activePersona={activePersonaName}
          isPersonaSwitching={isPersonaSwitching}
          isPersonasLoading={isPersonasLoading}
          onSwitchPersona={(name) => {
            if (!ui.workletRPC) return
            switchPersona(name, ui.workletRPC, () => {
              hapticWarning()
              toastRef.current?.show(
                'Persona switch timed out — please try again',
                'error'
              )
            })
          }}
          onRefreshPersonas={() =>
            ui.workletRPC && requestPersonas(ui.workletRPC)
          }
          onCreatePersona={(name, content) => {
            if (!ui.workletRPC) return
            createPersona(name, content, ui.workletRPC, () => {
              hapticWarning()
              toastRef.current?.show(
                'Create timed out — please try again',
                'error'
              )
            })
          }}
          onUpdatePersona={(name, content) => {
            if (!ui.workletRPC) return
            updatePersona(name, content, ui.workletRPC, () => {
              hapticWarning()
              toastRef.current?.show(
                'Update timed out — please try again',
                'error'
              )
            })
          }}
          onDeletePersona={(name) => {
            if (!ui.workletRPC) return
            deletePersona(name, ui.workletRPC)
          }}
          onGetPersonaContent={(name) => {
            if (!ui.workletRPC) return
            getPersonaContent(name, ui.workletRPC)
          }}
          isPersonaSaving={isPersonaSaving}
          isPersonaContentLoading={isPersonaContentLoading}
          isPersonaGenerating={isPersonaGenerating}
          onGeneratePersona={(description) => {
            if (!ui.workletRPC) return
            generatePersona(description, ui.workletRPC, () => {
              hapticWarning()
              toastRef.current?.show(
                'Generation timed out — please try again',
                'error'
              )
            })
          }}
          editingPersona={editingPersona}
          // System messages
          systemMessages={systemMessages}
          activeSystemMessage={activeSystemMessageName}
          isSystemMessageSwitching={isSystemMessageSwitching}
          isSystemMessagesLoading={isSystemMessagesLoading}
          onSwitchSystemMessage={(name) => {
            if (!ui.workletRPC) return
            switchSystemMessage(name, ui.workletRPC, () => {
              hapticWarning()
              toastRef.current?.show(
                'Switch timed out — please try again',
                'error'
              )
            })
          }}
          onRefreshSystemMessages={() =>
            ui.workletRPC && requestSystemMessages(ui.workletRPC)
          }
          onCreateSystemMessage={(name, content) => {
            if (!ui.workletRPC) return
            createSystemMessage(name, content, ui.workletRPC, () => {
              hapticWarning()
              toastRef.current?.show(
                'Create timed out — please try again',
                'error'
              )
            })
          }}
          onUpdateSystemMessage={(name, content) => {
            if (!ui.workletRPC) return
            updateSystemMessage(name, content, ui.workletRPC, () => {
              hapticWarning()
              toastRef.current?.show(
                'Update timed out — please try again',
                'error'
              )
            })
          }}
          onDeleteSystemMessage={(name) => {
            if (!ui.workletRPC) return
            deleteSystemMessage(name, ui.workletRPC)
          }}
          onGetSystemMessageContent={(name) => {
            if (!ui.workletRPC) return
            getSystemMessageContent(name, ui.workletRPC)
          }}
          isSystemMessageSaving={isSystemMessageSaving}
          isSystemMessageContentLoading={isSystemMessageContentLoading}
          editingSystemMessage={editingSystemMessage}
        />
      )}

      {/* Suggestions management sheet */}
      <SuggestionsSheet
        visible={modals.showSuggestionsSheet}
        suggestions={ui.suggestions}
        isGenerating={ui.isGeneratingSuggestions}
        onClose={modals.closeSuggestionsSheet}
        onDismiss={handleSuggestionDismiss}
        onStartTask={handleSuggestionStartTask}
        onDelete={handleSuggestionDelete}
        onRestore={handleSuggestionRestore}
        onRegenerate={handleRefreshSuggestions}
        onRequestFullStore={handleRequestFullStore}
        onClearHistory={handleClearHistory}
        fullStore={suggestionsFullStore}
      />

      <Settings
        visible={modals.showSettings}
        onClose={modals.closeSettings}
        settings={settings}
        onUpdateSetting={updateSetting}
        plugins={plugins}
        activePlugin={activePluginName}
        isSwitching={isPluginSwitching}
        isPluginsLoading={isPluginsLoading}
        isPluginsTimedOut={isPluginsTimedOut}
        onSwitchPlugin={(name) => {
          if (!ui.workletRPC) return
          switchPlugin(name, ui.workletRPC, () => {
            hapticWarning()
            toastRef.current?.show(
              'Plugin switch timed out — please try again',
              'error'
            )
          })
        }}
        onTestPlugin={() => ui.workletRPC && testPlugin(ui.workletRPC)}
        isTesting={isPluginTesting}
        testResult={pluginTestResult}
        onRefreshPlugins={() => ui.workletRPC && requestPlugins(ui.workletRPC)}
        onRestartServer={handleRestartServer}
        onExportConversation={handleExportConversation}
        hasActiveConversation={tl.timeline.some(
          (e) => e.type === 'user_message' || e.type === 'assistant_text'
        )}
        onDeleteAllConversations={deleteAllConversations}
      />

      <SchedulerModal
        visible={modals.showScheduler}
        onClose={modals.closeScheduler}
        tasks={schedulerTasks}
        workletRPC={ui.workletRPC}
      />

      <ConnectionOverlay
        visible={modals.showConnectionOverlay}
        stage={ui.connectionStage}
        reduceMotion={ui.reduceMotion}
        onDismiss={() => {
          modals.dismissConnectionOverlay()
          if (ui.connectionStage !== 'connected') disconnect()
        }}
        onRetry={() => {
          disconnect()
          // Brief delay to let teardown complete before reconnecting
          setTimeout(() => startWorklet(), 300)
        }}
      />

      <MessageInfoSheet
        entry={modals.infoSheetEntry}
        onClose={modals.closeInfoSheet}
      />

      <MessageRawSheet
        entry={modals.rawSheetEntry}
        onClose={modals.closeRawSheet}
      />

      <ConversationInfoSheet
        visible={modals.showConversationInfo}
        conversation={
          conversations.find((c) => c.id === tl.currentConversationId) ?? null
        }
        timeline={tl.timeline}
        isPinned={(settings.pinnedConversationIds ?? []).includes(
          tl.currentConversationId ?? ''
        )}
        isArchived={(settings.archivedConversationIds ?? []).includes(
          tl.currentConversationId ?? ''
        )}
        isGenerating={ui.isGenerating}
        onClose={modals.closeConversationInfo}
        onStop={stopGenerating}
        onRename={(newTitle: string) => {
          if (tl.currentConversationId) {
            handleRenameConversation(tl.currentConversationId, newTitle)
          }
        }}
        onTogglePin={() => {
          if (tl.currentConversationId) {
            handleTogglePin(tl.currentConversationId)
          }
        }}
        onToggleArchive={() => {
          if (tl.currentConversationId) {
            handleToggleArchive(tl.currentConversationId)
          }
          modals.closeConversationInfo()
        }}
        onExport={() => {
          modals.closeConversationInfo()
          handleExportConversation()
        }}
        colorLabel={
          ((settings.conversationColorLabels ?? {})[
            tl.currentConversationId ?? ''
          ] as ConversationLabelColor | undefined) ?? null
        }
        onSetColorLabel={(color) => {
          if (tl.currentConversationId) {
            handleSetColorLabel(tl.currentConversationId, color)
          }
        }}
      />

      <BookmarksSheet
        visible={modals.showBookmarks}
        timeline={tl.timeline}
        bookmarkedIds={bookmarkedIds}
        onClose={modals.closeBookmarks}
        onNavigate={modals.navigateToBookmark}
        onRemoveBookmark={handleRemoveBookmark}
      />

      <QRScanner
        visible={modals.showQRScanner}
        onScan={(data) => {
          modals.closeQRScanner()
          ui.setTopicKey(data)
          startWorklet(data)
        }}
        onClose={modals.closeQRScanner}
      />

      {/* Suggestion dialog */}
      <SuggestionDialog
        suggestion={ui.activeSuggestion}
        onStartTask={handleSuggestionStartTask}
        onDismiss={handleSuggestionDismiss}
        onClose={() => ui.setActiveSuggestion(null)}
      />

      {/* Fullscreen code viewer */}
      <CodeViewerModal />

      {/* Edit key label modal */}
      <EditKeyLabelModal
        editingProfile={ui.editingProfile}
        editLabel={ui.editLabel}
        onChangeLabel={ui.setEditLabel}
        onClose={() => ui.setEditingProfile(null)}
        onSavedKeysUpdated={ui.setSavedKeys}
        toastRef={toastRef}
      />

      {/* Biometric Lock Screen */}
      {!isUnlocked && (
        <Reanimated.View
          exiting={FadeOut.duration(400)}
          style={styles.lockOverlay}
        >
          <TouchableOpacity
            style={styles.lockContent}
            activeOpacity={0.8}
            onPress={retryBiometric}
          >
            <View
              style={[styles.lockIcon, authFailed && styles.lockIconFailed]}
            >
              <RNImage
                source={require('../assets/images/icon.png')}
                style={{ width: 44, height: 44, opacity: authFailed ? 0.5 : 1 }}
                resizeMode='contain'
              />
            </View>
            <Text style={styles.lockTitle}>Mia</Text>
            <Text
              style={[
                styles.lockSubtitle,
                authFailed && styles.lockSubtitleFailed
              ]}
            >
              {authFailed ? 'Tap to try again' : 'Tap to Unlock'}
            </Text>
          </TouchableOpacity>
        </Reanimated.View>
      )}

      {/* In-app toast — floats above all content, pointer-events none */}
      <Toast ref={toastRef} topInset={insets.top} />
    </View>
  )
}

// ═════════════════════════════════════════════════════════════════════
//  Styles
// ═════════════════════════════════════════════════════════════════════
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg, paddingBottom: 0 },
  lockOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: C.bg,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100
  },
  lockContent: { alignItems: 'center' },
  lockIcon: {
    width: 80,
    height: 80,
    borderRadius: 24,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20
  },
  lockTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: C.textPrimary,
    letterSpacing: 0.5,
    marginBottom: 8
  },
  lockSubtitle: { fontSize: 14, color: C.textSecondary, letterSpacing: 0.3 },
  lockIconFailed: {
    borderColor: C.warning,
    borderWidth: 1.5
  },
  lockSubtitleFailed: {
    color: C.warning
  }
})

export default function App(): JSX.Element {
  return (
    <KeyboardProvider>
      <SafeAreaProvider>
        <UIStateProvider>
          <WorkletLogsProvider>
            <AppContent />
          </WorkletLogsProvider>
        </UIStateProvider>
      </SafeAreaProvider>
    </KeyboardProvider>
  )
}
