import type { HandlerContext, ConversationsPayload } from './types'

/** conversations — list of available conversations */
export function handleConversations(parsed: ConversationsPayload, ctx: HandlerContext): void {
  const {
    timeline,
    currentConversationIdRef,
    pendingNewConversationRef,
    restoringPreviousConversationRef,
    setConversations,
    setIsLoadingConversation
  } = ctx

  const convList = parsed.conversations || []
  setConversations(convList)
  ctx.onCacheConversations?.(convList)

  // Auto-select the conversation when: no active conversation AND no pending
  // new-conversation request.
  if (
    parsed.currentConversationId &&
    !currentConversationIdRef.current &&
    !pendingNewConversationRef?.current
  ) {
    // Only show skeleton when restoring a previous session (reconnect/init),
    // not when the user just pressed New Chat or started a suggestion task.
    if (restoringPreviousConversationRef?.current) {
      setIsLoadingConversation?.(true)
      restoringPreviousConversationRef.current = false
    }
    timeline.setCurrentConversationId(parsed.currentConversationId)
    currentConversationIdRef.current = parsed.currentConversationId
  }
}
