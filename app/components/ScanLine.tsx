import React, { useRef, useEffect, type FC } from 'react'
import { Animated, Easing, StyleSheet } from 'react-native'
import { C } from './Colors'

// ─── Scan Line ───────────────────────────────────────────────────────
export const ScanLine: FC = () => {
  const pos = useRef(new Animated.Value(0)).current

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pos, {
          toValue: 1,
          duration: 3000,
          useNativeDriver: true,
          easing: Easing.inOut(Easing.sin)
        }),
        Animated.timing(pos, {
          toValue: 0,
          duration: 3000,
          useNativeDriver: true,
          easing: Easing.inOut(Easing.sin)
        })
      ])
    )
    animation.start()
    return (): void => animation.stop()
  }, [pos])

  return (
    <Animated.View
      style={[
        styles.scanLine,
        {
          transform: [
            {
              translateY: pos.interpolate({
                inputRange: [0, 1],
                outputRange: [-2, 70]
              })
            }
          ],
          opacity: pos.interpolate({
            inputRange: [0, 0.5, 1],
            outputRange: [0.3, 0.8, 0.3]
          })
        }
      ]}
    />
  )
}

const styles = StyleSheet.create({
  scanLine: {
    position: 'absolute',
    left: 4,
    right: 4,
    height: 2,
    backgroundColor: C.accent,
    borderRadius: 1,
    shadowColor: C.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 6
  }
})
