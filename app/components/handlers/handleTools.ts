import type { HandlerContext, ToolCallPayload, ToolResultPayload } from './types'

/** tool_call — tool/function invocations */
export function handleToolCall(parsed: ToolCallPayload, ctx: HandlerContext): void {
  const {
    timeline,
    currentRawOutputRef,
    currentPhaseHasToolsRef,
    currentConversationIdRef,
    reduceMotionRef,
    pendingToolCallIdsRef,
    setIsTyping
  } = ctx

  // Flush any accumulated text into the streaming entry
  if (currentRawOutputRef.current && timeline.streamingEntryIdRef.current) {
    const entryId = timeline.streamingEntryIdRef.current
    timeline.updateEntry(entryId, { content: currentRawOutputRef.current })
  }

  // Ensure a streaming entry exists so tool cards render in context
  if (!timeline.streamingEntryIdRef.current) {
    timeline.startStreaming(
      currentConversationIdRef.current || '',
      reduceMotionRef.current
    )
  }

  const toolName = parsed.tool_name || parsed.name || 'Unknown Tool'
  const input = parsed.input

  // Preserve input as JSON so parseToolInput() works in CompactToolExecution
  let toolInput = ''
  if (typeof input === 'string') {
    toolInput = input
  } else if (input && typeof input === 'object') {
    try {
      toolInput = JSON.stringify(input)
    } catch {
      toolInput = ''
    }
  }

  const toolCallId = parsed.toolCallId || `${toolName}_${Date.now()}`
  pendingToolCallIdsRef.current.set(toolName, toolCallId)

  // Extract command for bash/shell tools
  let command = ''
  if (typeof parsed.input === 'object' && parsed.input !== null) {
    const inp = parsed.input as Record<string, unknown>
    command =
      (typeof inp.command === 'string' ? inp.command : '') ||
      (typeof inp.cmd === 'string' ? inp.cmd : '')
  }

  // Extract filePath from input when not provided in metadata
  let filePath = parsed.filePath
  if (!filePath && typeof parsed.input === 'object' && parsed.input !== null) {
    const inp = parsed.input as Record<string, unknown>
    filePath =
      (inp.file_path as string) ||
      (inp.filePath as string) ||
      (inp.path as string) ||
      undefined
  }

  timeline.appendEntry({
    conversationId: currentConversationIdRef.current || '',
    type: 'tool_call',
    content: toolName,
    timestamp: parsed.timestamp || Date.now(),
    metadata: JSON.stringify({
      toolName,
      toolCallId,
      filePath,
      command,
      description: parsed.description,
      toolInput
    })
  })

  currentPhaseHasToolsRef.current = true
  setIsTyping(false)
}

/** tool_result — results from tool execution */
export function handleToolResult(parsed: ToolResultPayload, ctx: HandlerContext): void {
  const { timeline, currentConversationIdRef, pendingToolCallIdsRef } = ctx

  const toolName = parsed.tool_name || parsed.name || 'Unknown Tool'
  const result =
    typeof parsed.result === 'string'
      ? parsed.result
      : String(parsed.result ?? '')
  const status = parsed.error ? 'error' : 'completed'

  // Resolve toolCallId: prefer what the server sent, fall back to
  // the id we generated when the matching tool_call arrived.
  const resolvedToolCallId =
    parsed.toolCallId || pendingToolCallIdsRef.current.get(toolName) || ''

  timeline.appendEntry({
    conversationId: currentConversationIdRef.current || '',
    type: 'tool_result',
    content: toolName,
    timestamp: parsed.timestamp || Date.now(),
    metadata: JSON.stringify({
      toolName,
      toolCallId: resolvedToolCallId,
      status,
      duration: parsed.duration,
      exitCode: parsed.exitCode,
      truncated: parsed.truncated,
      toolResult: result
    })
  })
}
