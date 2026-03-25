import React, {
  useRef,
  useCallback,
  useState,
  forwardRef,
  useImperativeHandle,
  useEffect
} from 'react'
import {
  View,
  Text,
  Animated,
  PanResponder,
  Pressable,
  StyleSheet
} from 'react-native'
import { CheckCircle2, AlertCircle, Info } from 'lucide-react-native'
import { C } from './Colors'
import { hapticLight, hapticWarning, hapticSuccess } from './Utils'

const TOAST_ICONS = {
  info: { Icon: Info, color: C.textMuted },
  error: { Icon: AlertCircle, color: C.error },
  success: { Icon: CheckCircle2, color: C.statusSuccess }
} as const

export type ToastType = 'info' | 'error' | 'success'

export interface ToastRef {
  show: (message: string, type?: ToastType) => void
}

// ── Module-level toast bridge ────────────────────────────────────────
// Allows deep components (markdown rules, link handlers) to trigger a toast
// without threading a ref through props or context.  Same pattern as
// CodeViewerModal's registerCodeViewer / requestCodeViewer bridge.

type ToastCallback = (message: string, type?: ToastType) => void
let _showToast: ToastCallback | null = null

/** Register the toast callback.  Called once by the app root after mount. */
export function registerToast(fn: ToastCallback): void {
  _showToast = fn
}

/** Fire a toast from anywhere.  No-op if the bridge is not registered. */
export function showToast(message: string, type?: ToastType): void {
  _showToast?.(message, type)
}

interface ToastProps {
  /** Distance from the top of the screen (pass insets.top) */
  topInset?: number
}

const TOAST_DURATION_MS = 2600
const SLIDE_OFFSET = -64
const SWIPE_DISMISS_THRESHOLD = 20

export const Toast = forwardRef<ToastRef, ToastProps>(
  ({ topInset = 0 }, ref) => {
    const [visible, setVisible] = useState(false)
    const [message, setMessage] = useState('')
    const [toastType, setToastType] = useState<ToastType>('info')

    const translateY = useRef(new Animated.Value(SLIDE_OFFSET)).current
    const panY = useRef(new Animated.Value(0)).current
    const opacity = useRef(new Animated.Value(0)).current
    const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
    const isDismissingRef = useRef(false)

    // Clean up timer on unmount
    useEffect(() => {
      return () => {
        if (dismissTimer.current) clearTimeout(dismissTimer.current)
      }
    }, [])

    const dismiss = useCallback(() => {
      if (isDismissingRef.current) return
      isDismissingRef.current = true
      if (dismissTimer.current) clearTimeout(dismissTimer.current)
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true
        }),
        Animated.timing(translateY, {
          toValue: SLIDE_OFFSET,
          duration: 200,
          useNativeDriver: true
        })
      ]).start(() => {
        setVisible(false)
        isDismissingRef.current = false
      })
    }, [opacity, translateY])

    const handleTapDismiss = useCallback(() => {
      hapticLight()
      dismiss()
    }, [dismiss])

    const panResponder = useRef(
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gs) => gs.dy < -5,
        onPanResponderMove: (_, gs) => {
          if (gs.dy < 0) panY.setValue(gs.dy)
        },
        onPanResponderRelease: (_, gs) => {
          if (gs.dy < -SWIPE_DISMISS_THRESHOLD) {
            hapticLight()
            dismiss()
          } else {
            Animated.spring(panY, {
              toValue: 0,
              friction: 8,
              tension: 80,
              useNativeDriver: true
            }).start()
          }
        }
      })
    ).current

    const show = useCallback(
      (msg: string, type: ToastType = 'info') => {
        if (type === 'error') hapticWarning()
        else if (type === 'success') hapticSuccess()

        setMessage(msg)
        setToastType(type)
        setVisible(true)

        // Reset and animate in
        isDismissingRef.current = false
        translateY.setValue(SLIDE_OFFSET)
        opacity.setValue(0)
        panY.setValue(0)

        if (dismissTimer.current) clearTimeout(dismissTimer.current)

        Animated.parallel([
          Animated.timing(opacity, {
            toValue: 1,
            duration: 200,
            useNativeDriver: true
          }),
          Animated.spring(translateY, {
            toValue: 0,
            friction: 8,
            tension: 60,
            useNativeDriver: true
          })
        ]).start()

        dismissTimer.current = setTimeout(dismiss, TOAST_DURATION_MS)
      },
      [opacity, translateY, dismiss]
    )

    useImperativeHandle(ref, () => ({ show }), [show])

    if (!visible) return null

    const combinedTranslateY = Animated.add(translateY, panY)

    return (
      <Animated.View
        style={[
          styles.wrapper,
          {
            top: topInset + 10,
            opacity,
            transform: [{ translateY: combinedTranslateY }]
          }
        ]}
        pointerEvents='box-none'
      >
        <Pressable
          onPress={handleTapDismiss}
          {...panResponder.panHandlers}
          accessibilityRole='alert'
          accessibilityHint='Tap or swipe up to dismiss'
        >
          <View
            style={[
              styles.toast,
              toastType === 'error' && styles.toastError,
              toastType === 'success' && styles.toastSuccess
            ]}
          >
            {(() => {
              const { Icon, color } = TOAST_ICONS[toastType]
              return <Icon size={16} color={color} strokeWidth={2.5} />
            })()}
            <Text style={styles.message} numberOfLines={2}>
              {message}
            </Text>
          </View>
        </Pressable>
      </Animated.View>
    )
  }
)

Toast.displayName = 'Toast'

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 9999,
    alignItems: 'center'
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: C.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.borderLight,
    paddingVertical: 10,
    paddingHorizontal: 18,
    maxWidth: 340,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8
  },
  toastError: {
    borderColor: C.error,
    backgroundColor: C.errorDim
  },
  toastSuccess: {
    borderColor: C.statusSuccess
  },
  message: {
    color: C.textPrimary,
    fontSize: 13,
    letterSpacing: 0.2,
    lineHeight: 18,
    flexShrink: 1
  }
})
