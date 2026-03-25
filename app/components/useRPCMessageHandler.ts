import { useCallback, useRef } from 'react'
import b4a from 'b4a'
import type RPC from 'bare-rpc'
import { RPC_MESSAGE, RPC_RESET, RPC_LOG } from '../../rpc-commands.mjs'
import type {
  LogEntry,
  Conversation,
  ScheduledTask,
  ConversationSearchResult,
  Suggestion
} from './Types'
import { generateId, MAX_LOG_ENTRIES } from './Utils'
import { ConnectionStage } from './ConnectionOverlay'
import type { UseTimelineReturn } from '../hooks/useTimeline'
import type { PluginInfo } from '../hooks/usePlugins'
import { messageHandlers } from './handlers'
import type { HandlerContext } from './handlers'

/**
 * Streaming event types that require conversation-ID filtering before dispatch.
 * Events from a different conversation (or stale unattributed events during a
 * pending new-conversation) are dropped early.
 */
const CONVERSATION_FILTERED_TYPES = new Set([
  'raw_token',
  'tool_call',
  'tool_result',
  'thinking',
  'chat_message',
  'route_info',
  'token_usage',
  'dispatch_cost'
])

interface RPCMessageHandlerCallbacks {
  timeline: UseTimelineReturn
  setIsTyping: (typing: boolean) => void
  setIsGenerating: (generating: boolean) => void
  setIsConnected: (connected: boolean) => void
  setConnectionStage: (stage: ConnectionStage) => void
  setShowConnectionOverlay: (show: boolean) => void
  setConnectionStatusText: (text: string) => void
  setWorkletLogs: React.Dispatch<React.SetStateAction<LogEntry[]>>
  setConversations: (conversations: Conversation[]) => void
  setRouteInfo: (
    info: { route: 'coding' | 'general'; reason?: string } | null
  ) => void
  showConnectionOverlayRef: React.MutableRefObject<boolean>
  reduceMotionRef: React.MutableRefObject<boolean>
  /** Shared ref owned by the parent so navigation callbacks can update it
   *  synchronously before the React render cycle runs the useEffect. */
  conversationIdRef: React.MutableRefObject<string | null>
  /** Set to true when the user explicitly presses new-conversation. Any
   *  in-flight history carrying a non-null conversationId is stale and should
   *  be discarded.  Cleared once the expected empty-history reset arrives. */
  pendingNewConversationRef?: React.MutableRefObject<boolean>
  restoringPreviousConversationRef?: React.MutableRefObject<boolean>
  // Plugin management (optional — only wired when plugin section is active)
  setPlugins?: (plugins: PluginInfo[]) => void
  setActivePlugin?: (name: string) => void
  setIsSwitching?: (switching: boolean) => void
  // Mode switching (optional — coding/general)
  setActiveMode?: (mode: 'coding' | 'general') => void
  setIsModeSwitching?: (switching: boolean) => void
  onModeSwitched?: (mode: 'coding' | 'general') => void
  // Persona management (optional)
  setPersonas?: (personas: import('../hooks/usePersonas').PersonaInfo[]) => void
  setActivePersona?: (name: string) => void
  setIsPersonaSwitching?: (switching: boolean) => void
  setIsPersonaSaving?: (saving: boolean) => void
  setIsPersonaContentLoading?: (loading: boolean) => void
  onPersonaSwitchError?: (errorMessage: string) => void
  onPersonaSwitched?: (name: string) => void
  onPersonaSaved?: () => void
  onPersonaSaveError?: (error: string) => void
  onPersonaContentLoaded?: (name: string, content: string) => void
  setIsPersonaGenerating?: (generating: boolean) => void
  onPersonaGenerated?: (content: string) => void
  // System message management (optional)
  setSystemMessages?: (
    messages: import('../hooks/useSystemMessages').SystemMessageInfo[]
  ) => void
  setActiveSystemMessage?: (name: string | null) => void
  setIsSystemMessageSwitching?: (switching: boolean) => void
  setIsSystemMessageSaving?: (saving: boolean) => void
  setIsSystemMessageContentLoading?: (loading: boolean) => void
  onSystemMessageSwitchError?: (errorMessage: string) => void
  onSystemMessageSwitched?: (name: string | null) => void
  onSystemMessageSaved?: () => void
  onSystemMessageSaveError?: (error: string) => void
  onSystemMessageContentLoaded?: (name: string, content: string) => void
  // Scheduler (optional)
  setSchedulerTasks?: (tasks: ScheduledTask[]) => void
  // Plugin callbacks (optional)
  onPluginSwitchError?: (errorMessage: string) => void
  onPluginTestResult?: (result: {
    success: boolean
    output: string
    elapsed: number
    pluginName: string
    error?: string | null
  }) => void
  // Connection state change notifications (optional)
  onConnectionLost?: () => void
  onConnectionRestored?: () => void
  // Server restart (optional)
  setShowSettings?: (show: boolean) => void
  setViewMode?: (mode: 'chat' | 'logs') => void
  // Search (optional)
  onSearchResults?: (
    results: ConversationSearchResult[],
    requestId: string
  ) => void
  // Called when a full conversation reload (not pagination) completes
  onConversationLoaded?: () => void
  // History (optional) — called when any history_response is successfully processed
  onHistoryLoaded?: () => void
  // Suggestions (optional)
  setSuggestions?: (suggestions: Suggestion[]) => void
  setIsGeneratingSuggestions?: (v: boolean) => void
  // Cycling greetings — AI-generated batch sent alongside suggestions
  setGreetings?: (greetings: string[]) => void
  // Daily greeting (optional)
  setDailyGreeting?: (message: string) => void
  // Suggestions full store (optional — for the suggestions management sheet)
  onSuggestionsFull?: (store: {
    active: import('./Types').Suggestion[]
    dismissed: import('./Types').Suggestion[]
    completed: import('./Types').Suggestion[]
  }) => void
  // Conversation loading (optional — signals skeleton loader during auto-restore)
  setIsLoadingConversation?: (loading: boolean) => void
  // Token usage & cost tracking (optional)
  setTokenUsage?: (
    usage: import('../hooks/useUIState').TokenUsageInfo | null
  ) => void
  setSessionCost?: React.Dispatch<
    React.SetStateAction<import('../hooks/useUIState').SessionCostInfo>
  >
  // Offline cache callbacks
  onCacheConversations?: (
    conversations: import('./Types').Conversation[]
  ) => void
  onCacheTimeline?: (
    conversationId: string,
    entries: import('./TimelineTypes').TimelineEntry[]
  ) => void
  onCacheMeta?: (meta: {
    lastSyncTimestamp: number
    currentConversationId: string | null
  }) => void
}

