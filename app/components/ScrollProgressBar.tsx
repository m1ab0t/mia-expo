/**
 * ScrollProgressBar
 *
 * A thin vertical progress indicator rendered on the right edge of the chat
 * scroll view.  Shows the user's current scroll position within the
 * conversation, providing spatial orientation in long coding sessions.
 *
 * Visibility rules:
 *   - Hidden when the conversation is too short to scroll (content ≤ viewport)
 *   - Fades in when scrolling begins
 *   - Fades out after ~1.2 s of inactivity
 *
 * The thumb height is proportional to (viewport / contentHeight), clamped to a
 * min/max so it never becomes invisibly thin or takes up the whole track.
 */

import React, { useEffect, useRef, useCallback } from 'react'
import { View, StyleSheet, Animated, Easing } from 'react-native'
import { C } from './Colors'

// ── Constants ──────────────────────────────────────────────────────────

/** Width of the track + thumb (px). */
const BAR_WIDTH = 3

/** Minimum thumb height so it's always tappable / visible. */
const MIN_THUMB_HEIGHT = 24

/** Maximum thumb height — keeps the thumb meaningful for short content. */
const MAX_THUMB_HEIGHT = 120

/** Vertical inset from the edges of the track container. */
const VERTICAL_INSET = 4

/** How long the bar stays visible after the last scroll event. */
const FADE_DELAY_MS = 1200

/** Duration of the fade-in animation. */
const FADE_IN_MS = 150

/** Duration of the fade-out animation. */
const FADE_OUT_MS = 400

// ── Types ──────────────────────────────────────────────────────────────

export interface ScrollMetrics {
  /** Current vertical scroll offset (contentOffset.y). */
  offsetY: number
  /** Total height of the scrollable content. */
  contentHeight: number
  /** Height of the visible viewport (layoutMeasurement.height). */
  viewportHeight: number
}

interface ScrollProgressBarProps {
  /** Current scroll metrics — updated every frame via onScroll. */
  metrics: ScrollMetrics
  /** Height of the track container — typically the chat view height. */
  trackHeight: number
  /** Whether reduce-motion is enabled — skips fade animations. */
  reduceMotion?: boolean
}

// ── Component ──────────────────────────────────────────────────────────

export const ScrollProgressBar = React.memo(function ScrollProgressBar({
  metrics,
  trackHeight,
  reduceMotion = false
}: ScrollProgressBarProps): React.JSX.Element | null {
  const opacity = useRef(new Animated.Value(0)).current
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const wasVisibleRef = useRef(false)

  const { offsetY, contentHeight, viewportHeight } = metrics

  // Is the content scrollable at all?
  const scrollableHeight = contentHeight - viewportHeight
  const isScrollable = scrollableHeight > 1

  // Usable track height after vertical insets
  const usableTrackHeight = Math.max(0, trackHeight - VERTICAL_INSET * 2)

  // Thumb sizing: proportional to viewport/content ratio, clamped
  const thumbRatio = isScrollable
    ? Math.min(1, viewportHeight / contentHeight)
    : 1
  const thumbHeight = Math.max(
    MIN_THUMB_HEIGHT,
    Math.min(MAX_THUMB_HEIGHT, usableTrackHeight * thumbRatio)
  )

  // Thumb position: maps offset to track range
  const scrollProgress = isScrollable
    ? Math.max(0, Math.min(1, offsetY / scrollableHeight))
    : 0
  const maxThumbOffset = usableTrackHeight - thumbHeight
  const thumbTop = VERTICAL_INSET + scrollProgress * maxThumbOffset

  // ── Fade logic ─────────────────────────────────────────────────────

  const scheduleFadeOut = useCallback((): void => {
    if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current)
    fadeTimerRef.current = setTimeout(() => {
      if (reduceMotion) {
        opacity.setValue(0)
      } else {
        Animated.timing(opacity, {
          toValue: 0,
          duration: FADE_OUT_MS,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true
        }).start()
      }
      wasVisibleRef.current = false
    }, FADE_DELAY_MS)
  }, [opacity, reduceMotion])

  // Show on scroll, schedule hide
  useEffect(() => {
    if (!isScrollable) {
      // Not scrollable — ensure hidden
      if (wasVisibleRef.current) {
        opacity.setValue(0)
        wasVisibleRef.current = false
      }
      if (fadeTimerRef.current) {
        clearTimeout(fadeTimerRef.current)
        fadeTimerRef.current = null
      }
      return
    }

    // Fade in
    if (!wasVisibleRef.current) {
      wasVisibleRef.current = true
      if (reduceMotion) {
        opacity.setValue(1)
      } else {
        Animated.timing(opacity, {
          toValue: 1,
          duration: FADE_IN_MS,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true
        }).start()
      }
    }

    scheduleFadeOut()
  }, [offsetY, isScrollable, opacity, reduceMotion, scheduleFadeOut])

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current)
    }
  }, [])

  // Don't render anything if content isn't scrollable or track is too small
  if (!isScrollable || usableTrackHeight < MIN_THUMB_HEIGHT) return null

  return (
    <Animated.View
      style={[styles.container, { height: trackHeight, opacity }]}
      pointerEvents='none'
      accessibilityElementsHidden
      importantForAccessibility='no-hide-descendants'
    >
      {/* Track background */}
      <View style={styles.track} />

      {/* Thumb */}
      <View
        style={[
          styles.thumb,
          {
            height: thumbHeight,
            top: thumbTop
          }
        ]}
      />
    </Animated.View>
  )
})

// ── Styles ─────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    right: 2,
    top: 0,
    width: BAR_WIDTH + 4, // extra padding for touch target
    alignItems: 'flex-end',
    zIndex: 5
  },
  track: {
    position: 'absolute',
    top: VERTICAL_INSET,
    bottom: VERTICAL_INSET,
    right: 0,
    width: BAR_WIDTH,
    borderRadius: BAR_WIDTH / 2,
    backgroundColor: C.border,
    opacity: 0.3
  },
  thumb: {
    position: 'absolute',
    right: 0,
    width: BAR_WIDTH,
    borderRadius: BAR_WIDTH / 2,
    backgroundColor: C.accent,
    opacity: 0.6
  }
})
