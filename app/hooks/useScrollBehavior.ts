import { useCallback, useEffect, useRef } from 'react'
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native'
import type { TimelineEntry } from '../components/TimelineTypes'
import { hapticLight } from '../components/Utils'

interface UseScrollBehaviorParams {
  timeline: TimelineEntry[]
  isNearBottomRef: React.MutableRefObject<boolean>
  scrollViewRef: React.RefObject<ScrollView | null>
  setShowScrollToBottom: (v: boolean) => void
  setNewMessageCount: React.Dispatch<React.SetStateAction<number>>
}

interface UseScrollBehaviorResult {
  handleScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void
  scrollToBottom: () => void
}

/**
 * Encapsulates scroll position tracking, new-message counting, and
 * scroll-to-bottom behaviour for the main conversation view.
 *
 * - Watches the timeline and counts new assistant/user messages that arrive
 *   while the user is scrolled away from the bottom.
 * - Provides `handleScroll` (attach to ScrollView onScroll) and
 *   `scrollToBottom` (attach to the scroll-to-bottom FAB).
 */
export function useScrollBehavior({
  timeline,
  isNearBottomRef,
  scrollViewRef,
  setShowScrollToBottom,
  setNewMessageCount
}: UseScrollBehaviorParams): UseScrollBehaviorResult {
  // Tracks the id of the last timeline entry so we can detect appends
  // (new messages at the bottom) vs prepends (history at the top).
  const prevLastEntryIdRef = useRef<string | null>(null)

  useEffect(() => {
    const len = timeline.length
    if (len === 0) {
      prevLastEntryIdRef.current = null
      setNewMessageCount(0)
      return
    }

    const lastId = timeline[len - 1].id

    // Only count when something new was appended at the end
    if (
      lastId !== prevLastEntryIdRef.current &&
      prevLastEntryIdRef.current !== null
    ) {
      if (!isNearBottomRef.current) {
        // Find where the previous last entry sits in the new array
        const prevIdx = timeline.findIndex(
          (e) => e.id === prevLastEntryIdRef.current
        )
        if (prevIdx >= 0) {
          const appended = timeline.slice(prevIdx + 1)
          const contentCount = appended.filter(
            (e) => e.type === 'assistant_text' || e.type === 'user_message'
          ).length
          if (contentCount > 0) {
            setNewMessageCount((c) => c + contentCount)
          }
        }
      }
    }

    prevLastEntryIdRef.current = lastId
  }, [timeline, isNearBottomRef, setNewMessageCount])

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { layoutMeasurement, contentOffset, contentSize } =
        event.nativeEvent
      const distanceFromBottom =
        contentSize.height - layoutMeasurement.height - contentOffset.y
      const nearBottom = distanceFromBottom <= 200
      isNearBottomRef.current = nearBottom
      setShowScrollToBottom(!nearBottom)
      // Reset new-message count when user scrolls back to the bottom
      if (nearBottom) {
        setNewMessageCount(0)
      }
    },
    [isNearBottomRef, setShowScrollToBottom, setNewMessageCount]
  )

  const scrollToBottom = useCallback(() => {
    hapticLight()
    isNearBottomRef.current = true
    setNewMessageCount(0)
    scrollViewRef.current?.scrollToEnd({ animated: true })
  }, [isNearBottomRef, scrollViewRef, setNewMessageCount])

  return { handleScroll, scrollToBottom }
}