export function useRPCMessageHandler(callbacks: RPCMessageHandlerCallbacks) {
  const {
    timeline,
    setIsTyping,
    setIsGenerating,
    setIsConnected,
    setConnectionStage,
    setShowConnectionOverlay,
    setConnectionStatusText,
    setWorkletLogs,
    setConversations,
    setRouteInfo,
    showConnectionOverlayRef,
    reduceMotionRef,
    conversationIdRef,
    pendingNewConversationRef,
    restoringPreviousConversationRef,
    setPlugins,
    setActivePlugin,
    setIsSwitching,
    setActiveMode,
    setIsModeSwitching,
    onModeSwitched,
    setPersonas,
    setActivePersona,
    setIsPersonaSwitching,
    setIsPersonaSaving,
    setIsPersonaContentLoading,
    onPersonaSwitchError,
    onPersonaSwitched,
    onPersonaSaved,
    onPersonaSaveError,
    onPersonaContentLoaded,
    setIsPersonaGenerating,
    onPersonaGenerated,
    setSystemMessages,
    setActiveSystemMessage,
    setIsSystemMessageSwitching,
    setIsSystemMessageSaving,
    setIsSystemMessageContentLoading,
    onSystemMessageSwitchError,
    onSystemMessageSwitched,
    onSystemMessageSaved,
    onSystemMessageSaveError,
    onSystemMessageContentLoaded,
    onPluginSwitchError,
    onPluginTestResult,
    onConnectionLost,
    onConnectionRestored,
    setSchedulerTasks,
    setShowSettings,
    setViewMode,
    onSearchResults,
    onConversationLoaded,
    onHistoryLoaded,
    setSuggestions,
    setIsGeneratingSuggestions,
    setGreetings,
    setDailyGreeting,
    onSuggestionsFull,
    setIsLoadingConversation,
    setTokenUsage,
    setSessionCost,
    onCacheConversations,
    onCacheTimeline,
    onCacheMeta,
  } = callbacks

  const viewModeRef = useRef<'chat' | 'raw' | 'logs'>('chat')
  // Use the ref owned by the parent component so that navigation callbacks
  // (newConversation, selectConversation) can sync it before the React render
  // cycle runs. This is the single source of truth for conversation filtering.
  const currentConversationIdRef = conversationIdRef
  const currentRawOutputRef = useRef('')
  const currentPhaseHasToolsRef = useRef(false)
  // Tracks toolName → toolCallId so tool_result events can be paired even
  // when the server omits toolCallId from the tool_result message.
  const pendingToolCallIdsRef = useRef<Map<string, string>>(new Map())

  // ── Batched log flushing ──────────────────────────────────────────
  // Accumulate RPC_LOG entries in a ref and flush to state once per
  // animation frame (~16ms). This prevents each individual log message from
  // triggering a separate React render — which is especially impactful during
  // P2P connection setup and Hyperswarm DHT activity that generates many logs.
  const pendingLogsRef = useRef<LogEntry[]>([])
  const logFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // ── Abort controller for cancelling in-flight streaming ──────────
  // Mutable ref so the signal can be swapped without re-creating the
  // handleRPCMessage callback.  abortStreaming() signals the current
  // controller and installs a fresh one for the next generation.
  const abortControllerRef = useRef(new AbortController())

  const handleRPCMessage = useCallback(
    (req: RPC.IncomingRequest) => {
      // ── RPC_MESSAGE: parse JSON and dispatch to per-type handler ──
      if (req.command === RPC_MESSAGE) {
        const data = req.data ? b4a.toString(req.data) : ''

        try {
          const parsed = JSON.parse(data)
          const msgType = parsed.type

          // Build handler context (shared across all handlers)
          const ctx: HandlerContext = {
            timeline,
            abortSignal: abortControllerRef.current.signal,
            currentConversationIdRef,
            currentRawOutputRef,
            currentPhaseHasToolsRef,
            pendingToolCallIdsRef,
            pendingNewConversationRef,
            restoringPreviousConversationRef,
            reduceMotionRef,
            showConnectionOverlayRef,
            setIsTyping,
            setIsGenerating,
            setIsConnected,
            setConnectionStage,
            setShowConnectionOverlay,
            setConnectionStatusText,
            setWorkletLogs,
            setConversations,
            setRouteInfo,
            setPlugins,
            setActivePlugin,
            setIsSwitching,
            setActiveMode,
            setIsModeSwitching,
            onModeSwitched,
            setPersonas,
            setActivePersona,
            setIsPersonaSwitching,
            setIsPersonaSaving,
            setIsPersonaContentLoading,
            onPersonaSwitchError,
            onPersonaSwitched,
            onPersonaSaved,
            onPersonaSaveError,
            onPersonaContentLoaded,
            setIsPersonaGenerating,
            onPersonaGenerated,
            setSystemMessages,
            setActiveSystemMessage,
            setIsSystemMessageSwitching,
            setIsSystemMessageSaving,
            setIsSystemMessageContentLoading,
            onSystemMessageSwitchError,
            onSystemMessageSwitched,
            onSystemMessageSaved,
            onSystemMessageSaveError,
            onSystemMessageContentLoaded,
            setSchedulerTasks,
            setShowSettings,
            setViewMode,
            setSuggestions,
            setIsGeneratingSuggestions,
            setGreetings,
            setDailyGreeting,
            onSuggestionsFull,
            setIsLoadingConversation,
            setTokenUsage,
            setSessionCost,
            onPluginSwitchError,
            onPluginTestResult,
            onConnectionLost,
            onConnectionRestored,
            onSearchResults,
            onConversationLoaded,
            onHistoryLoaded,
            onCacheConversations,
            onCacheTimeline,
            onCacheMeta,
          }

          // ── Conversation-ID filter for streaming events ──
          if (CONVERSATION_FILTERED_TYPES.has(msgType)) {
            const eventConvId = parsed.conversationId
            if (
              eventConvId &&
              eventConvId !== currentConversationIdRef.current
            ) {
              // No current conversation ID and we're past the pending-new-
              // conversation phase → adopt this event's ID.  This bridges the
              // gap between newConversation() clearing the ref and the daemon's
              // conversations/history update setting it, so token_usage and
              // other streaming events aren't silently dropped.
              if (
                currentConversationIdRef.current === null &&
                !pendingNewConversationRef?.current
              ) {
                currentConversationIdRef.current = eventConvId
                timeline.setCurrentConversationId(eventConvId)
              } else {
                currentRawOutputRef.current = ''
                currentPhaseHasToolsRef.current = false
                return
              }
            }
            if (!eventConvId && pendingNewConversationRef?.current) {
              return
            }

            // ── Abort gate: drop streaming tokens after cancellation ──
            // After the user taps "Stop", there is a race window before
            // the daemon fully halts.  Drop any late-arriving streaming
            // events so they don't bleed into the (now-idle) timeline.
            if (abortControllerRef.current.signal.aborted) {
              return
            }
          }

          // ── Dispatch to the appropriate handler ──
          const handler = messageHandlers[msgType]
          if (handler) {
            handler(parsed, ctx)
            return
          }

          // Unknown message type — ignore silently
        } catch {
          const trimmed = data.trim()
          if (trimmed && !trimmed.startsWith('{') && !trimmed.startsWith('[')) {
            timeline.appendEntry({
              conversationId: currentConversationIdRef.current || '',
              type: 'assistant_text',
              content: trimmed,
              timestamp: Date.now()
            })
          }
        }
      }

      // ── RPC_RESET ──
      if (req.command === RPC_RESET) {
        timeline.clearTimeline()
        currentRawOutputRef.current = ''
        // Also discard any pending batched log entries so the reset is clean.
        pendingLogsRef.current = []
        if (logFlushTimerRef.current) {
          clearTimeout(logFlushTimerRef.current)
          logFlushTimerRef.current = null
        }
        setWorkletLogs([])
      }

      // ── RPC_LOG ──
      if (req.command === RPC_LOG) {
        const data = req.data ? b4a.toString(req.data) : ''
        try {
          const parsed = JSON.parse(data)
          const entry: LogEntry = {
            id: generateId(),
            level: parsed.level || 'info',
            message: parsed.message || '',
            timestamp: new Date(parsed.timestamp || Date.now())
          }
          // Batch into a ref; flush to state after a short delay so rapid
          // bursts of log messages (P2P setup, DHT activity) cause only one
          // React render instead of one per message.
          pendingLogsRef.current.push(entry)
          if (!logFlushTimerRef.current) {
            logFlushTimerRef.current = setTimeout(() => {
              logFlushTimerRef.current = null
              const batch = pendingLogsRef.current
              if (batch.length === 0) return
              pendingLogsRef.current = []
              setWorkletLogs((prev) => [
                ...prev.slice(-(MAX_LOG_ENTRIES - batch.length)),
                ...batch
              ])
            }, 100)
          }
        } catch {
          // Silently ignore malformed log entries
        }
      }
    },
    [
      timeline,
      setIsTyping,
      setIsGenerating,
      setIsConnected,
      setConnectionStage,
      setShowConnectionOverlay,
      setConnectionStatusText,
      setWorkletLogs,
      setConversations,
      setRouteInfo,
      setPlugins,
      setActivePlugin,
      setIsSwitching,
      setPersonas,
      setActivePersona,
      setIsPersonaSwitching,
      setIsPersonaSaving,
      setIsPersonaContentLoading,
      onPluginSwitchError,
      onPersonaSwitchError,
      onPersonaSaved,
      onPersonaSaveError,
      onPersonaContentLoaded,
      setIsPersonaGenerating,
      onPersonaGenerated,
      setSystemMessages,
      setActiveSystemMessage,
      setIsSystemMessageSwitching,
      setIsSystemMessageSaving,
      setIsSystemMessageContentLoading,
      onSystemMessageSwitchError,
      onSystemMessageSaved,
      onSystemMessageSaveError,
      onSystemMessageContentLoaded,
      onConnectionLost,
      onConnectionRestored,
      setShowSettings,
      setViewMode,
      onSearchResults,
      onConversationLoaded,
      setSuggestions,
      setTokenUsage,
      setSessionCost
    ]
  )

  /**
   * Aborts the current streaming generation on the client side.
   * Late-arriving tokens are dropped until a fresh controller is installed
   * (which happens automatically in resetStreamingState).
   */
  const abortStreaming = useCallback(() => {
    abortControllerRef.current.abort()
  }, [])

  /**
   * Resets all per-conversation streaming state. Call this whenever the user
   * navigates to a different conversation so that stale raw-output from the
   * previous task cannot bleed into the new one.
   *
   * Also installs a fresh AbortController so the next generation can stream
   * normally.
   */
  const resetStreamingState = useCallback(() => {
    currentRawOutputRef.current = ''
    currentPhaseHasToolsRef.current = false
    pendingToolCallIdsRef.current.clear()
    // Install a fresh controller so subsequent messages are accepted.
    abortControllerRef.current = new AbortController()
    // If there is an open streaming entry (e.g. the user navigated away mid-
    // stream) finalize it so the timeline isn't left in a perpetual loading
    // state for the old conversation.
    if (timeline.streamingEntryIdRef.current) {
      timeline.finalizeStreaming()
    }
  }, [timeline])

  return {
    handleRPCMessage,
    viewModeRef,
    currentConversationIdRef,
    currentRawOutputRef,
    resetStreamingState,
    abortStreaming
  }
}
