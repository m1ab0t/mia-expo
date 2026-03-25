/**
 * useAppAnimations
 *
 * Owns the entrance + scroll-button Animated values and their
 * driving effects, keeping animation setup out of the main component.
 */

import { useRef, useEffect } from 'react'
import { Animated, Easing } from 'react-native'
import { useSharedValue, withTiming } from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'

export interface UseAppAnimationsReturn {
  connectFade: Animated.Value
  headerSlide: Animated.Value
  scrollButtonScale: SharedValue<number>
}

export function useAppAnimations(
  showScrollToBottom: boolean
): UseAppAnimationsReturn {
  // connectFade is kept at 1 — the ConnectScreen wrapper uses a Reanimated
  // FadeIn entering animation instead, so the entrance no longer depends on
  // an 800ms legacy animation that could leave the screen black on launch.
  const connectFade = useRef(new Animated.Value(1)).current
  const headerSlide = useRef(new Animated.Value(-20)).current
  const scrollButtonScale = useSharedValue(0)

  // Header entrance animation — runs once on mount
  useEffect(() => {
    Animated.timing(headerSlide, {
      toValue: 0,
      duration: 600,
      useNativeDriver: true,
      easing: Easing.out(Easing.back(1.2))
    }).start()
  }, [headerSlide])

  // Scroll-to-bottom button fade animation
  useEffect(() => {
    scrollButtonScale.value = withTiming(showScrollToBottom ? 1 : 0, {
      duration: 150
    })
  }, [showScrollToBottom, scrollButtonScale])

  return { connectFade, headerSlide, scrollButtonScale }
}
