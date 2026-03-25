/**
 * UIStateContext
 *
 * All pure UI display flags as a React context so any child component
 * can consume them without prop drilling.
 *
 * Usage:
 *   // Wrap the app:
 *   <UIStateProvider>
 *     <AppContent />
 *   </UIStateProvider>
 *
 *   // Consume anywhere:
 *   const ui = useUIState()
 *
 * Groups:
 *   - Connection UI  : isConnected, isTyping, workletRPC/Instance, overlay, keepAlive refs
 *   - Input UI       : topicKey, inputMessage, inputHeight, isFocused, attachedImage
 *   - View UI        : viewMode, sidebarOpen, showQRScanner, showSettings, showScrollToBottom
 *   - Overlay UI     : showConnectionOverlay, connectionStage, reduceMotion
 *   - Log UI         : (moved to WorkletLogsContext)
 *   - Profile UI     : savedKeys, editingProfile, editLabel
 *   - Token UI       : tokenUsage
 *   - Status UI      : isRefreshing, isReconnecting, selectedMessage
 *   - Route UI       : routeInfoRef + setRouteInfo helper
 *   - Scroll/Input refs : scrollViewRef, isNearBottomRef, inputRef, reduceMotionRef
 */

import React, {
  useState,
  useRef,
  useCallback,
  useContext,
  createContext,
  useMemo,
  JSX
} from 'react'
import { ScrollView, TextInput } from 'react-native'
import { Worklet } from 'react-native-bare-kit'
import RPC from 'bare-rpc'
import type { SavedKeyProfile, Suggestion } from '../components/Types'
import type { ConnectionStage } from '../components/ConnectionOverlay'
import { INPUT_DEFAULT_HEIGHT } from '../components/Utils'
import type { TimelineEntry } from '../components/TimelineTypes'

export interface RouteInfo {
  route: 'coding' | 'general'
  reason?: string
}

export interface TokenUsageInfo {
  currentTokens: number
  maxTokens: number
  percentUsed: number
  model?: string
}

export interface SessionCostInfo {
  totalInputTokens: number
  totalOutputTokens: number
  totalCachedTokens: number
  totalEstimatedCostUsd: number
  dispatchCount: number
}

export interface UIState {
  // ── Connection UI ──
  isConnected: boolean
  setIsConnected: (v: boolean) => void
  isTyping: boolean
  setIsTyping: (v: boolean) => void
  isGenerating: boolean
  setIsGenerating: (v: boolean) => void
  workletRPC: RPC | null
  setWorkletRPC: (v: RPC | null) => void
  workletInstance: Worklet | null
  setWorkletInstance: (v: Worklet | null) => void
  workletInstanceRef: React.MutableRefObject<Worklet | null>
  showConnectionOverlay: boolean
  setShowConnectionOverlay: (v: boolean) => void
  connectionStage: ConnectionStage
  setConnectionStage: (v: ConnectionStage) => void
  showConnectionOverlayRef: React.MutableRefObject<boolean>
  isConnectedRef: React.MutableRefObject<boolean>
  keepAliveRef: React.MutableRefObject<{ remove: () => void } | null>
  keepAliveIntervalRef: React.MutableRefObject<ReturnType<
    typeof setInterval
  > | null>

  // ── Input UI ──
  topicKey: string
  setTopicKey: (v: string) => void
  inputMessage: string
  setInputMessage: React.Dispatch<React.SetStateAction<string>>
  inputHeight: number
  setInputHeight: (v: number) => void
  isFocused: boolean
  setIsFocused: (v: boolean) => void
  attachedImage: { uri: string; base64: string } | null
  setAttachedImage: (v: { uri: string; base64: string } | null) => void

  // ── View UI ──
  viewMode: 'chat' | 'logs'
  setViewMode: (v: 'chat' | 'logs') => void
  sidebarOpen: boolean
  setSidebarOpen: (v: boolean) => void
  showQRScanner: boolean
  setShowQRScanner: (v: boolean) => void
  showSettings: boolean
  setShowSettings: (v: boolean) => void
  showScheduler: boolean
  setShowScheduler: (v: boolean) => void
  showScrollToBottom: boolean
  setShowScrollToBottom: (v: boolean) => void

  // ── Overlay UI ──
  reduceMotion: boolean
  setReduceMotion: (v: boolean) => void

  // ── Profile UI ──
  savedKeys: SavedKeyProfile[]
  setSavedKeys: (v: SavedKeyProfile[]) => void
  editingProfile: SavedKeyProfile | null
  setEditingProfile: (v: SavedKeyProfile | null) => void
  editLabel: string
  setEditLabel: (v: string) => void

