import type {
  HandlerContext,
  SuggestionsPayload,
  SuggestionsFullPayload,
  DailyGreetingPayload
} from './types'

/** suggestions_generating — suggestion generation in progress */
export function handleSuggestionsGenerating(
  _parsed: Record<string, unknown>,
  ctx: HandlerContext
): void {
  ctx.setIsGeneratingSuggestions?.(true)
}

/** suggestions — AI-generated suggestions with optional greetings */
export function handleSuggestions(parsed: SuggestionsPayload, ctx: HandlerContext): void {
  ctx.setSuggestions?.(parsed.suggestions || [])
  ctx.setIsGeneratingSuggestions?.(false)

  // Greetings are batched alongside suggestions (optional field)
  if (Array.isArray(parsed.greetings) && parsed.greetings.length > 0) {
    ctx.setGreetings?.(
      parsed.greetings.filter(
        (g): g is string => typeof g === 'string' && g.length > 0
      )
    )
  }
}

/** suggestions_full — full store with active, dismissed, and completed */
export function handleSuggestionsFull(parsed: SuggestionsFullPayload, ctx: HandlerContext): void {
  ctx.onSuggestionsFull?.({
    active: parsed.active || [],
    dismissed: parsed.dismissed || [],
    completed: parsed.completed || []
  })
}

/** daily_greeting — daily greeting message */
export function handleDailyGreeting(parsed: DailyGreetingPayload, ctx: HandlerContext): void {
  if (parsed.message && typeof parsed.message === 'string') {
    ctx.setDailyGreeting?.(parsed.message)
  }
}
