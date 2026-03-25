/**
 * useChevronAnimation
 *
 * Encapsulates the repeated pattern of animating a chevron icon between
 * collapsed (0°) and expanded (180°) states using a Reanimated shared value.
 * Used by CompactToolExecution, ToolExecutionGroup, and GroupedToolItem.
 */

import { useEffect } from 'react'
import {
  useSharedValue,
  useAnimatedStyle,
  withSpring
} from 'react-native-reanimated'

const SPRING_CONFIG = { damping: 14, stiffness: 180 }

export function useChevronAnimation(expanded: boolean): {
  chevronStyle: ReturnType<typeof useAnimatedStyle>
} {
  const chevronProgress = useSharedValue(expanded ? 1 : 0)

  useEffect(() => {
    chevronProgress.value = withSpring(expanded ? 1 : 0, SPRING_CONFIG)
  }, [expanded, chevronProgress])

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${chevronProgress.value * 180}deg` }]
  }))

  return { chevronStyle }
}
