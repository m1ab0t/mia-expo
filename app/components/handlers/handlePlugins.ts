import type {
  HandlerContext,
  PluginsPayload,
  PluginSwitchedPayload,
  PluginTestResultPayload,
  PluginErrorPayload
} from './types'

/** plugins — plugin list and active plugin info */
export function handlePlugins(parsed: PluginsPayload, ctx: HandlerContext): void {
  ctx.setPlugins?.(parsed.plugins || [])
  if (parsed.activePlugin) {
    ctx.setActivePlugin?.(parsed.activePlugin)
  }
}

/** plugin_switched — plugin switch completion with error handling */
export function handlePluginSwitched(parsed: PluginSwitchedPayload, ctx: HandlerContext): void {
  ctx.setIsSwitching?.(false)
  if (parsed.error) {
    const errorMsg =
      typeof parsed.error === 'string'
        ? parsed.error
        : 'Plugin switch failed — please try again'
    ctx.onPluginSwitchError?.(errorMsg)
  } else if (parsed.activePlugin) {
    ctx.setActivePlugin?.(parsed.activePlugin)
  }
}

/** plugin_test_result — result of a plugin smoke-test initiated from Settings */
export function handlePluginTestResult(parsed: PluginTestResultPayload, ctx: HandlerContext): void {
  ctx.onPluginTestResult?.({
    success: parsed.success ?? false,
    output: parsed.output || '',
    elapsed: parsed.elapsed || 0,
    pluginName: parsed.pluginName || '',
    error: parsed.error || null
  })
}

/** plugin_error — plugin-specific errors surfaced as assistant text */
export function handlePluginError(parsed: PluginErrorPayload, ctx: HandlerContext): void {
  const {
    timeline,
    currentConversationIdRef,
    currentRawOutputRef,
    currentPhaseHasToolsRef,
    pendingNewConversationRef,
    setIsTyping,
    setIsGenerating
  } = ctx

  // Filter plugin errors from other conversations
  const errorConvId = parsed.conversationId
  if (errorConvId && errorConvId !== currentConversationIdRef.current) {
    currentPhaseHasToolsRef.current = false
    currentRawOutputRef.current = ''
    setIsTyping(false)
    setIsGenerating(false)
    return
  }
  if (!errorConvId && pendingNewConversationRef?.current) {
    currentPhaseHasToolsRef.current = false
    currentRawOutputRef.current = ''
    setIsTyping(false)
    setIsGenerating(false)
    return
  }

  const errorMsg = parsed.message || 'Plugin error'
  if (timeline.streamingEntryIdRef.current) {
    timeline.finalizeStreaming(errorMsg)
  } else {
    timeline.appendEntry({
      conversationId: currentConversationIdRef.current || '',
      type: 'assistant_text',
      content: errorMsg,
      timestamp: Date.now()
    })
  }

  currentPhaseHasToolsRef.current = false
  currentRawOutputRef.current = ''
  setIsTyping(false)
  setIsGenerating(false)
}
