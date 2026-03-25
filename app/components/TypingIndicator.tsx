import React, { useEffect, type FC } from 'react'
import { View, Text, StyleSheet } from 'react-native'
import Reanimated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  withSequence,
  withDelay,
  withSpring,
  cancelAnimation,
  interpolate,
  Easing
} from 'react-native-reanimated'
import { C, Dim, BorderRadius, Spacing, FontSize, FontWeight } from './Colors'

type TypingIndicatorProps = {
  currentTool?: string
  currentToolCommand?: string
  completedTools?: number
  routeInfo?: { route: 'coding' | 'general'; reason?: string } | null
}

// ─── Constants ───────────────────────────────────────────────────────
const ANIMATION_DURATION = {
  FADE_IN: 300,
  DOT_PULSE: 400,
  TOOL_FADE_OUT: 120,
  TOOL_FADE_IN: 200,
  TOOL_INITIAL: 250
} as const

const DOT_DELAYS = [0, 200, 400] as const

// ─── Single animated dot ─────────────────────────────────────────────

const AnimatedDot: FC<{ delay: number }> = ({ delay }) => {
  const progress = useSharedValue(0)

  useEffect(() => {
    // Each dot loops: wait `delay` → pulse up → pulse down → wait (600 - delay)
    // Total iteration = 1400 ms, staggered so dots chase each other.
    progress.value = withRepeat(
      withSequence(
        withDelay(
          delay,
          withTiming(1, {
            duration: ANIMATION_DURATION.DOT_PULSE,
            easing: Easing.inOut(Easing.ease)
          })
        ),
        withTiming(0, {
          duration: ANIMATION_DURATION.DOT_PULSE,
          easing: Easing.inOut(Easing.ease)
        }),
        // Idle pause so all three dots stay in phase across repetitions.
        // withDelay wrapping a zero-duration timing acts as a clean hold.
        withDelay(600 - delay, withTiming(0, { duration: 0 }))
      ),
      -1 // infinite
    )
    return () => {
      cancelAnimation(progress)
    }
  }, [])

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [0.25, 0.9]),
    transform: [
      { translateY: interpolate(progress.value, [0, 1], [0, -4]) },
      { scale: interpolate(progress.value, [0, 1], [0.85, 1.1]) }
    ]
  }))

  return <Reanimated.View style={[styles.typingDot, animatedStyle]} />
}

// ─── Typing Indicator ────────────────────────────────────────────────
export const TypingIndicator: FC<TypingIndicatorProps> = ({
  currentTool,
  currentToolCommand,
  completedTools = 0,
  routeInfo
}) => {
  const containerOpacity = useSharedValue(0)
  const toolFade = useSharedValue(0)
  const toolSlide = useSharedValue(4)

  // Fade the whole indicator in on mount
  useEffect(() => {
    containerOpacity.value = withTiming(1, {
      duration: ANIMATION_DURATION.FADE_IN
    })
  }, [])

  // Animate tool label on changes
  useEffect(() => {
    const hasInfo = currentTool || completedTools > 0
    if (!hasInfo) {
      toolFade.value = 0
      toolSlide.value = 4
      return
    }

    if (toolFade.value > 0.5) {
      // Already visible — cross-fade to new content
      toolFade.value = withSequence(
        withTiming(0, { duration: ANIMATION_DURATION.TOOL_FADE_OUT }),
        withTiming(1, {
          duration: ANIMATION_DURATION.TOOL_FADE_IN,
          easing: Easing.out(Easing.ease)
        })
      )
      toolSlide.value = withSequence(
        withTiming(-3, { duration: ANIMATION_DURATION.TOOL_FADE_OUT }),
        withSpring(0, { damping: 14, stiffness: 220 })
      )
    } else {
      // First appearance — slide up into view
      toolFade.value = withTiming(1, {
        duration: ANIMATION_DURATION.TOOL_INITIAL,
        easing: Easing.out(Easing.ease)
      })
      toolSlide.value = withTiming(0, {
        duration: ANIMATION_DURATION.TOOL_INITIAL,
        easing: Easing.out(Easing.ease)
      })
    }
  }, [currentTool, completedTools])

  const containerStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.value
  }))

  const toolStyle = useAnimatedStyle(() => ({
    opacity: toolFade.value,
    transform: [{ translateY: toolSlide.value }]
  }))

  const hasToolInfo = currentTool || completedTools > 0

  // Build accessibility label
  let accessibilityLabel = 'Mia is typing'
  if (routeInfo?.route === 'coding' && !hasToolInfo) {
    accessibilityLabel = 'Claude Code is processing your request'
  } else if (currentTool) {
    accessibilityLabel = `Running tool: ${currentTool}`
    if (currentToolCommand) {
      accessibilityLabel += `, ${currentToolCommand}`
    }
  } else if (completedTools > 0) {
    accessibilityLabel = `${completedTools} tool${completedTools !== 1 ? 's' : ''} completed`
  }

  return (
    <Reanimated.View
      style={[styles.typingContainer, containerStyle]}
      accessible={true}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole='progressbar'
      accessibilityLiveRegion='polite'
    >
      <View style={styles.dotsRow} accessible={false}>
        <AnimatedDot delay={DOT_DELAYS[0]} />
        <AnimatedDot delay={DOT_DELAYS[1]} />
        <AnimatedDot delay={DOT_DELAYS[2]} />
      </View>
      {routeInfo?.route === 'coding' && !hasToolInfo && (
        <View style={styles.routeBadge}>
          <View style={styles.routeDot} />
          <Text style={styles.routeText}>Claude Code</Text>
        </View>
      )}
      {hasToolInfo && (
        <Reanimated.View style={[styles.toolStatus, toolStyle]}>
          {currentTool && (
            <Text style={styles.toolStatusText} numberOfLines={1}>
              {currentTool}
              {currentToolCommand && (
                <Text style={styles.toolCommandText}>
                  {' '}
                  ({currentToolCommand})
                </Text>
              )}
            </Text>
          )}
          {completedTools > 0 && (
            <Text style={styles.toolCountText}>
              {currentTool ? ' ·' : ''} {completedTools} tool
              {completedTools !== 1 ? 's' : ''} run
            </Text>
          )}
        </Reanimated.View>
      )}
    </Reanimated.View>
  )
}

const styles = StyleSheet.create({
  typingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    marginVertical: 4,
    paddingHorizontal: Spacing.lg,
    gap: 8
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 4
  },
  typingDot: {
    width: Dim.dotSize,
    height: Dim.dotSize,
    borderRadius: Dim.dotSize / 2,
    backgroundColor: C.accent
  },
  toolStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4
  },
  toolStatusText: {
    fontSize: FontSize.base,
    color: C.statusRunning,
    fontWeight: FontWeight.medium,
    maxWidth: 200,
    letterSpacing: 0.2
  },
  toolCommandText: {
    fontSize: FontSize.base,
    color: C.textMuted,
    fontWeight: FontWeight.regular,
    letterSpacing: 0.2
  },
  toolCountText: {
    fontSize: FontSize.base,
    color: C.textMuted,
    letterSpacing: 0.2
  },
  routeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: C.surfaceLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: C.border
  },
  routeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: C.accent
  },
  routeText: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.medium,
    color: C.accent,
    letterSpacing: 0.2
  }
})
