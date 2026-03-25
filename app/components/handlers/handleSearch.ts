import type { HandlerContext, SearchResultsPayload } from './types'

/** search_results — conversation search results */
export function handleSearchResults(parsed: SearchResultsPayload, ctx: HandlerContext): void {
  ctx.onSearchResults?.(parsed.results || [], parsed.requestId || '')
}
