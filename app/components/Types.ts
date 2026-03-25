import { Animated } from 'react-native'

// ─── Type Definitions ────────────────────────────────────────────────

export type MessageType = 'user' | 'agent' | 'status' | 'error'
export type ToolStatus = 'running' | 'completed' | 'error'
export type LogLevel = 'info' | 'warn' | 'error' | 'success' | 'debug'
export type ViewMode = 'chat' | 'logs'

export type Message = {
  id: string
  type: MessageType
  content: string
  timestamp: Date
  fadeAnim: Animated.Value
  slideAnim: Animated.Value
  isStreaming?: boolean
  isHistory?: boolean
  isQueued?: boolean
  routeInfo?: { route: 'coding' | 'general'; reason?: string } | null
  toolExecutions?: ToolExecution[]
}

export type ToolExecution = {
  id: string
  type: 'bash' | 'read' | 'write' | 'edit' | 'search' | 'glob' | 'grep' | string
  status: 'running' | 'completed' | 'error'
  startTime: number
  endTime?: number
  filePath?: string
  command?: string
  exitCode?: number
  truncated?: boolean
  duration?: number
  toolInput?: string
  toolResult?: string
}

export type RawLogEntry = {
  id: string
  type:
    | 'token'
    | 'tool_call'
    | 'tool_result'
    | 'user_input'
    | 'response'
    | 'error'
    | 'status'
    | 'thinking'
    | 'bash_stream'
  content: string
  timestamp: Date
  // Tool-specific fields
  toolName?: string
  toolInput?: string
  toolResult?: string
  toolStatus?: ToolStatus
  // Enhanced metadata
  toolCallId?: string
  description?: string
  filePath?: string
  duration?: number
  exitCode?: number
  truncated?: boolean
  bashOutput?: string // Accumulated bash stdout/stderr
}

export type LogEntry = {
  id: string
  level: LogLevel
  message: string
  timestamp: Date
}

export type Conversation = {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  /** Inferred by daemon from the conversation ID — 'scheduled' for cron-run tasks. */
  source?: 'user' | 'scheduled'
}

export type SavedKeyProfile = {
  key: string
  label: string
}

export type ScheduledTask = {
  id: string
  name: string
  cronExpression: string
  task: string
  enabled: boolean
  createdAt: number
  lastRun?: number
  runCount: number
  nextRun?: string
  /** Epoch ms of the next scheduled execution — display in local device timezone. */
  nextRunMs?: number
  /** Per-task dispatch timeout in ms (falls back to global scheduler default) */
  timeoutMs?: number
}

/** An AI-generated project improvement suggestion. */
export type Suggestion = {
  id: string
  name: string
  description: string
  createdAt: number
}

/** One conversation returned by a conversation search query. */
export type ConversationSearchResult = {
  conversationId: string
  title: string
  /** Short excerpt (~140 chars) surrounding the first match in the conversation. */
  excerpt: string
  /** Timestamp of the matching message. */
  timestamp: number
  /** Conversation's last-updated time. */
  updatedAt: number
  /** Number of message + title matches (relevance score). */
  matchCount: number
}