  // ── Status UI ──
  isRefreshing: boolean
  setIsRefreshing: (v: boolean) => void
  isReconnecting: boolean
  setIsReconnecting: (v: boolean) => void
  selectedMessage: TimelineEntry | null
  setSelectedMessage: (v: TimelineEntry | null) => void
  connectionStatusText: string
  setConnectionStatusText: (v: string) => void

  // ── Suggestions UI ──
  suggestions: Suggestion[]
  setSuggestions: (v: Suggestion[]) => void
  activeSuggestion: Suggestion | null
  setActiveSuggestion: (v: Suggestion | null) => void
  isGeneratingSuggestions: boolean
  setIsGeneratingSuggestions: (v: boolean) => void
  showSuggestionsSheet: boolean
  setShowSuggestionsSheet: (v: boolean) => void

  // ── Daily greeting ──
  dailyGreeting: string
  setDailyGreeting: (v: string) => void

  // ── Cycling greetings (AI-generated, stored in suggestions service) ──
  greetings: string[]
  setGreetings: (v: string[]) => void

  // ── Token usage & cost ──
  tokenUsage: TokenUsageInfo | null
  setTokenUsage: (v: TokenUsageInfo | null) => void
  sessionCost: SessionCostInfo
  setSessionCost: React.Dispatch<React.SetStateAction<SessionCostInfo>>

  // ── Route UI ──
  routeInfoRef: React.MutableRefObject<RouteInfo | null>
  setRouteInfo: (info: RouteInfo | null) => void

  // ── New message tracking ──
  newMessageCount: number
  setNewMessageCount: React.Dispatch<React.SetStateAction<number>>

  // ── Scroll / input refs ──
  scrollViewRef: React.RefObject<ScrollView | null>
  isNearBottomRef: React.MutableRefObject<boolean>
  inputRef: React.RefObject<TextInput | null>
  reduceMotionRef: React.MutableRefObject<boolean>
}

const UIStateContext = createContext<UIState | null>(null)

