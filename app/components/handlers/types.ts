import type { UseTimelineReturn } from '../../hooks/useTimeline'
import type { PluginInfo } from '../../hooks/usePlugins'
import type { PersonaInfo } from '../../hooks/usePersonas'
import type { SystemMessageInfo } from '../../hooks/useSystemMessages'
import type { ConnectionStage } from '../ConnectionOverlay'
import type {
  LogEntry,
  Conversation,
  ScheduledTask,
  ConversationSearchResult,
  Suggestion
} from '../Types'
import type { TimelineEntry } from '../TimelineTypes'
import type { TokenUsageInfo, SessionCostInfo } from '../../hooks/useUIState'

/**
 * Shared context passed to every message handler.
 * Contains all refs, state setters, and timeline methods needed to
 * process incoming RPC messages.
 */
export interface HandlerContext {
  // Core timeline
  timeline: UseTimelineReturn

  // Abort signal — set when the user cancels a generation mid-stream.
  // Handlers should bail early when `abortSignal.aborted` is true.
  abortSignal: AbortSignal

  // Refs (mutable shared state)
  currentConversationIdRef: React.MutableRefObject<string | null>
  currentRawOutputRef: React.MutableRefObject<string>
  currentPhaseHasToolsRef: React.MutableRefObject<boolean>
  pendingToolCallIdsRef: React.MutableRefObject<Map<string, string>>
  pendingNewConversationRef?: React.MutableRefObject<boolean>
  /** True when the app should restore the previous conversation on next
   *  `conversations` update (set on init/disconnect, cleared by newConversation). */
  restoringPreviousConversationRef?: React.MutableRefObject<boolean>
  reduceMotionRef: React.MutableRefObject<boolean>
  showConnectionOverlayRef: React.MutableRefObject<boolean>

  // State setters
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

  // Optional setters (only wired when their features are active)
  setPlugins?: (plugins: PluginInfo[]) => void
  setActivePlugin?: (name: string) => void
  setIsSwitching?: (switching: boolean) => void
  // Mode switching (coding / general)
  setActiveMode?: (mode: 'coding' | 'general') => void
  setIsModeSwitching?: (switching: boolean) => void
  onModeSwitched?: (mode: 'coding' | 'general') => void
  setPersonas?: (personas: PersonaInfo[]) => void
  setActivePersona?: (name: string) => void
  setIsPersonaSwitching?: (switching: boolean) => void
  setIsPersonaSaving?: (saving: boolean) => void
  setIsPersonaContentLoading?: (loading: boolean) => void
  onPersonaSwitched?: (name: string) => void
  onPersonaSaved?: () => void
  onPersonaSaveError?: (error: string) => void
  onPersonaContentLoaded?: (name: string, content: string) => void
  setIsPersonaGenerating?: (generating: boolean) => void
  onPersonaGenerated?: (content: string) => void
  // System message management
  setSystemMessages?: (messages: SystemMessageInfo[]) => void
  setActiveSystemMessage?: (name: string | null) => void
  setIsSystemMessageSwitching?: (switching: boolean) => void
  setIsSystemMessageSaving?: (saving: boolean) => void
  setIsSystemMessageContentLoading?: (loading: boolean) => void
  onSystemMessageSwitchError?: (errorMessage: string) => void
  onSystemMessageSwitched?: (name: string | null) => void
  onSystemMessageSaved?: () => void
  onSystemMessageSaveError?: (error: string) => void
  onSystemMessageContentLoaded?: (name: string, content: string) => void
  setSchedulerTasks?: (tasks: ScheduledTask[]) => void
  setShowSettings?: (show: boolean) => void
  setViewMode?: (mode: 'chat' | 'logs') => void
  setSuggestions?: (suggestions: Suggestion[]) => void
  setIsGeneratingSuggestions?: (v: boolean) => void
  setGreetings?: (greetings: string[]) => void
  setDailyGreeting?: (message: string) => void
  setTokenUsage?: (usage: TokenUsageInfo | null) => void
  setSessionCost?: React.Dispatch<React.SetStateAction<SessionCostInfo>>
  onSuggestionsFull?: (store: {
    active: Suggestion[]
    dismissed: Suggestion[]
    completed: Suggestion[]
  }) => void

  // Conversation loading state
  setIsLoadingConversation?: (loading: boolean) => void

  // Optional callbacks
  onPluginSwitchError?: (errorMessage: string) => void
  onPersonaSwitchError?: (errorMessage: string) => void
  onPluginTestResult?: (result: {
    success: boolean
    output: string
    elapsed: number
    pluginName: string
    error?: string | null
  }) => void
  onConnectionLost?: () => void
  onConnectionRestored?: () => void
  onSearchResults?: (
    results: ConversationSearchResult[],
    requestId: string
  ) => void
  onConversationLoaded?: () => void
  onHistoryLoaded?: () => void

