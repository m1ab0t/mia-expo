import { Animated } from 'react-native'

// ─── Timeline Entry Types ─────────────────────────────────────────────

export type TimelineEntryType =
  | 'user_message'
  | 'assistant_text'
  | 'tool_call'
  | 'tool_result'
  | 'thinking'
  | 'status'
  | 'error'
  | 'route_info'

export type TimelineEntry = {
  id: string
  conversationId: string
  type: TimelineEntryType
  content: string
  timestamp: number
  metadata?: string // JSON blob, parsed per-type
  isStreaming?: boolean
  isHistory?: boolean
  isQueued?: boolean
  isSendFailed?: boolean
  fadeAnim: Animated.Value
  slideAnim: Animated.Value
}

// ─── Parsed Metadata Types ────────────────────────────────────────────

export type ToolCallMetadata = {
  toolName: string
  toolCallId: string
  filePath?: string
  command?: string
  description?: string
  toolInput?: string
}

export type ToolResultMetadata = {
  toolName: string
  toolCallId: string
  status: 'completed' | 'error'
  duration?: number
  exitCode?: number
  truncated?: boolean
  toolResult?: string
}

export type RouteInfoMetadata = {
  route: 'coding' | 'general'
  reason?: string
}

// ─── Helpers ──────────────────────────────────────────────────────────

export function parseMetadata<T>(entry: TimelineEntry): T | null {
  if (!entry.metadata) return null
  try {
    return JSON.parse(entry.metadata) as T
  } catch {
    return null
  }
}