export function UIStateProvider({
  children
}: {
  children: React.ReactNode
}): JSX.Element {
  // Connection
  const [isConnected, setIsConnected] = useState(false)
  const [isTyping, setIsTyping] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [workletRPC, setWorkletRPC] = useState<RPC | null>(null)
  const [workletInstance, setWorkletInstance] = useState<Worklet | null>(null)
  const workletInstanceRef = useRef<Worklet | null>(null)
  const [showConnectionOverlay, setShowConnectionOverlay] = useState(false)
  const [connectionStage, setConnectionStage] =
    useState<ConnectionStage>('connecting')
  const showConnectionOverlayRef = useRef(false)
  const isConnectedRef = useRef(false)
  const keepAliveRef = useRef<{ remove: () => void } | null>(null)
  const keepAliveIntervalRef = useRef<ReturnType<typeof setInterval> | null>(
    null
  )

  // Input
  const [topicKey, setTopicKey] = useState('')
  const [inputMessage, setInputMessage] = useState('')
  const [inputHeight, setInputHeight] = useState<number>(INPUT_DEFAULT_HEIGHT)
  const [isFocused, setIsFocused] = useState(false)
  const [attachedImage, setAttachedImage] = useState<{
    uri: string
    base64: string
  } | null>(null)

  // View
  const [viewMode, setViewMode] = useState<'chat' | 'logs'>('chat')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [showQRScanner, setShowQRScanner] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [showScheduler, setShowScheduler] = useState(false)
  const [showScrollToBottom, setShowScrollToBottom] = useState(false)

  // Overlay
  const [reduceMotion, setReduceMotion] = useState(false)

  // Profile
  const [savedKeys, setSavedKeys] = useState<SavedKeyProfile[]>([])
  const [editingProfile, setEditingProfile] = useState<SavedKeyProfile | null>(
    null
  )
  const [editLabel, setEditLabel] = useState('')

  // Status
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [isReconnecting, setIsReconnecting] = useState(false)
  const [selectedMessage, setSelectedMessage] = useState<TimelineEntry | null>(
    null
  )
  const [connectionStatusText, setConnectionStatusText] =
    useState('connecting...')

  // Suggestions
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [activeSuggestion, setActiveSuggestion] = useState<Suggestion | null>(
    null
  )
  const [isGeneratingSuggestions, setIsGeneratingSuggestions] = useState(false)
  const [showSuggestionsSheet, setShowSuggestionsSheet] = useState(false)

  // Daily greeting
  const [dailyGreeting, setDailyGreeting] = useState('')

  // Cycling greetings (AI-generated batch, cycles on home screen)
  const [greetings, setGreetings] = useState<string[]>([])

  // Token usage & cost
  const [tokenUsage, setTokenUsage] = useState<TokenUsageInfo | null>(null)
  const [sessionCost, setSessionCost] = useState<SessionCostInfo>({
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalCachedTokens: 0,
    totalEstimatedCostUsd: 0,
    dispatchCount: 0
  })

  // New message count (shown as badge on scroll-to-bottom FAB)
  const [newMessageCount, setNewMessageCount] = useState(0)

  // Route info — dual ref+state so RPC handler reads stably while render stays reactive
  const routeInfoRef = useRef<RouteInfo | null>(null)
  const [, _setRouteInfo] = useState<RouteInfo | null>(null)
  const setRouteInfo = useCallback((info: RouteInfo | null) => {
    routeInfoRef.current = info
    _setRouteInfo(info)
  }, [])

  // Stable refs
  const scrollViewRef = useRef<ScrollView>(null)
  const isNearBottomRef = useRef(true)
  const inputRef = useRef<TextInput>(null)
  const reduceMotionRef = useRef(false)

  // Keep isConnectedRef in sync so closures (e.g. foreground handler) can
  // read the current value without stale closure capture.
  isConnectedRef.current = isConnected

  // Memoize the context value so that parent re-renders (SafeAreaProvider,
  // KeyboardProvider) don't cascade to all UIState consumers when no UIState
  // state has actually changed. Stable setters and refs are excluded from deps
  // — they're guaranteed stable by React and never need to trigger a new value.
  const value: UIState = useMemo(
    () => ({
      isConnected,
      setIsConnected,
      isTyping,
      setIsTyping,
      isGenerating,
      setIsGenerating,
      workletRPC,
      setWorkletRPC,
      workletInstance,
      setWorkletInstance,
      workletInstanceRef,
      showConnectionOverlay,
      setShowConnectionOverlay,
      connectionStage,
      setConnectionStage,
      showConnectionOverlayRef,
      isConnectedRef,
      keepAliveRef,
      keepAliveIntervalRef,
      topicKey,
      setTopicKey,
      inputMessage,
      setInputMessage,
      inputHeight,
      setInputHeight,
      isFocused,
      setIsFocused,
      attachedImage,
      setAttachedImage,
      viewMode,
      setViewMode,
      sidebarOpen,
      setSidebarOpen,
      showQRScanner,
      setShowQRScanner,
      showSettings,
      setShowSettings,
      showScheduler,
      setShowScheduler,
      showScrollToBottom,
      setShowScrollToBottom,
      reduceMotion,
      setReduceMotion,
      savedKeys,
      setSavedKeys,
      editingProfile,
      setEditingProfile,
      editLabel,
      setEditLabel,
      isRefreshing,
      setIsRefreshing,
      isReconnecting,
      setIsReconnecting,
      selectedMessage,
      setSelectedMessage,
      connectionStatusText,
      setConnectionStatusText,
      suggestions,
      setSuggestions,
      activeSuggestion,
      setActiveSuggestion,
      isGeneratingSuggestions,
      setIsGeneratingSuggestions,
      showSuggestionsSheet,
      setShowSuggestionsSheet,
      dailyGreeting,
      setDailyGreeting,
      greetings,
      setGreetings,
      tokenUsage,
      setTokenUsage,
      sessionCost,
      setSessionCost,
      newMessageCount,
      setNewMessageCount,
      routeInfoRef,
      setRouteInfo,
      scrollViewRef,
      isNearBottomRef,
      inputRef,
      reduceMotionRef
    }),
    // Only the actual state values (not stable setters/refs) need to be deps.
    // When none of these change, the same value reference is returned, preventing
    // unnecessary re-renders in all useUIState() consumers.
    [
      isConnected, isTyping, isGenerating, workletRPC, workletInstance,
      showConnectionOverlay, connectionStage, topicKey, inputMessage,
      inputHeight, isFocused, attachedImage, viewMode, sidebarOpen,
      showQRScanner, showSettings, showScheduler, showScrollToBottom,
      reduceMotion, savedKeys, editingProfile, editLabel,
      isRefreshing, isReconnecting, selectedMessage, connectionStatusText,
      suggestions, activeSuggestion, isGeneratingSuggestions,
      showSuggestionsSheet, dailyGreeting, greetings, tokenUsage, sessionCost,
      newMessageCount, setRouteInfo
    ]
  )

  return (
    <UIStateContext.Provider value={value}>{children}</UIStateContext.Provider>
  )
}

export function useUIState(): UIState {
  const ctx = useContext(UIStateContext)
  if (!ctx) throw new Error('useUIState must be used within UIStateProvider')
  return ctx
}
