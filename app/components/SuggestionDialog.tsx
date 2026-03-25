/**
 * SuggestionDialog
 *
 * Animated bottom sheet that springs up from the bottom when a suggestion
 * card is tapped. Spring physics give it a satisfying "swish" feel.
 *
 * Animation lifecycle:
 *   Open  → sheet springs up from off-screen + backdrop fades in
 *   Close → sheet springs back down + backdrop fades out → onClose() called
 */

import React, { useState, useEffect } from 'react'
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native'
import Reanimated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming
} from 'react-native-reanimated'
import { Sparkles, X } from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { C } from './Colors'
import { hapticLight } from './Utils'
import type { Suggestion } from './Types'

const AnimatedView = Reanimated.createAnimatedComponent(View)
const AnimatedPressable = Reanimated.createAnimatedComponent(Pressable)

const FADE_DURATION = 200

interface SuggestionDialogProps {
  suggestion: Suggestion | null
  onStartTask: (suggestion: Suggestion) => void
  onDismiss: (suggestion: Suggestion) => void
  onClose: () => void
}

export function SuggestionDialog({
  suggestion,
  onStartTask,
  onDismiss,
  onClose
}: SuggestionDialogProps): React.JSX.Element | null {
  const [editedDescription, setEditedDescription] = useState('')
  const insets = useSafeAreaInsets()

  // ── Reanimated shared values — must be called before any early return ──
  const sheetOpacity = useSharedValue(0)
  const backdropOpacity = useSharedValue(0)

  const sheetStyle = useAnimatedStyle(() => ({
    opacity: sheetOpacity.value
  }))

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value
  }))

  // Sync description and animate in whenever a new suggestion is opened
  const currentId = suggestion?.id ?? null
  useEffect(() => {
    if (!suggestion) return
    setEditedDescription(suggestion.description)
    sheetOpacity.value = 0
    backdropOpacity.value = 0
    sheetOpacity.value = withTiming(1, { duration: FADE_DURATION })
    backdropOpacity.value = withTiming(1, { duration: FADE_DURATION })
  }, [currentId]) // intentionally omits shared values — they're stable refs

  // Hooks must all be called before this early return
  if (!suggestion) return null

  const animateClose = (onDone: () => void): void => {
    sheetOpacity.value = withTiming(0, { duration: FADE_DURATION })
    backdropOpacity.value = withTiming(
      0,
      { duration: FADE_DURATION },
      (done) => {
        if (done) runOnJS(onDone)()
      }
    )
  }

  const handleClose = (): void => {
    hapticLight()
    animateClose(onClose)
  }

  const handleDismiss = (): void => {
    hapticLight()
    onDismiss(suggestion)
    animateClose(onClose)
  }

  const handleStartTask = (): void => {
    hapticLight()
    onStartTask({ ...suggestion, description: editedDescription })
    animateClose(onClose)
  }

  return (
    <Modal
      visible
      transparent
      animationType='none'
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Dimmed backdrop — tap to dismiss */}
        <AnimatedPressable
          style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}
          onPress={handleClose}
        />

        {/* Bottom sheet */}
        <AnimatedView
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, 16) + 16 },
            sheetStyle
          ]}
        >
          {/* Drag handle */}
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.iconWrap}>
                <Sparkles size={12} color={C.accent} strokeWidth={2} />
              </View>
              <Text style={styles.headerLabel}>Suggested task</Text>
            </View>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={handleClose}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityRole='button'
              accessibilityLabel='Close'
            >
              <X size={15} color={C.textMuted} strokeWidth={2} />
            </TouchableOpacity>
          </View>

          {/* Task name */}
          <Text style={styles.name}>{suggestion.name}</Text>

          {/* Editable description */}
          <TextInput
            style={styles.descriptionInput}
            value={editedDescription}
            onChangeText={setEditedDescription}
            multiline
            textAlignVertical='top'
            scrollEnabled={false}
            selectionColor={C.accent}
            placeholder='Add more detail…'
            placeholderTextColor={C.textMuted}
            accessibilityLabel='Edit task description'
          />

          {/* Actions */}
          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.dismissBtn}
              onPress={handleDismiss}
              activeOpacity={0.7}
              accessibilityRole='button'
              accessibilityLabel='Dismiss suggestion'
            >
              <Text style={styles.dismissText}>Dismiss</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.startBtn}
              onPress={handleStartTask}
              activeOpacity={0.75}
              accessibilityRole='button'
              accessibilityLabel='Start this task'
            >
              <Text style={styles.startText}>Start Task →</Text>
            </TouchableOpacity>
          </View>
        </AnimatedView>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end'
  },
  backdrop: {
    backgroundColor: 'rgba(0,0,0,0.75)'
  },
  sheet: {
    backgroundColor: C.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 20,
    paddingTop: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.5,
    shadowRadius: 24,
    elevation: 24
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.borderLight,
    alignSelf: 'center',
    marginBottom: 20
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  iconWrap: {
    width: 24,
    height: 24,
    borderRadius: 7,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  headerLabel: {
    fontSize: 11,
    color: C.textMuted,
    fontWeight: '500',
    letterSpacing: 0.7,
    textTransform: 'uppercase'
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  name: {
    fontSize: 19,
    fontWeight: '600',
    color: C.textPrimary,
    letterSpacing: 0.05,
    lineHeight: 27,
    marginBottom: 14
  },
  descriptionInput: {
    fontSize: 14,
    color: C.textSecondary,
    lineHeight: 21,
    letterSpacing: 0.15,
    marginBottom: 26,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surfaceLight,
    minHeight: 72
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10
  },
  dismissBtn: {
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  dismissText: {
    fontSize: 14,
    color: C.textSecondary,
    fontWeight: '500',
    letterSpacing: 0.1
  },
  startBtn: {
    paddingVertical: 11,
    paddingHorizontal: 22,
    borderRadius: 10,
    backgroundColor: C.accent
  },
  startText: {
    fontSize: 14,
    color: C.bg,
    fontWeight: '600',
    letterSpacing: 0.1
  }
})
