import React, { useEffect } from 'react'
import { View, StyleSheet, Dimensions } from 'react-native'
import Reanimated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  withDelay
} from 'react-native-reanimated'
import { C, BorderRadius, Spacing, Dim } from './Colors'

const { width: SCREEN_WIDTH } = Dimensions.get('window')
const MAX_BUBBLE_WIDTH = SCREEN_WIDTH * 0.78

/**
 * Line configuration for a single skeleton bubble.
 * Each entry is a width percentage (0–1) of the bubble interior.
 */
type LineConfig = number[]

interface SkeletonBubbleProps {
  /** Stagger delay in ms — offsets the pulse to create a cascade. */
  delay?: number
  /** Line widths as fractions of bubble width. */
  lines?: LineConfig
}

// ── Shared animation factory ────────────────────────────────────────
function usePulse(delay: number) {
  const opacity = useSharedValue(0.15)

  useEffect(() => {
    opacity.value = withDelay(
      delay,
      withRepeat(withTiming(0.45, { duration: 900 }), -1, true)
    )
  }, [opacity, delay])

  return useAnimatedStyle(() => ({ opacity: opacity.value }))
}

// ── Single skeleton bubble ──────────────────────────────────────────
function SkeletonBubble({
  delay = 0,
  lines = [0.85, 0.6]
}: SkeletonBubbleProps) {
  const animStyle = usePulse(delay)

  return (
    <View style={[styles.bubbleRow, styles.bubbleRowLeft]}>
      {/* Avatar placeholder — no text, just a pulsing rounded square */}
      <View style={styles.avatarCol}>
        <Reanimated.View style={[styles.avatar, animStyle]} />
      </View>

      {/* Bubble */}
      <View style={[styles.bubble, styles.agentBubble]}>
        <Reanimated.View style={[styles.linesWrap, animStyle]}>
          {lines.map((widthFraction, i) => (
            <View
              key={i}
              style={[
                styles.line,
                { width: `${Math.round(widthFraction * 100)}%` }
              ]}
            />
          ))}
        </Reanimated.View>

        {/* Timestamp placeholder */}
        <View style={styles.footer}>
          <Reanimated.View style={[styles.timeSkeleton, animStyle]} />
        </View>
      </View>
    </View>
  )
}

// ── Exported composite loader ───────────────────────────────────────
/**
 * Shows a staggered cascade of skeleton message bubbles.
 * Each bubble has different line widths for visual variety.
 */
export const SkeletonLoader: React.FC = () => (
  <View style={styles.container}>
    <SkeletonBubble delay={0} lines={[0.9, 0.7, 0.4]} />
    <SkeletonBubble delay={150} lines={[0.75, 0.55]} />
    <SkeletonBubble delay={300} lines={[0.85, 0.65, 0.5]} />
  </View>
)

// ── Styles ──────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    gap: 10
  },
  bubbleRow: {
    maxWidth: MAX_BUBBLE_WIDTH,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8
  },
  bubbleRowLeft: {
    alignSelf: 'flex-start'
  },
  avatarCol: {
    width: 28,
    alignItems: 'center'
  },
  avatar: {
    width: Dim.avatarSize,
    height: Dim.avatarSize,
    borderRadius: BorderRadius.sm,
    backgroundColor: C.border
  },
  bubble: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    borderRadius: BorderRadius.xl,
    flex: 1
  },
  agentBubble: {
    backgroundColor: C.agentBubble,
    borderBottomLeftRadius: 6,
    borderWidth: 1,
    borderColor: C.agentBorder
  },
  linesWrap: {
    gap: 8
  },
  line: {
    height: 10,
    backgroundColor: C.border,
    borderRadius: 5
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 6
  },
  timeSkeleton: {
    width: 36,
    height: 7,
    backgroundColor: C.border,
    borderRadius: 4
  }
})
