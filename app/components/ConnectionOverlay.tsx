import React, { useEffect, useRef, useState, useCallback } from 'react'
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native'
import Reanimated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedProps,
  withTiming,
  withRepeat,
  withSequence,
  withDelay,
  withSpring,
  Easing,
  interpolate,
  interpolateColor,
  cancelAnimation,
  runOnJS
} from 'react-native-reanimated'
import Svg, { Circle } from 'react-native-svg'
import { C, FontWeight } from './Colors'
import { hapticLight, hapticSuccess, hapticWarning } from './Utils'
import { AlertCircle, Check, Clock, RefreshCw } from 'lucide-react-native'

// ─── Animated SVG ────────────────────────────────────────────────
const AnimatedCircle = Reanimated.createAnimatedComponent(Circle)

// ─── ProgressDot ─────────────────────────────────────────────────
// Renders one stage dot. Springs to a filled state when `filled` flips true,
// giving each stage advance a satisfying micro-pop rather than a hard cut.
const ProgressDot: React.FC<{ filled: boolean; reduceMotion: boolean }> =
  React.memo(({ filled, reduceMotion }) => {
    const scale = useSharedValue(1)
    const opacity = useSharedValue(filled ? 1 : 0.35)

    useEffect(() => {
      if (filled) {
        if (reduceMotion) {
          scale.value = 1
          opacity.value = 1
          return
        }
        // Pop: slightly overshoot then settle
        scale.value = withSequence(
          withSpring(1.6, { damping: 6, stiffness: 300 }),
          withSpring(1, { damping: 10, stiffness: 200 })
        )
        opacity.value = withTiming(1, {
          duration: 120,
          easing: Easing.out(Easing.quad)
        })
      } else {
        scale.value = 1
        opacity.value = reduceMotion
          ? 0.35
          : withTiming(0.35, { duration: 150 })
      }
    }, [filled, reduceMotion])

    const animStyle = useAnimatedStyle(() => ({
      transform: [{ scale: scale.value }],
      opacity: opacity.value
    }))

    return (
      <Reanimated.View
        style={[dotStyles.dot, filled && dotStyles.filled, animStyle]}
      />
    )
  })

ProgressDot.displayName = 'ProgressDot'

const dotStyles = StyleSheet.create({
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  filled: {
    backgroundColor: C.accent,
    borderColor: C.accent
  }
})

// ─── Geometry ────────────────────────────────────────────────────
const RING_R = 52
const RING_STROKE = 2
const RING_VIEW = (RING_R + RING_STROKE + 4) * 2 // SVG viewport size
const CIRC = 2 * Math.PI * RING_R

// ─── Timing ──────────────────────────────────────────────────────
const DUR = {
  overlayFade: 400,
  hexEntry: 500,
  breathe: 2000,
  ringRotate: 3000,
  ringArc: 2400,
  pulse: 3000,
  orbit: 8000,
  textCross: 200,
  connectedPop: 300,
  connectedRing: 600,
  connectedFlash: 300,
  connectedHold: 800,
  fadeOut: 400,
  hintFade: 400
} as const

// ─── Types ───────────────────────────────────────────────────────
export type ConnectionStage =
  | 'connecting'
  | 'joining'
  | 'looking'
  | 'syncing'
  | 'connected'

type ConnectionOverlayProps = {
  visible: boolean
  stage: ConnectionStage
  reduceMotion: boolean
  onDismiss: () => void
  onRetry?: () => void
}

// ─── Stage Config ────────────────────────────────────────────────
const STAGE_LABELS: Record<ConnectionStage, string> = {
  connecting: 'Initializing…',
  joining: 'Joining swarm…',
  looking: 'Looking for peers…',
  syncing: 'Syncing…',
  connected: 'Connected'
}

const STAGE_ORDER: ConnectionStage[] = [
  'connecting',
  'joining',
  'looking',
  'syncing',
  'connected'
]

const HINT_THRESHOLD_SECS = 10
const TIMEOUT_SECS = 30

const EXTENDED_HINTS: Partial<Record<ConnectionStage, string>> = {
  looking: 'Still searching — this can take up to 30 s on a new network',
  joining: 'Joining the swarm can take a moment on first connect',
  syncing: 'Finalizing handshake — almost there'
}

