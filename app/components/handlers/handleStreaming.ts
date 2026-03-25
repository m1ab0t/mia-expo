import { maybeNotify } from '../Notifications'
import type { HandlerContext, RawTokenPayload, ChatMessagePayload } from './types'

/** raw_token — streaming text tokens from the assistant */
export function handleRawToken(parsed: RawTokenPayload, ctx: HandlerContext): void {
  const {
    timeline,
    currentRawOutputRef,
    currentPhaseHasToolsRef,
    currentConversationIdRef,
    reduceMotionRef,
    setIsTyping
  } = ctx

  currentRawOutputRef.current += parsed.token

  // If tools ran since the last text, split into a new message
  if (currentPhaseHasToolsRef.current && timeline.streamingEntryIdRef.current) {
    timeline.finalizeStreaming()
    currentPhaseHasToolsRef.current = false
    currentRawOutputRef.current = parsed.token
  }

  // Start or update streaming
  if (!timeline.streamingEntryIdRef.current) {
    timeline.startStreaming(
      currentConversationIdRef.current || '',
      reduceMotionRef.current
    )
    setIsTyping(false)
  }
  timeline.updateStreaming(currentRawOutputRef.current)
}

/** chat_message — direct chat messages from assistant */
export function handleChatMessage(parsed: ChatMessagePayload, ctx: HandlerContext): void {
  const {
    timeline,
    currentRawOutputRef,
    currentPhaseHasToolsRef,
    currentConversationIdRef,
    reduceMotionRef,
    setIsTyping
  } = ctx

  const text = parsed.text || parsed.content || ''
  if (!text) return

  if (currentPhaseHasToolsRef.current && timeline.streamingEntryIdRef.current) {
    timeline.finalizeStreaming()
    currentPhaseHasToolsRef.current = false
  }
  currentRawOutputRef.current += text
  if (!timeline.streamingEntryIdRef.current) {
    timeline.startStreaming(
      currentConversationIdRef.current || '',
      reduceMotionRef.current
    )
    setIsTyping(false)
  }
  timeline.updateStreaming(currentRawOutputRef.current)
  maybeNotify('chat_message', text)
}
