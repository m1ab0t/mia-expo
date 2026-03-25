/**
 * ContextProgressBar — thin bar showing context window usage.
 *
 * Renders below the AppHeader during generation. Color transitions
 * from green → amber → red as context fills up. Smoothly fades in and
 * collapses out to avoid jarring layout jumps when generation starts/stops.
 *
 * Implemented with react-native-reanimated so all animations run on the
 * UI thread and the bar-fill color interpolates smoothly across thresholds
 * (no hard snap from green → amber → red when percent crosses 60 or 80).
 */

import React, { useEffect, useState } from 'react'
import { View, Text, StyleSheet } from 'react-native'
import Reanimated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  interpolate,
  interpolateColor,
  Easing
} from 'react-native-reanimated'
import { C, MonoFont } from './Colors'
import type { TokenUsageInfo } from '../hooks/useUIState'

interface Props {
  tokenUsage: TokenUsageInfo | null
}

/** Full rendered height of the bar (paddingBottom + bar height + gap). */
const BAR_HEIGHT = 20

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}k`
  return String(n)
}

const AnimatedView = Reanimated.createAnimatedComponent(View)

export function ContextProgressBar({ tokenUsage }: Props) {
  // Tracks 0–100 percent, animated with withTiming so width glides smoothly.
  const percentAnim = useSharedValue(0)
  // 0 = hidden, 1 = visible — drives both opacity and height clamp.
  const presenceAnim = useSharedValue(0)
  // Keep the last valid tokenUsage so we can render during fade-out.
  const [snapshot, setSnapshot] = useState<TokenUsageInfo | null>(null)

  const isVisible = !!tokenUsage && tokenUsage.maxTokens > 0

  // Animate percent (drives both width and color).
  useEffect(() => {
    const target = tokenUsage ? Math.min(tokenUsage.percentUsed, 100) : 0
    percentAnim.value = withTiming(target, {
      duration: 300,
      easing: Easing.out(Easing.cubic)
    })
  }, [tokenUsage?.percentUsed])

  // Animate entrance / exit (opacity + height).
  useEffect(() => {
    if (isVisible) {
      setSnapshot(tokenUsage)
      presenceAnim.value = withTiming(1, { duration: 220 })
    } else {
      presenceAnim.value = withTiming(0, { duration: 180 })
      // Clear snapshot after animation completes (~180 ms).
      const t = setTimeout(() => setSnapshot(null), 200)
      return () => clearTimeout(t)
    }
  }, [isVisible])

  // Update snapshot whenever tokenUsage changes while visible.
  useEffect(() => {
    if (isVisible && tokenUsage) setSnapshot(tokenUsage)
  }, [tokenUsage, isVisible])

  // Outer container — fades in/out and clamps height to zero when hidden
  // so it doesn't leave a blank gap in the layout.
  const containerStyle = useAnimatedStyle(() => ({
    opacity: presenceAnim.value,
    maxHeight: interpolate(presenceAnim.value, [0, 1], [0, BAR_HEIGHT]),
    overflow: 'hidden'
  }))

  // Bar fill — width glides and color interpolates smoothly across thresholds
  // instead of snapping from green → amber → red on a hard boundary.
  const fillStyle = useAnimatedStyle(() => ({
    width: `${percentAnim.value}%` as `${number}%`,
    backgroundColor: interpolateColor(
      percentAnim.value,
      [0, 59, 60, 79, 80, 100],
      [C.statusSuccess, C.statusSuccess, C.warning, C.warning, C.error, C.error]
    )
  }))

  if (!snapshot) return null

  const percent = Math.min(snapshot.percentUsed, 100)

  return (
    <AnimatedView style={[styles.container, containerStyle]}>
      <View style={styles.barTrack}>
        <Reanimated.View style={[styles.barFill, fillStyle]} />
      </View>
      <Text
        style={[
          styles.label,
          percent >= 80
            ? styles.labelError
            : percent >= 60
              ? styles.labelWarning
              : styles.labelSuccess
        ]}
      >
        {percent.toFixed(0)}% · {formatTokens(snapshot.currentTokens)}/
        {formatTokens(snapshot.maxTokens)}
      </Text>
    </AnimatedView>
  )
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingBottom: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  barTrack: {
    flex: 1,
    height: 3,
    backgroundColor: C.surfaceLight,
    borderRadius: 1.5,
    overflow: 'hidden'
  },
  barFill: {
    height: '100%',
    borderRadius: 1.5
  },
  label: {
    fontSize: 10,
    fontFamily: MonoFont,
    opacity: 0.8
  },
  labelSuccess: {
    color: C.statusSuccess
  },
  labelWarning: {
    color: C.warning
  },
  labelError: {
    color: C.error
  }
})