  // Offline cache callbacks
  onCacheConversations?: (conversations: Conversation[]) => void
  onCacheTimeline?: (conversationId: string, entries: TimelineEntry[]) => void
  onCacheMeta?: (meta: {
    lastSyncTimestamp: number
    currentConversationId: string | null
  }) => void

}

/** Handler function signature — every per-type handler conforms to this. */
export type MessageHandler = (parsed: any, ctx: HandlerContext) => void

// ─────────────────────────────────────────────────────────────────────────────
// Typed payload interfaces for each message type.
// Individual handlers use these instead of `parsed: any` so that field access
// is type-checked. The dispatch map still uses MessageHandler (which accepts
// `any`) so the registry compiles without per-entry casts.
// ─────────────────────────────────────────────────────────────────────────────

// Streaming
export interface RawTokenPayload {
  token: string
}

export interface ChatMessagePayload {
  text?: string
  content?: string
}

export interface ThinkingPayload {
  content?: string
  message?: string
}

export interface ResponsePayload {
  conversationId?: string
  message?: string
}

// Conversations
export interface ConversationsPayload {
  conversations?: Conversation[]
  currentConversationId?: string
}

// Mode
export interface ModeSwitchedPayload {
  activeMode?: 'coding' | 'general'
}

// Routing & usage
export interface RouteInfoPayload {
  conversationId?: string
  route?: 'coding' | 'general'
  reason?: string
}

export interface TokenUsagePayload {
  currentTokens?: number
  maxTokens?: number
  percentUsed?: number
  model?: string
}

export interface DispatchCostPayload {
  inputTokens?: number
  outputTokens?: number
  cachedTokens?: number
  estimatedCostUsd?: number
}

// Tools
export interface ToolCallPayload {
  tool_name?: string
  name?: string
  input?: string | Record<string, unknown>
  toolCallId?: string
  filePath?: string
  description?: string
  timestamp?: number
}

export interface ToolResultPayload {
  tool_name?: string
  name?: string
  result?: unknown
  error?: unknown
  toolCallId?: string
  timestamp?: number
  duration?: number
  exitCode?: number
  truncated?: boolean
}

// Plugins
export interface PluginsPayload {
  plugins?: PluginInfo[]
  activePlugin?: string
}

export interface PluginSwitchedPayload {
  error?: unknown
  activePlugin?: string
}

export interface PluginTestResultPayload {
  success?: boolean
  output?: string
  elapsed?: number
  pluginName?: string
  error?: string | null
}

export interface PluginErrorPayload {
  conversationId?: string
  message?: string
}

// Personas
export interface PersonasPayload {
  personas?: PersonaInfo[]
  activePersona?: string
}

export interface PersonaSwitchedPayload {
  error?: unknown
  activePersona?: string
}

export interface PersonaMutatedPayload {
  error?: unknown
  personas?: PersonaInfo[]
  activePersona?: string
}

export interface PersonaContentPayload {
  error?: unknown
  name: string
  content: string
}

export interface PersonaGeneratedPayload {
  error?: unknown
  content?: string
}

// System messages
export interface SystemMessagesPayload {
  messages?: SystemMessageInfo[]
  activeSystemMessage?: string | null
}

export interface SystemMessageSwitchedPayload {
  error?: unknown
  activeSystemMessage?: string | null
}

export interface SystemMessageMutatedPayload {
  error?: unknown
  messages?: SystemMessageInfo[]
  activeSystemMessage?: string | null
}

export interface SystemMessageContentPayload {
  error?: unknown
  name: string
  content: string
}

// History
export interface RawHistoryMessage {
  type: string
  id?: string
  conversationId?: string
  content?: string
  timestamp?: number
  metadata?: string
}

export interface HistoryPayload {
  conversationId?: string | null
  messages?: RawHistoryMessage[]
  hasMore?: boolean
}

// Status
export interface StatusPayload {
  message?: string
}

export interface TaskStatusPayload {
  conversationId?: string
  running?: boolean
}

// Scheduler
export interface SchedulerTasksPayload {
  tasks?: ScheduledTask[]
}

export interface SchedulerLogPayload {
  level?: string
  taskName?: string
  elapsedMs?: number
  message?: string
}

// Search
export interface SearchResultsPayload {
  results?: ConversationSearchResult[]
  requestId?: string
}

// Suggestions
export interface SuggestionsPayload {
  suggestions?: Suggestion[]
  greetings?: unknown[]
}

export interface SuggestionsFullPayload {
  active?: Suggestion[]
  dismissed?: Suggestion[]
  completed?: Suggestion[]
}

export interface DailyGreetingPayload {
  message?: string
}
