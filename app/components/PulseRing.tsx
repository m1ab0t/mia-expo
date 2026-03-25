import React, { useRef, useEffect, type FC } from 'react'
import { Animated, Easing, StyleSheet } from 'react-native'
import { C } from './Colors'

const PULSE_DURATION = 2000
const PULSE_SCALE_MIN = 1
const PULSE_SCALE_MAX = 2.5
const PULSE_OPACITY_START = 0.6
const PULSE_OPACITY_END = 0

// ─── Connection Pulse Ring ───────────────────────────────────────────
export const PulseRing: FC<{ active: boolean }> = ({ active }) => {
  const ring = useRef(new Animated.Value(0)).current

  useEffect(() => {
    if (!active) return

    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(ring, {
          toValue: 1,
          duration: PULSE_DURATION,
          useNativeDriver: true,
          easing: Easing.out(Easing.ease)
        }),
        Animated.timing(ring, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true
        })
      ])
    )
    animation.start()

    return (): void => animation.stop()
  }, [active, ring])

  if (!active) return null

  return (
    <Animated.View
      style={[
        styles.pulseRing,
        {
          opacity: ring.interpolate({
            inputRange: [0, 1],
            outputRange: [PULSE_OPACITY_START, PULSE_OPACITY_END]
          }),
          transform: [
            {
              scale: ring.interpolate({
                inputRange: [0, 1],
                outputRange: [PULSE_SCALE_MIN, PULSE_SCALE_MAX]
              })
            }
          ]
        }
      ]}
    />
  )
}

const styles = StyleSheet.create({
  pulseRing: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: C.accent
  }
})
