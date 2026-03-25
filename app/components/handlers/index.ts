import type { MessageHandler } from './types'
export type { HandlerContext, MessageHandler } from './types'

import { handleRawToken, handleChatMessage } from './handleStreaming'
import { handleToolCall, handleToolResult } from './handleTools'
import {
  handleStatus,
  handleServerRestarting,
  handleTaskStatus,
  handleConnectionReady
} from './handleStatus'
import { handleResponse } from './handleResponse'
import { handleHistory } from './handleHistory'
import { handleConversations } from './handleConversations'
import {
  handleRouteInfo,
  handleTokenUsage,
  handleDispatchCost
} from './handleRouting'
import {
  handlePlugins,
  handlePluginSwitched,
  handlePluginTestResult,
  handlePluginError
} from './handlePlugins'
import { handleModeSwitched } from './handleMode'
import {
  handlePersonas,
  handlePersonaSwitched,
  handlePersonaCreated,
  handlePersonaUpdated,
  handlePersonaDeleted,
  handlePersonaContent,
  handlePersonaGenerated
} from './handlePersonas'
import {
  handleSystemMessages,
  handleSystemMessageSwitched,
  handleSystemMessageCreated,
  handleSystemMessageUpdated,
  handleSystemMessageDeleted,
  handleSystemMessageContent
} from './handleSystemMessages'
import { handleSchedulerTasks, handleSchedulerLog } from './handleScheduler'
import {
  handleSuggestionsGenerating,
  handleSuggestions,
  handleSuggestionsFull,
  handleDailyGreeting
} from './handleSuggestions'
import { handleSearchResults } from './handleSearch'
import { handleThinking } from './handleThinking'

/**
 * Dispatch map: message type → handler function.
 * Each handler is a pure function (parsed, ctx) => void.
 */
export const messageHandlers: Record<string, MessageHandler> = {
  // Streaming
  raw_token: handleRawToken,
  chat_message: handleChatMessage,

  // Tools
  tool_call: handleToolCall,
  tool_result: handleToolResult,

  // Connection & status
  status: handleStatus,
  connection_ready: handleConnectionReady,
  server_restarting: handleServerRestarting,
  task_status: handleTaskStatus,

  // Response finalization
  response: handleResponse,

  // History & conversations
  history: handleHistory,
  conversations: handleConversations,

  // Routing & usage
  route_info: handleRouteInfo,
  token_usage: handleTokenUsage,
  dispatch_cost: handleDispatchCost,

  // Plugins
  plugins: handlePlugins,
  plugin_switched: handlePluginSwitched,
  plugin_test_result: handlePluginTestResult,
  plugin_error: handlePluginError,

  // Mode switching
  mode_switched: handleModeSwitched,

  // Personas
  personas: handlePersonas,
  persona_switched: handlePersonaSwitched,
  persona_created: handlePersonaCreated,
  persona_updated: handlePersonaUpdated,
  persona_deleted: handlePersonaDeleted,
  persona_content: handlePersonaContent,
  persona_generated: handlePersonaGenerated,

  // System Messages
  system_messages: handleSystemMessages,
  system_message_switched: handleSystemMessageSwitched,
  system_message_created: handleSystemMessageCreated,
  system_message_updated: handleSystemMessageUpdated,
  system_message_deleted: handleSystemMessageDeleted,
  system_message_content: handleSystemMessageContent,

  // Scheduler
  scheduler_tasks: handleSchedulerTasks,
  scheduler_log: handleSchedulerLog,

  // Suggestions
  suggestions_generating: handleSuggestionsGenerating,
  suggestions: handleSuggestions,
  suggestions_full: handleSuggestionsFull,
  daily_greeting: handleDailyGreeting,

  // Search
  search_results: handleSearchResults,

  // Thinking
  thinking: handleThinking,

  // No-ops (transient, not persisted)
  bash_stream: () => {},
}

// Re-export individual handlers for direct testing
export {
  handleRawToken,
  handleChatMessage,
  handleToolCall,
  handleToolResult,
  handleStatus,
  handleServerRestarting,
  handleTaskStatus,
  handleConnectionReady,
  handleResponse,
  handleHistory,
  handleConversations,
  handleRouteInfo,
  handleTokenUsage,
  handleDispatchCost,
  handlePlugins,
  handlePluginSwitched,
  handlePluginTestResult,
  handlePluginError,
  handleModeSwitched,
  handlePersonas,
  handlePersonaSwitched,
  handlePersonaCreated,
  handlePersonaUpdated,
  handlePersonaDeleted,
  handlePersonaContent,
  handlePersonaGenerated,
  handleSystemMessages,
  handleSystemMessageSwitched,
  handleSystemMessageCreated,
  handleSystemMessageUpdated,
  handleSystemMessageDeleted,
  handleSystemMessageContent,
  handleSchedulerTasks,
  handleSchedulerLog,
  handleSuggestionsGenerating,
  handleSuggestions,
  handleSuggestionsFull,
  handleDailyGreeting,
  handleSearchResults,
  handleThinking,
}