function formatElapsed(secs: number): string {
  const m = Math.floor(secs / 60)
  const s = secs % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

// ─── Component ──────────────────────────────────────────────────
export function ConnectionOverlay({
  visible,
  stage,
  reduceMotion,
  onDismiss,
  onRetry
}: ConnectionOverlayProps): React.JSX.Element | null {
  // ── Shared values (all animations on UI thread) ──
  const overlayOpacity = useSharedValue(0)
  const hexScale = useSharedValue(0.5)
  const breathe = useSharedValue(0)
  const ringRotation = useSharedValue(0)
  const ringArc = useSharedValue(0.3)
  const ringColor = useSharedValue(0) // 0 = accent, 1 = success
  const pulse0 = useSharedValue(0)
  const pulse1 = useSharedValue(0)
  const orbitAngle = useSharedValue(0)
  const textOpacity = useSharedValue(1)
  const textSlide = useSharedValue(0)
  const flashOpacity = useSharedValue(0)
  const hintOpacity = useSharedValue(0)

  // ── JS state ──
  const [elapsedSecs, setElapsedSecs] = useState(0)
  const [timedOut, setTimedOut] = useState(false)
  const timedOutRef = useRef(false)
  const elapsedRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const startTimeRef = useRef(0)
  const prevVisibleRef = useRef(false)
  const prevStageRef = useRef<ConnectionStage>(stage)
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // ── Timer ──
  const stopTimer = useCallback((): void => {
    if (elapsedRef.current) {
      clearInterval(elapsedRef.current)
      elapsedRef.current = null
    }
  }, [])

  const startTimer = useCallback((): void => {
    stopTimer()
    startTimeRef.current = Date.now()
    setElapsedSecs(0)
    elapsedRef.current = setInterval(() => {
      setElapsedSecs(Math.floor((Date.now() - startTimeRef.current) / 1000))
    }, 1000)
  }, [stopTimer])

  // ── Animation loops ──
  const startLoops = useCallback((): void => {
    // Breathing hex: smooth scale oscillation
    breathe.value = 0
    breathe.value = withRepeat(
      withTiming(1, {
        duration: DUR.breathe,
        easing: Easing.inOut(Easing.sin)
      }),
      -1,
      true
    )

    // SVG ring rotation: continuous spin
    ringRotation.value = 0
    ringRotation.value = withRepeat(
      withTiming(360, {
        duration: DUR.ringRotate,
        easing: Easing.linear
      }),
      -1,
      false
    )

    // SVG ring arc oscillation: 30%→60%→30% of circumference
    ringArc.value = 0.3
    ringArc.value = withRepeat(
      withSequence(
        withTiming(0.6, {
          duration: DUR.ringArc,
          easing: Easing.inOut(Easing.sin)
        }),
        withTiming(0.3, {
          duration: DUR.ringArc,
          easing: Easing.inOut(Easing.sin)
        })
      ),
      -1,
      false
    )

    // Pulse rings: staggered expanding circles
    pulse0.value = 0
    pulse0.value = withRepeat(
      withTiming(1, {
        duration: DUR.pulse,
        easing: Easing.out(Easing.quad)
      }),
      -1,
      false
    )
    pulse1.value = 0
    pulse1.value = withDelay(
      DUR.pulse / 2,
      withRepeat(
        withTiming(1, {
          duration: DUR.pulse,
          easing: Easing.out(Easing.quad)
        }),
        -1,
        false
      )
    )

    // Orbit dots
    orbitAngle.value = 0
    orbitAngle.value = withRepeat(
      withTiming(360, {
        duration: DUR.orbit,
        easing: Easing.linear
      }),
      -1,
      false
    )
  }, [breathe, ringRotation, ringArc, pulse0, pulse1, orbitAngle])

  const stopLoops = useCallback((): void => {
    cancelAnimation(breathe)
    cancelAnimation(ringRotation)
    cancelAnimation(ringArc)
    cancelAnimation(pulse0)
    cancelAnimation(pulse1)
    cancelAnimation(orbitAngle)
  }, [breathe, ringRotation, ringArc, pulse0, pulse1, orbitAngle])

  const dismiss = useCallback((): void => onDismiss(), [onDismiss])

  // ── Entry / exit ──
  useEffect(() => {
    if (visible && !prevVisibleRef.current) {
      // Reset everything
      overlayOpacity.value = 0
      hexScale.value = 0.5
      breathe.value = 0
      ringRotation.value = 0
      ringArc.value = 0.3
      ringColor.value = 0
      flashOpacity.value = 0
      textOpacity.value = 1
      textSlide.value = 0
      hintOpacity.value = 0
      pulse0.value = 0
      pulse1.value = 0
      orbitAngle.value = 0

      setTimedOut(false)
      timedOutRef.current = false
      startTimer()

      if (reduceMotion) {
        overlayOpacity.value = 1
        hexScale.value = 1
      } else {
        overlayOpacity.value = withTiming(1, {
          duration: DUR.overlayFade,
          easing: Easing.out(Easing.quad)
        })
        hexScale.value = withSpring(1, {
          damping: 12,
          stiffness: 120,
          mass: 0.8
        })
        startLoops()
      }
    }
    prevVisibleRef.current = visible
  }, [visible])

  // ── Stage transitions ──
  useEffect(() => {
    if (prevStageRef.current === stage) return
    prevStageRef.current = stage

    if (stage === 'connected') {
      hapticSuccess()
      stopTimer()

      if (reduceMotion) {
        dismissTimer.current = setTimeout(dismiss, 600)
        return
      }

      stopLoops()

      // Ring completes to full circle
      ringArc.value = withTiming(1, {
        duration: DUR.connectedRing,
        easing: Easing.out(Easing.quad)
      })

      // Ring + track → green
      ringColor.value = withTiming(1, {
        duration: DUR.connectedRing,
        easing: Easing.out(Easing.quad)
      })

      // Hex pop
      hexScale.value = withSequence(
        withSpring(1.15, { damping: 8, stiffness: 200 }),
        withSpring(1, { damping: 12, stiffness: 100 })
      )

      // Accent flash
      flashOpacity.value = withSequence(
        withTiming(0.25, { duration: DUR.connectedPop }),
        withTiming(0, { duration: DUR.connectedFlash })
      )

      // Cross-fade text
      textOpacity.value = withSequence(
        withTiming(0, { duration: 100 }),
        withTiming(1, { duration: 150 })
      )
      textSlide.value = withSequence(
        withTiming(-8, { duration: 100 }),
        withTiming(0, {
          duration: 150,
          easing: Easing.out(Easing.quad)
        })
      )

      // Hold then fade out + dismiss
      dismissTimer.current = setTimeout(() => {
        overlayOpacity.value = withTiming(
          0,
          { duration: DUR.fadeOut, easing: Easing.in(Easing.quad) },
          (finished) => {
            'worklet'
            if (finished) runOnJS(dismiss)()
          }
        )
      }, DUR.connectedHold)
      return
    }

    // Regular stage change
    hapticLight()
    if (reduceMotion) return

    textOpacity.value = withSequence(
      withTiming(0, { duration: DUR.textCross / 2 }),
      withTiming(1, { duration: DUR.textCross })
    )
    textSlide.value = withSequence(
      withTiming(-8, { duration: DUR.textCross / 2 }),
      withTiming(0, {
        duration: DUR.textCross,
        easing: Easing.out(Easing.quad)
      })
    )
  }, [stage])

  // ── Cleanup ──
  useEffect(() => {
    return () => {
      stopLoops()
      stopTimer()
      if (dismissTimer.current) clearTimeout(dismissTimer.current)
    }
  }, [])

  // ── Hint visibility ──
  const showTimerUI = stage !== 'connected'
  const showHint = showTimerUI && elapsedSecs >= HINT_THRESHOLD_SECS
  const hintText = EXTENDED_HINTS[stage]

  useEffect(() => {
    if (reduceMotion) {
      hintOpacity.value = showHint ? 1 : 0
      return
    }
    hintOpacity.value = showHint ? withTiming(1, { duration: DUR.hintFade }) : 0
  }, [showHint, reduceMotion])

  // ── Timeout detection ──
  useEffect(() => {
    if (
      stage !== 'connected' &&
      elapsedSecs >= TIMEOUT_SECS &&
      !timedOutRef.current
    ) {
      timedOutRef.current = true
      setTimedOut(true)
      stopTimer()
      hapticWarning()
      if (!reduceMotion) stopLoops()
    }
  }, [elapsedSecs, stage, reduceMotion])

  // ── Animated styles ──────────────────────────────────────────

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value
  }))

  const hexAnimStyle = useAnimatedStyle(() => {
    const b = interpolate(breathe.value, [0, 1], [0.96, 1.04])
    return { transform: [{ scale: hexScale.value * b }] }
  })

  const ringRotateStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${ringRotation.value}deg` }]
  }))

  // SVG animated props — ring track (background circle)
  const trackProps = useAnimatedProps(() => ({
    stroke: interpolateColor(
      ringColor.value,
      [0, 1],
      ['rgba(37,37,37,1)', 'rgba(74,222,128,0.25)']
    )
  }))

  // SVG animated props — ring arc (foreground partial circle)
  const arcProps = useAnimatedProps(() => ({
    strokeDashoffset: CIRC * (1 - ringArc.value),
    stroke: interpolateColor(ringColor.value, [0, 1], ['#888888', '#4ADE80'])
  }))

  const pulse0Style = useAnimatedStyle(() => ({
    opacity: interpolate(pulse0.value, [0, 0.3, 1], [0.5, 0.3, 0]),
    transform: [{ scale: interpolate(pulse0.value, [0, 1], [0.5, 2.2]) }]
  }))

  const pulse1Style = useAnimatedStyle(() => ({
    opacity: interpolate(pulse1.value, [0, 0.3, 1], [0.5, 0.3, 0]),
    transform: [{ scale: interpolate(pulse1.value, [0, 1], [0.5, 2.2]) }]
  }))

  const orbitStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${orbitAngle.value}deg` }]
  }))

  const textAnimStyle = useAnimatedStyle(() => ({
    opacity: textOpacity.value,
    transform: [{ translateY: textSlide.value }]
  }))

  const flashStyle = useAnimatedStyle(() => ({
    opacity: flashOpacity.value
  }))

  const hintStyle = useAnimatedStyle(() => ({
    opacity: hintOpacity.value
  }))

  // ── Render ──────────────────────────────────────────────────

  if (!visible) return null

  const stageIdx = STAGE_ORDER.indexOf(stage)

  return (
    <Reanimated.View style={[styles.overlay, overlayStyle]}>
      {/* Full-screen accent flash on connect */}
      <Reanimated.View
        style={[styles.flash, flashStyle]}
        pointerEvents='none'
      />

      <View style={styles.center}>
        {/* Expanding pulse rings */}
        {!reduceMotion && !timedOut && (
          <>
            <Reanimated.View
              style={[styles.pulseRing, pulse0Style]}
              pointerEvents='none'
            />
            <Reanimated.View
              style={[styles.pulseRing, pulse1Style]}
              pointerEvents='none'
            />
          </>
        )}

        {/* SVG arc ring — the main visual upgrade */}
        {!reduceMotion && (
          <Reanimated.View
            style={[styles.svgRingWrap, ringRotateStyle]}
            pointerEvents='none'
          >
            <Svg width={RING_VIEW} height={RING_VIEW}>
              {/* Background track */}
              <AnimatedCircle
                cx={RING_VIEW / 2}
                cy={RING_VIEW / 2}
                r={RING_R}
                fill='none'
                strokeWidth={RING_STROKE}
                animatedProps={trackProps}
              />
              {/* Foreground arc */}
              <AnimatedCircle
                cx={RING_VIEW / 2}
                cy={RING_VIEW / 2}
                r={RING_R}
                fill='none'
                strokeWidth={RING_STROKE}
                strokeDasharray={`${CIRC}`}
                strokeLinecap='round'
                animatedProps={arcProps}
              />
            </Svg>
          </Reanimated.View>
        )}

        {/* Orbiting dots */}
        {!reduceMotion && !timedOut && (
          <Reanimated.View
            style={[styles.orbitContainer, orbitStyle]}
            pointerEvents='none'
          >
            {[0, 1, 2, 3].map((i) => (
              <View
                key={i}
                style={[
                  styles.orbitDot,
                  {
                    transform: [
                      { rotate: `${i * 90}deg` },
                      { translateY: -RING_R }
                    ]
                  }
                ]}
              />
            ))}
          </Reanimated.View>
        )}

        {/* Central icon */}
        <Reanimated.View
          style={[
            styles.hexContainer,
            timedOut && styles.hexTimeout,
            reduceMotion ? undefined : hexAnimStyle
          ]}
        >
          {timedOut ? (
            <AlertCircle size={36} color={C.warning} strokeWidth={1.5} />
          ) : stage === 'connected' ? (
            <Check size={36} color={C.success} strokeWidth={2} />
          ) : (
            <Image
              source={require('../../assets/images/icon.png')}
              style={{ width: 44, height: 44 }}
              resizeMode='contain'
            />
          )}
        </Reanimated.View>
      </View>

      {/* Stage label */}
      <Reanimated.View
        style={[styles.textWrap, reduceMotion ? undefined : textAnimStyle]}
      >
        <Text style={[styles.stageLabel, timedOut && styles.stageLabelTimeout]}>
          {timedOut ? 'Connection timed out' : STAGE_LABELS[stage]}
        </Text>
      </Reanimated.View>

      {/* Timeout info  /  elapsed timer + hint */}
      {timedOut ? (
        <Text style={styles.timeoutHint}>
          Could not reach the daemon.{'\n'}Check that Mia is running and on the
          same network.
        </Text>
      ) : (
        <>
          {showTimerUI && (
            <View style={styles.timerRow}>
              <Clock size={11} color={C.textMuted} strokeWidth={2} />
              <Text style={styles.timerText}>{formatElapsed(elapsedSecs)}</Text>
            </View>
          )}
          {hintText && (
            <Reanimated.Text style={[styles.hintText, hintStyle]}>
              {hintText}
            </Reanimated.Text>
          )}
        </>
      )}

      {/* Progress dots */}
      <View style={styles.progressRow}>
        {STAGE_ORDER.map((s, i) => (
          <ProgressDot
            key={s}
            filled={i <= stageIdx}
            reduceMotion={reduceMotion}
          />
        ))}
      </View>

      {/* Action buttons */}
      {stage !== 'connected' && (
        <View style={timedOut ? styles.timeoutActions : undefined}>
          {timedOut && onRetry && (
            <TouchableOpacity
              style={styles.retryButton}
              onPress={() => {
                hapticLight()
                setTimedOut(false)
                timedOutRef.current = false
                ringColor.value = 0
                ringArc.value = 0.3
                startTimer()
                if (!reduceMotion) startLoops()
                onRetry()
              }}
              activeOpacity={0.7}
            >
              <RefreshCw size={15} color={C.bg} strokeWidth={2.5} />
              <Text style={styles.retryText}>Try Again</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[styles.cancelButton, timedOut && styles.cancelButtonInline]}
            onPress={() => {
              hapticLight()
              dismiss()
            }}
            activeOpacity={0.7}
          >
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      )}
    </Reanimated.View>
  )
}

