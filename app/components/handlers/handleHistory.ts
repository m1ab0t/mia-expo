import { Animated } from 'react-native'
import { generateId } from '../Utils'
import type { TimelineEntry, TimelineEntryType } from '../TimelineTypes'
import type { HandlerContext, HistoryPayload, RawHistoryMessage } from './types'

/** history — historical conversation messages (with pagination support) */
export function handleHistory(parsed: HistoryPayload, ctx: HandlerContext): void {
  const {
    timeline,
    currentConversationIdRef,
    pendingNewConversationRef,
    onConversationLoaded,
    onHistoryLoaded
  } = ctx

  const incomingConvId: string | null = parsed.conversationId || null
  const currentConvId = currentConversationIdRef.current

  // ── Stale-history guards ──────────────────────────────────────
  // 1. A different non-null conversation is already active
  if (
    currentConvId !== null &&
    incomingConvId !== null &&
    incomingConvId !== currentConvId
  ) {
    return
  }
  // 2. The user pressed new-conversation — drop the first history response
  //    entirely (including the null-ID empty-history acknowledgment).
  //    Without this, the empty-history reply slips past the old ID-only guard
  //    and calls setTimeline([]), wiping any optimistic user message that was
  //    appended between newConversation() and the daemon's reply (e.g. when
  //    dispatching a suggested task).
  //
  //    IMPORTANT: We still update currentConversationIdRef here even though we
  //    drop the history content.  Without this, the ref stays null after the
  //    pending flag is cleared, and a late-arriving streaming message from the
  //    OLD conversation can be "adopted" by the null-ref adoption logic in
  //    useRPCMessageHandler — causing messages to leak across conversations.
  if (pendingNewConversationRef?.current) {
    if (incomingConvId) {
      // The daemon responded with a real conversation ID for the new
      // conversation — adopt it and disarm the pending flag.
      currentConversationIdRef.current = incomingConvId
      timeline.setCurrentConversationId(incomingConvId)
      pendingNewConversationRef.current = false
    }
    // When incomingConvId is null this is the history-reset broadcast
    // from broadcastHistoryReset() — an acknowledgment that the P2P agent
    // cleared state.  Keep pendingNewConversationRef armed so the adoption
    // logic in useRPCMessageHandler can't hijack us back to a still-
    // streaming old conversation.  The flag will be disarmed when the
    // daemon sends history with a real conversation ID (i.e. when the
    // user sends their first message in the new conversation).
    return
  }

  const historyMessages = parsed.messages || []
  timeline.setHasMoreHistory(parsed.hasMore || false)

  if (historyMessages.length > 0) {
    const oldest = historyMessages[0]?.timestamp
    if (oldest) {
      timeline.setOldestTimestamp((prev: number | null) =>
        prev === null ? oldest : Math.min(prev, oldest)
      )
    }

    const converted: TimelineEntry[] = historyMessages
      .filter(
        (m: RawHistoryMessage) =>
          m.type === 'user_message' ||
          m.type === 'assistant_text' ||
          m.type === 'tool_call' ||
          m.type === 'tool_result' ||
          m.type === 'thinking' ||
          m.type === 'route_info' ||
          m.type === 'error'
      )
      .map((m: RawHistoryMessage) => {
        const entry: TimelineEntry = {
          id: m.id || generateId(),
          conversationId: m.conversationId || parsed.conversationId || '',
          type: m.type as TimelineEntryType,
          content: m.content || '',
          timestamp: m.timestamp || Date.now(),
          metadata: m.metadata,
          isHistory: true,
          fadeAnim: new Animated.Value(1),
          slideAnim: new Animated.Value(1)
        }
        return entry
      })
      // Filter empty assistant_text entries
      .filter(
        (e: TimelineEntry) =>
          e.type !== 'assistant_text' || e.content.trim() !== ''
      )

    if (timeline.loadingHistoryRef.current) {
      // Pagination: prepend
      timeline.prependEntries(converted)
    } else {
      // Full reload
      timeline.setTimeline(converted)
      onConversationLoaded?.()
      // Cache timeline and meta for offline viewing
      if (parsed.conversationId) {
        ctx.onCacheTimeline?.(parsed.conversationId, converted)
        ctx.onCacheMeta?.({
          lastSyncTimestamp: Date.now(),
          currentConversationId: parsed.conversationId
        })
      }
    }
  } else if (!timeline.loadingHistoryRef.current) {
    // Empty history (new conversation)
    timeline.setTimeline([])
    onConversationLoaded?.()
  }

  if (parsed.conversationId) {
    timeline.setCurrentConversationId(parsed.conversationId)
    currentConversationIdRef.current = parsed.conversationId
  }

  onHistoryLoaded?.()
  timeline.setLoadingHistory(false)
}
