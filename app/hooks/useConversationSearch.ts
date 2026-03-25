import { useState, useCallback, useRef } from 'react'
import RPC from 'bare-rpc'
import { RPC_MESSAGE } from '../../rpc-commands.mjs'
import { generateId } from '../components'
import type { ConversationSearchResult } from '../components'

export interface UseConversationSearchReturn {
  searchResults: ConversationSearchResult[]
  handleSearch: (query: string) => void
  handleSearchResults: (
    results: ConversationSearchResult[],
    requestId: string
  ) => void
  clearSearchResults: () => void
}

export function useConversationSearch(
  workletRPC: RPC | null
): UseConversationSearchReturn {
  const [searchResults, setSearchResults] = useState<ConversationSearchResult[]>(
    []
  )
  const pendingSearchRequestIdRef = useRef<string | null>(null)

  const handleSearch = useCallback(
    (query: string): void => {
      if (!workletRPC) return
      if (!query.trim()) {
        setSearchResults([])
        return
      }
      const requestId = generateId()
      pendingSearchRequestIdRef.current = requestId
      const req = workletRPC.request(RPC_MESSAGE)
      req.send(
        JSON.stringify({
          type: 'search_request',
          query: query.trim(),
          requestId
        })
      )
    },
    [workletRPC]
  )

  const handleSearchResults = useCallback(
    (results: ConversationSearchResult[], requestId: string): void => {
      if (requestId !== pendingSearchRequestIdRef.current) return
      setSearchResults(results)
    },
    []
  )

  // Stable callback — inline `() => setSearchResults([])` recreates on every
  // render and causes ConversationSearchPanel's useEffect([visible, onClearSearch])
  // to re-fire, creating a ~340ms render loop via its CLOSE_DURATION_MS timeout.
  const clearSearchResults = useCallback(() => setSearchResults([]), [])

  return { searchResults, handleSearch, handleSearchResults, clearSearchResults }
}
