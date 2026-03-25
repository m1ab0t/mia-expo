import { RPC_MESSAGE } from '../rpc-commands.mjs'

const handlers = {
  pong: () => ({ type: 'pong' }),

  ping: () => ({ type: 'ping_received' }),

  raw_token: (p) => ({
    type: 'raw_token',
    token: p.token || '',
    conversationId: p.conversationId || null
  }),

  tool_call: (p) => {
    console.debug(`[Backend] Forwarding tool_call: ${p.tool_name || p.name}`)
    return {
      type: 'tool_call',
      tool_name: p.tool_name || p.name || 'unknown',
      input: p.input || p.params || p.parameters || {},
      conversationId: p.conversationId || null,
      toolCallId: p.toolCallId || null,
      description: p.description || null,
      filePath: p.filePath || null,
      timestamp: p.timestamp || null
    }
  },

  tool_result: (p) => ({
    type: 'tool_result',
    tool_name: p.tool_name || p.name || 'unknown',
    result: p.result || p.output || '',
    error: p.error || false,
    conversationId: p.conversationId || null,
    toolCallId: p.toolCallId || null,
    duration: p.duration || null,
    exitCode: p.exitCode ?? null,
    truncated: p.truncated || false,
    timestamp: p.timestamp || null
  }),

  thinking: (p) => ({
    type: 'thinking',
    content: p.content || p.message || '',
    conversationId: p.conversationId || null
  }),

  chat_message: (p) => ({
    type: 'chat_message',
    text: p.text || p.content || p.message || '',
    conversationId: p.conversationId || null
  }),

  route_info: (p) => ({
    type: 'route_info',
    route: p.route || 'general',
    reason: p.reason || null,
    conversationId: p.conversationId || null
  }),

  status: (p) => ({
    type: 'status',
    message: p.message || ''
  }),

  response: (p) => ({
    type: 'response',
    message: p.message || '',
    conversationId: p.conversationId || null
  }),

  history: (p) => {
    console.debug(
      `[Backend] Forwarding history: ${(p.messages || []).length} messages`
    )
    return {
      type: 'history',
      conversationId: p.conversationId || null,
      messages: p.messages || [],
      hasMore: p.hasMore || false
    }
  },

  conversations: (p) => {
    console.debug(
      `[Backend] Forwarding conversations: ${(p.conversations || []).length}`
    )
    return {
      type: 'conversations',
      conversations: p.conversations || [],
      currentConversationId: p.currentConversationId || null
    }
  },

  plugins: (p) => ({
    type: 'plugins',
    plugins: p.plugins || [],
    activePlugin: p.activePlugin || null
  }),

  plugin_switched: (p) => ({
    type: 'plugin_switched',
    activePlugin: p.activePlugin || null,
    error: p.error || null
  }),

  mode_switched: (p) => ({
    type: 'mode_switched',
    activeMode: p.activeMode || null
  }),

  personas: (p) => ({
    type: 'personas',
    personas: p.personas || [],
    activePersona: p.activePersona || null
  }),

  persona_switched: (p) => ({
    type: 'persona_switched',
    activePersona: p.activePersona || null,
    error: p.error || null
  }),

  persona_created: (p) => ({
    type: 'persona_created',
    persona: p.persona || null,
    personas: p.personas || [],
    activePersona: p.activePersona || null,
    error: p.error || null
  }),

  persona_updated: (p) => ({
    type: 'persona_updated',
    persona: p.persona || null,
    personas: p.personas || [],
    activePersona: p.activePersona || null,
    error: p.error || null
  }),

  persona_deleted: (p) => ({
    type: 'persona_deleted',
    name: p.name || null,
    personas: p.personas || [],
    activePersona: p.activePersona || null,
    error: p.error || null
  }),

  persona_content: (p) => ({
    type: 'persona_content',
    name: p.name || null,
    content: p.content || null,
    error: p.error || null
  }),

  persona_generated: (p) => ({
    type: 'persona_generated',
    content: p.content || null,
    error: p.error || null
  }),

  system_messages: (p) => ({
    type: 'system_messages',
    messages: p.messages || [],
    activeSystemMessage: p.activeSystemMessage || null
  }),
  system_message_switched: (p) => ({
    type: 'system_message_switched',
    activeSystemMessage: p.activeSystemMessage || null,
    error: p.error || null
  }),
  system_message_created: (p) => ({
    type: 'system_message_created',
    message: p.message || null,
    messages: p.messages || [],
    activeSystemMessage: p.activeSystemMessage || null,
    error: p.error || null
  }),
  system_message_updated: (p) => ({
    type: 'system_message_updated',
    message: p.message || null,
    messages: p.messages || [],
    activeSystemMessage: p.activeSystemMessage || null,
    error: p.error || null
  }),
  system_message_deleted: (p) => ({
    type: 'system_message_deleted',
    name: p.name || null,
    messages: p.messages || [],
    activeSystemMessage: p.activeSystemMessage || null,
    error: p.error || null
  }),
  system_message_content: (p) => ({
    type: 'system_message_content',
    name: p.name || null,
    content: p.content || null,
    error: p.error || null
  }),

  daily_greeting: (p) => ({
    type: 'daily_greeting',
    message: p.message || ''
  }),

  suggestions_generating: () => ({
    type: 'suggestions_generating'
  }),

  suggestions: (p) => ({
    type: 'suggestions',
    suggestions: p.suggestions || [],
    greetings: p.greetings || []
  }),

  suggestions_full: (p) => ({
    type: 'suggestions_full',
    active: p.active || [],
    dismissed: p.dismissed || [],
    completed: p.completed || []
  }),

  connection_ready: () => ({
    type: 'connection_ready'
  }),

  scheduler_tasks: (p) => ({
    type: 'scheduler_tasks',
    tasks: p.tasks || []
  }),

  scheduler_log: (p) => ({
    type: 'scheduler_log',
    level: p.level || 'info',
    message: p.message || '',
    taskId: p.taskId || '',
    taskName: p.taskName || '',
    elapsedMs: p.elapsedMs ?? 0
  }),

  dispatch_cost: (p) => ({
    type: 'dispatch_cost',
    conversationId: p.conversationId || null,
    model: p.model || '',
    inputTokens: p.inputTokens || 0,
    outputTokens: p.outputTokens || 0,
    cachedTokens: p.cachedTokens || 0,
    estimatedCostUsd: p.estimatedCostUsd || 0,
    durationMs: p.durationMs || 0,
    plugin: p.plugin || ''
  }),

  search_results: (p) => ({
    type: 'search_results',
    results: p.results || [],
    requestId: p.requestId || ''
  }),

  server_restarting: () => ({
    type: 'server_restarting'
  }),

  error: (p) => ({
    type: 'error',
    message: p.message || 'Unknown error'
  }),

  token_usage: (p) => {
    console.debug(
      `[Backend] Forwarding token usage: ${p.currentTokens}/${p.maxTokens}`
    )
    return {
      type: 'token_usage',
      currentTokens: p.currentTokens || 0,
      maxTokens: p.maxTokens || 200000,
      percentUsed: p.percentUsed || 0
    }
  },

  task_status: (p) => ({
    type: 'task_status',
    running: p.running || false,
    conversationId: p.conversationId || null
  }),

  plugin_error: (p) => ({
    type: 'plugin_error',
    code: p.code || 'UNKNOWN',
    message: p.message || 'Unknown error',
    plugin: p.plugin || '',
    taskId: p.taskId || '',
    conversationId: p.conversationId || '',
    timestamp: p.timestamp || new Date().toISOString(),
    detail: p.detail || null
  }),

  bash_stream: (p) => ({
    type: 'bash_stream',
    stream: p.stream || 'stdout',
    data: p.data || '',
    conversationId: p.conversationId || null
  }),

  // Daemon operational signals — no-op on mobile for now, but stops
  // "Ignoring unknown message type" log spam.
  config_reloaded: (p) => ({
    type: 'config_reloaded',
    changes: p.changes || []
  }),

  queue_backpressure: (p) => ({
    type: 'queue_backpressure',
    depth: p.depth || 0,
    maxDepth: p.maxDepth || 0
  }),

  queue_message_dropped: (p) => ({
    type: 'queue_message_dropped',
    source: p.source || '',
    message: p.message || ''
  }),

  plugin_test_result: (p) => ({
    type: 'plugin_test_result',
    success: p.success ?? false,
    output: p.output || '',
    elapsed: p.elapsed || 0,
    pluginName: p.pluginName || '',
    error: p.error || null
  }),

  auth_output: (p) => ({
    type: 'auth_output',
    text: p.text || '',
    stream: p.stream || 'stdout'
  }),

  auth_done: (p) => ({
    type: 'auth_done',
    plugin: p.plugin || '',
    success: p.success ?? false,
    message: p.message || ''
  })
}