// ─── Styles ──────────────────────────────────────────────────────
const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
    backgroundColor: C.bg,
    alignItems: 'center',
    justifyContent: 'center'
  },
  flash: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: C.accent
  },
  center: {
    width: 160,
    height: 160,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible'
  },

  // SVG ring wrapper — centred over the hex
  svgRingWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center'
  },

  // Pulse rings
  pulseRing: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 1.5,
    borderColor: C.accent
  },

  // Orbit
  orbitContainer: {
    position: 'absolute',
    width: 120,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center'
  },
  orbitDot: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: C.accent,
    shadowColor: C.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 6,
    elevation: 4
  },

  // Central icon container
  hexContainer: {
    width: 80,
    height: 80,
    borderRadius: 22,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.borderLight,
    alignItems: 'center',
    justifyContent: 'center'
  },
  hexTimeout: {
    borderColor: C.warning,
    borderWidth: 1.5
  },

  // Stage text
  textWrap: {
    marginTop: 28,
    alignItems: 'center'
  },
  stageLabel: {
    fontSize: 16,
    fontWeight: FontWeight.semibold,
    color: C.textSecondary,
    letterSpacing: 0.3
  },
  stageLabelTimeout: {
    color: C.warning
  },

  // Elapsed timer
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6
  },
  timerText: {
    fontSize: 12,
    fontWeight: FontWeight.medium,
    color: C.textMuted,
    letterSpacing: 0.5,
    fontVariant: ['tabular-nums']
  },

  // Extended hint
  hintText: {
    fontSize: 12,
    color: C.textMuted,
    textAlign: 'center',
    marginTop: 8,
    paddingHorizontal: 32,
    lineHeight: 17,
    letterSpacing: 0.2
  },

  // Progress dots
  progressRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 16
  },

  // Timeout
  timeoutHint: {
    fontSize: 12,
    color: C.textMuted,
    textAlign: 'center',
    marginTop: 8,
    paddingHorizontal: 32,
    lineHeight: 17,
    letterSpacing: 0.2
  },
  timeoutActions: {
    marginTop: 24,
    alignItems: 'center',
    gap: 12
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: C.accent,
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 8
  },
  retryText: {
    fontSize: 14,
    fontWeight: FontWeight.semibold,
    color: C.bg
  },
  cancelButton: {
    marginTop: 32,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.border
  },
  cancelButtonInline: {
    marginTop: 0
  },
  cancelText: {
    fontSize: 14,
    fontWeight: FontWeight.medium,
    color: C.textSecondary
  }
})
