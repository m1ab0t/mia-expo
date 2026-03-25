/**
 * useSheetSwipeDismiss
 *
 * Adds swipe-down-to-dismiss behaviour to bottom sheets.
 * Returns PanResponder handlers, an Animated translateY value, and a reset
 * function.  Spread `panHandlers` on the drag-zone View (handle + header area)
 * and apply `translateY` as a transform on the sheet Animated.View.
 *
 * The gesture only fires for clearly downward vertical drags (dy > 10,
 * |dy| > |dx|) so it won't steal horizontal swipes or scroll gestures.
 */

import { useRef } from 'react'
import { Animated, PanResponder, type PanResponderInstance } from 'react-native'
import { hapticLight } from '../components/Utils'

/** Distance (px) the sheet must be dragged before it auto-dismisses. */
const DISMISS_THRESHOLD = 80
/** Minimum release velocity (px/ms) to trigger a fling-dismiss. */
const VELOCITY_THRESHOLD = 0.5
/** How far offscreen to animate the sheet before calling onClose. */
const OFFSCREEN_OFFSET = 600

interface SheetSwipeDismiss {
  /** Spread these onto the drag-zone View (`{...panHandlers}`). */
  panHandlers: PanResponderInstance['panHandlers']
  /** Animated value driving the sheet's vertical position. */
  translateY: Animated.Value
  /** Call when the sheet re-opens to reset the position to 0. */
  resetPosition: () => void
}

export function useSheetSwipeDismiss(onClose: () => void): SheetSwipeDismiss {
  // Keep a stable ref so the PanResponder closure always calls the latest
  // onClose without needing to be recreated.
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  const translateY = useRef(new Animated.Value(0)).current

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,

      onMoveShouldSetPanResponder: (_evt, g) =>
        g.dy > 10 && Math.abs(g.dy) > Math.abs(g.dx),

      onPanResponderMove: (_evt, g) => {
        // Only allow downward movement — clamp at 0 so the sheet can't
        // be dragged *up* past its resting position.
        if (g.dy > 0) {
          translateY.setValue(g.dy)
        }
      },

      onPanResponderRelease: (_evt, g) => {
        if (g.dy > DISMISS_THRESHOLD || g.vy > VELOCITY_THRESHOLD) {
          // ── Dismiss ───────────────────────────────────────────────
          hapticLight()
          Animated.timing(translateY, {
            toValue: OFFSCREEN_OFFSET,
            duration: 200,
            useNativeDriver: true
          }).start(() => {
            translateY.setValue(0)
            onCloseRef.current()
          })
        } else {
          // ── Snap back ─────────────────────────────────────────────
          Animated.spring(translateY, {
            toValue: 0,
            damping: 20,
            stiffness: 300,
            mass: 0.8,
            useNativeDriver: true
          }).start()
        }
      },

      onPanResponderTerminate: () => {
        Animated.spring(translateY, {
          toValue: 0,
          useNativeDriver: true
        }).start()
      }
    })
  ).current

  const resetPosition = (): void => {
    translateY.setValue(0)
  }

  return {
    panHandlers: panResponder.panHandlers,
    translateY,
    resetPosition
  }
}
