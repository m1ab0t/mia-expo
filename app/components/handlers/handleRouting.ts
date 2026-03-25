import type {
  HandlerContext,
  RouteInfoPayload,
  TokenUsagePayload,
  DispatchCostPayload
} from './types'

/** route_info — routing information (coding vs general routes) */
export function handleRouteInfo(parsed: RouteInfoPayload, ctx: HandlerContext): void {
  const {
    timeline,
    currentConversationIdRef,
    pendingNewConversationRef,
    setRouteInfo
  } = ctx

  // Filter route_info for other conversations
  const routeConvId = parsed.conversationId
  if (routeConvId && routeConvId !== currentConversationIdRef.current) return
  if (!routeConvId && pendingNewConversationRef?.current) return

  setRouteInfo({
    route: parsed.route || 'general',
    reason: parsed.reason
  })
  timeline.appendEntry({
    conversationId: currentConversationIdRef.current || '',
    type: 'route_info',
    content: parsed.route || 'general',
    timestamp: Date.now(),
    metadata: JSON.stringify({
      route: parsed.route || 'general',
      reason: parsed.reason
    })
  })
}

/** token_usage — context window usage sent during generation */
export function handleTokenUsage(parsed: TokenUsagePayload, ctx: HandlerContext): void {
  ctx.setTokenUsage?.({
    currentTokens: parsed.currentTokens ?? 0,
    maxTokens: parsed.maxTokens ?? 0,
    percentUsed: parsed.percentUsed ?? 0,
    model: parsed.model
  })
}

/** dispatch_cost — per-dispatch token and cost breakdown */
export function handleDispatchCost(parsed: DispatchCostPayload, ctx: HandlerContext): void {
  const inputTokens = parsed.inputTokens ?? 0
  const outputTokens = parsed.outputTokens ?? 0
  const cachedTokens = parsed.cachedTokens ?? 0
  const estimatedCostUsd = parsed.estimatedCostUsd ?? 0

  ctx.setSessionCost?.((prev) => ({
    totalInputTokens: prev.totalInputTokens + inputTokens,
    totalOutputTokens: prev.totalOutputTokens + outputTokens,
    totalCachedTokens: prev.totalCachedTokens + cachedTokens,
    totalEstimatedCostUsd: prev.totalEstimatedCostUsd + estimatedCostUsd,
    dispatchCount: prev.dispatchCount + 1
  }))
}
