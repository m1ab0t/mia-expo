import { maybeNotify } from '../Notifications'
import type { HandlerContext, ResponsePayload } from './types'

/** response — complete response messages */
export function handleResponse(parsed: ResponsePayload, ctx: HandlerContext): void {
  const {
    timeline,
    currentConversationIdRef,
    currentRawOutputRef,
    currentPhaseHasToolsRef,
    pendingNewConversationRef,
    setIsTyping,
    setIsGenerating
  } = ctx

  // Filter responses that belong to a different conversation
  const responseConvId = parsed.conversationId
  if (responseConvId && responseConvId !== currentConversationIdRef.current) {
    currentPhaseHasToolsRef.current = false
    currentRawOutputRef.current = ''
    setIsTyping(false)
    setIsGenerating(false)
    return
  }
  // Drop unattributed responses during a pending new-conversation
  if (!responseConvId && pendingNewConversationRef?.current) {
    currentPhaseHasToolsRef.current = false
    currentRawOutputRef.current = ''
    setIsTyping(false)
    setIsGenerating(false)
    return
  }

  const fullResponse = parsed.message || ''
  const content = currentRawOutputRef.current.trim() || fullResponse

  if (timeline.streamingEntryIdRef.current) {
    if (content) {
      timeline.finalizeStreaming(content)
    } else {
      timeline.finalizeStreaming()
    }
  } else if (content) {
    timeline.appendEntry({
      conversationId: currentConversationIdRef.current || '',
      type: 'assistant_text',
      content,
      timestamp: Date.now()
    })
  }

  if (fullResponse) {
    maybeNotify('response', fullResponse)
  }

  currentPhaseHasToolsRef.current = false
  currentRawOutputRef.current = ''
  setIsTyping(false)
  setIsGenerating(false)
}
