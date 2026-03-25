import {
  startForegroundService,
  requestBatteryOptimization
} from '../ForegroundService'
import type { HandlerContext, StatusPayload, TaskStatusPayload } from './types'

const STATUS_MSG = {
  JOINING_SWARM: 'Joining swarm',
  LOOKING_FOR_PEERS: 'Looking for peers',
  CONNECTED: '✅ Connected',
  CONNECTED_TO_AGENT: 'Connected to agent',
  RECONNECTING: '🔄',
  ERROR_PREFIX: '❌',
  DISCONNECTED: 'Disconnected'
} as const

let batteryOptRequested = false

function markConnected(ctx: HandlerContext): void {
  const { setConnectionStage, setIsConnected, setConnectionStatusText } = ctx
  setConnectionStage('connected')
  setIsConnected(true)
  setConnectionStatusText('online')
  startForegroundService()
  if (!batteryOptRequested) {
    batteryOptRequested = true
    requestBatteryOptimization().catch(() => {})
  }
}

/** status — connection status updates */
export function handleStatus(parsed: StatusPayload, ctx: HandlerContext): void {
  const {
    showConnectionOverlayRef,
    setConnectionStage,
    setConnectionStatusText,
    setIsConnected,
    setShowConnectionOverlay,
    setIsTyping,
    setIsGenerating
  } = ctx

  const msg = parsed.message || ''

  // Route connection statuses to overlay
  if (showConnectionOverlayRef.current) {
    if (msg.includes(STATUS_MSG.JOINING_SWARM)) {
      setConnectionStage('joining')
      setConnectionStatusText('connecting...')
    } else if (msg.includes(STATUS_MSG.LOOKING_FOR_PEERS)) {
      setConnectionStage('looking')
      setConnectionStatusText('looking for peers...')
    } else if (
      msg.includes(STATUS_MSG.CONNECTED) ||
      msg.includes(STATUS_MSG.CONNECTED_TO_AGENT)
    ) {
      // Connection established but not yet fully ready.
      setConnectionStage('syncing')
      setConnectionStatusText('syncing…')
    } else if (
      msg.includes(STATUS_MSG.ERROR_PREFIX) &&
      !msg.includes(STATUS_MSG.DISCONNECTED)
    ) {
      setShowConnectionOverlay(false)
      showConnectionOverlayRef.current = false
      setConnectionStatusText(msg.replace(/^❌\s*/, '').trim())
    }
    return
  }

  // Handle connection status changes after the initial overlay has closed.
  if (
    msg.includes(STATUS_MSG.CONNECTED) ||
    msg.includes(STATUS_MSG.CONNECTED_TO_AGENT)
  ) {
    setConnectionStage('syncing')
    setConnectionStatusText('syncing…')
  } else if (msg.includes(STATUS_MSG.DISCONNECTED)) {
    setIsConnected(false)
    setIsTyping(false)
    setIsGenerating(false)
    setConnectionStatusText('reconnecting…')
    ctx.onConnectionLost?.()
  } else if (msg.includes(STATUS_MSG.RECONNECTING)) {
    setIsConnected(false)
    setConnectionStatusText('reconnecting…')
    ctx.onConnectionLost?.()
  } else {
    setConnectionStatusText(msg.replace(/^❌\s*/, '').trim())
  }
}

/** connection_ready — daemon has finished initial sync and is ready */
export function handleConnectionReady(_parsed: Record<string, unknown>, ctx: HandlerContext): void {
  // If the overlay is already closed this is a mid-session reconnection,
  // not the initial connection — notify the UI so it can show feedback.
  const isReconnection = !ctx.showConnectionOverlayRef.current
  markConnected(ctx)
  if (isReconnection) ctx.onConnectionRestored?.()
}

/** server_restarting — server restart notification */
export function handleServerRestarting(
  _parsed: Record<string, unknown>,
  ctx: HandlerContext
): void {
  const {
    timeline,
    currentConversationIdRef,
    setShowSettings,
    setViewMode,
    setIsTyping,
    setIsGenerating
  } = ctx

  setShowSettings?.(false)
  setViewMode?.('chat')
  timeline.appendEntry({
    conversationId: currentConversationIdRef.current || '',
    type: 'status',
    content: 'Server is restarting...',
    timestamp: Date.now()
  })
  setIsTyping(false)
  setIsGenerating(false)
}

/** task_status — task execution status (typing indicator) */
export function handleTaskStatus(parsed: TaskStatusPayload, ctx: HandlerContext): void {
  const {
    currentConversationIdRef,
    pendingNewConversationRef,
    setIsTyping,
    setIsGenerating
  } = ctx

  const taskConvId = parsed.conversationId
  if (taskConvId && taskConvId !== currentConversationIdRef.current) return
  if (!taskConvId && pendingNewConversationRef?.current) return

  if (parsed.running) {
    setIsTyping(true)
    setIsGenerating(true)
  }
}
