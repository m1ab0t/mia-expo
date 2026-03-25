import { Animated, Easing } from 'react-native'
import { useRef, useCallback, useState, useEffect } from 'react'
import * as Haptics from 'expo-haptics'

// ─── Constants ───────────────────────────────────────────────────────

export const DOCUMENT_DIR = '/data' as const
export const MAX_LOG_ENTRIES = 500 as const
export const INPUT_DEFAULT_HEIGHT = 44 as const
export const INPUT_MAX_HEIGHT = 120 as const
export const ANIMATION_FADE_IN = 350 as const
export const ANIMATION_SLIDE_IN = 400 as const
export const COPY_FEEDBACK_DURATION = 2000 as const
export const DOUBLE_TAP_DELAY = 300 as const

// ─── Animation Configs ───────────────────────────────────────────────

export const EASING_OUT_EASE = Easing.out(Easing.ease)
export const EASING_OUT_BACK = Easing.out(Easing.back(1.1))

// ─── Hooks ───────────────────────────────────────────────────────────

export const useDoubleTap = (onDoubleTap: () => void): (() => void) => {
  const lastTap = useRef<number | null>(null)
  return useCallback(() => {
    const now = Date.now()
    if (lastTap.current && now - lastTap.current < DOUBLE_TAP_DELAY) {
      onDoubleTap()
      lastTap.current = null
    } else {
      lastTap.current = now
    }
  }, [onDoubleTap])
}

// ─── Helper Functions ────────────────────────────────────────────────

export const generateId = (): string =>
  `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

export const formatTime = (date: Date, includeSeconds = false): string =>
  date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds && { second: '2-digit' })
  })

/**
 * Context-aware absolute time display for message timestamps.
 *
 * - Today:     "2:45 PM"
 * - Yesterday: "Yesterday, 2:45 PM"
 * - This year: "Feb 28, 2:45 PM"
 * - Older:     "Feb 28 2025, 2:45 PM"
 */
export const formatAbsoluteTime = (date: Date): string => {
  const now = new Date()
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterdayStart = new Date(todayStart.getTime() - 86_400_000)
  const timeStr = date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit'
  })

  if (date >= todayStart) return timeStr
  if (date >= yesterdayStart) return `Yesterday, ${timeStr}`

  const month = date.toLocaleDateString([], { month: 'short' })
  const day = date.getDate()
  if (date.getFullYear() === now.getFullYear()) {
    return `${month} ${day}, ${timeStr}`
  }
  return `${month} ${day} ${date.getFullYear()}, ${timeStr}`
}

export const formatRelativeTime = (date: Date): string => {
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffSecs = Math.floor(diffMs / 1000)
  const diffMins = Math.floor(diffSecs / 60)
  const diffHours = Math.floor(diffMins / 60)
  const diffDays = Math.floor(diffHours / 24)

  if (diffSecs < 60) return 'just now'
  if (diffMins < 60) return `${diffMins}m ago`
  if (diffHours < 24) return `${diffHours}h ago`
  if (diffDays === 1) return 'yesterday'
  if (diffDays < 7) return `${diffDays}d ago`

  // For older messages, show date
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

// ─── Live relative time hook ─────────────────────────────────────────
// Shared 30-second clock so all relative timestamps refresh together
// from a single interval instead of N individual timers.

const _clockListeners = new Set<() => void>()
let _clockTimer: ReturnType<typeof setInterval> | null = null

function _startClock(): void {
  if (_clockTimer) return
  _clockTimer = setInterval(() => {
    _clockListeners.forEach((fn) => fn())
  }, 30_000)
}

function _stopClock(): void {
  if (_clockTimer && _clockListeners.size === 0) {
    clearInterval(_clockTimer)
    _clockTimer = null
  }
}

/**
 * Returns a live-updating relative time string that refreshes every 30s.
 * Timestamps older than 7 days show absolute dates and don't subscribe
 * to the clock (they'll never change).
 */
export function useRelativeTime(date: Date): string {
  const [, setTick] = useState(0)
  const ts = date.getTime()

  useEffect(() => {
    // Older than 7 days — shows "Feb 28" etc, won't change
    if (Date.now() - ts > 7 * 86_400_000) return

    const listener = (): void => setTick((t) => t + 1)
    _clockListeners.add(listener)
    _startClock()

    return () => {
      _clockListeners.delete(listener)
      _stopClock()
    }
  }, [ts])

  return formatRelativeTime(date)
}

// ─── Conversation date grouping ───────────────────────────────────────

export type ConvDateGroup = 'Today' | 'Yesterday' | 'This Week' | 'Earlier'

/**
 * Returns the display section label for a conversation's last-updated date.
 * Groups are: Today, Yesterday, This Week (last 6 days), Earlier.
 */
export function getConvDateGroup(date: Date): ConvDateGroup {
  const now = new Date()
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterdayStart = new Date(todayStart.getTime() - 86_400_000)
  const weekStart = new Date(todayStart.getTime() - 6 * 86_400_000)

  if (date >= todayStart) return 'Today'
  if (date >= yesterdayStart) return 'Yesterday'
  if (date >= weekStart) return 'This Week'
  return 'Earlier'
}

export const createAnimatedMessage = (): {
  fadeAnim: Animated.Value
  slideAnim: Animated.Value
} => ({
  fadeAnim: new Animated.Value(0),
  slideAnim: new Animated.Value(0)
})

// ─── Haptics ─────────────────────────────────────────────────────────

/** Module-level gate — updated via setHapticsEnabled() from root on settings load/change. */
let _hapticsEnabled = true

/** Call this whenever the hapticsEnabled setting changes. */
export const setHapticsEnabled = (value: boolean): void => {
  _hapticsEnabled = value
}

export const hapticLight = (): void => {
  if (!_hapticsEnabled) return
  try {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
  } catch {
    // Haptics not available
  }
}

export const hapticMedium = (): void => {
  if (!_hapticsEnabled) return
  try {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
  } catch {
    // Haptics not available
  }
}

export const hapticSuccess = (): void => {
  if (!_hapticsEnabled) return
  try {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
  } catch {
    // Haptics not available
  }
}

export const hapticWarning = (): void => {
  if (!_hapticsEnabled) return
  try {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
  } catch {
    // Haptics not available
  }
}

export const copyToClipboard = async (
  text: string,
  onSuccess?: () => void
): Promise<void> => {
  hapticLight()
  await import('@react-native-clipboard/clipboard').then((Clipboard) =>
    Clipboard.default.setString(text)
  )
  onSuccess?.()
}

export const animateMessageIn = (
  fadeAnim: Animated.Value,
  slideAnim: Animated.Value,
  reduceMotion = false
): void => {
  if (reduceMotion) {
    fadeAnim.setValue(1)
    slideAnim.setValue(1)
    return
  }
  Animated.parallel([
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: ANIMATION_FADE_IN,
      useNativeDriver: true,
      easing: EASING_OUT_EASE
    }),
    Animated.timing(slideAnim, {
      toValue: 1,
      duration: ANIMATION_SLIDE_IN,
      useNativeDriver: true,
      easing: EASING_OUT_BACK
    })
  ]).start()
}
