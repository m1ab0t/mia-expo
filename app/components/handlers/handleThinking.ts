import type { HandlerContext, ThinkingPayload } from './types'

/** thinking — AI reasoning/thinking blocks */
export function handleThinking(parsed: ThinkingPayload, ctx: HandlerContext): void {
  ctx.timeline.appendEntry({
    conversationId: ctx.currentConversationIdRef.current || '',
    type: 'thinking',
    content: parsed.content || parsed.message || '',
    timestamp: Date.now()
  })
}