export function createMessageHandler(rpc) {
  function processMessage(response) {
    try {
      const parsed = JSON.parse(response)

      // Unpack initial_sync bundle into individual messages
      if (parsed.type === 'initial_sync') {
        console.debug('[Backend] Unpacking initial_sync bundle')
        if (parsed.conversations) {
          send({
            type: 'conversations',
            conversations: parsed.conversations,
            currentConversationId: parsed.currentConversationId || null
          })
        }
        if (parsed.history) {
          send({
            type: 'history',
            conversationId: parsed.history.conversationId || null,
            messages: parsed.history.messages || [],
            hasMore: parsed.history.hasMore || false
          })
        }
        if (parsed.plugins) {
          send({
            type: 'plugins',
            plugins: parsed.plugins,
            activePlugin: parsed.activePlugin || null
          })
        }
        if (parsed.suggestionsGenerating) {
          send({ type: 'suggestions_generating' })
        }
        if (parsed.suggestions) {
          send({
            type: 'suggestions',
            suggestions: parsed.suggestions,
            greetings: parsed.greetings || []
          })
        }
        if (parsed.dailyGreeting) {
          send({
            type: 'daily_greeting',
            message: parsed.dailyGreeting
          })
        }
        return
      }

      const handler = handlers[parsed.type]

      if (!handler) {
        console.log(`[Backend] Ignoring unknown message type: ${parsed.type}`)
        return
      }

      const result = handler(parsed)
      if (result && result.type !== 'pong') {
        send(result)
      }
      return result
    } catch {
      if (response && !response.startsWith('{') && !response.startsWith('[')) {
        send({ type: 'response', message: response })
      } else {
        console.log(
          `[Backend] Ignoring malformed: ${response.substring(0, 50)}...`
        )
      }
    }
  }

  function send(payload) {
    const messageReq = rpc.request(RPC_MESSAGE)
    messageReq.send(JSON.stringify(payload))
  }

  return processMessage
}
