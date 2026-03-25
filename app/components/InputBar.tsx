import React, { useRef, useEffect, useCallback, useMemo } from 'react'
import {
  View,
  Text,
  TextInput,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  type TextInputContentSizeChangeEvent
} from 'react-native'
import { X, ImagePlus, ArrowUp, Square } from 'lucide-react-native'
import Reanimated, {
  AnimatedStyle,
  useSharedValue,
  withTiming,
  useAnimatedStyle,
  interpolateColor,
  Easing,
  FadeIn,
  FadeOut,
  FadeInDown,
  FadeOutUp,
  LinearTransition
} from 'react-native-reanimated'
import { ViewStyle } from 'react-native'
import { C } from './Colors'
import {
  INPUT_DEFAULT_HEIGHT,
  INPUT_MAX_HEIGHT,
  hapticLight,
  hapticMedium,
  hapticWarning
} from './Utils'
import { useUIState } from '../hooks/useUIState'

const AnimatedView = Reanimated.createAnimatedComponent(View)
const AnimatedTouchableOpacity =
  Reanimated.createAnimatedComponent(TouchableOpacity)

interface InputBarProps {
  canSend: boolean
  isLoadingConversation?: boolean
  /** True while the image picker is open (permissions + gallery). */
  isPickingImage?: boolean
  onSend: () => void
  onPickImage: () => void
  animatedStyle: AnimatedStyle<ViewStyle>
  sendOnReturn?: boolean
  /** Called when the user taps the stop button during generation. */
  onStop?: () => void
  /** Whether the app is in offline cache mode. */
  isOffline?: boolean
}

export const InputBar = React.memo(function InputBar({
  canSend,
  isLoadingConversation = false,
  isPickingImage = false,
  onSend,
  onPickImage,
  animatedStyle,
  sendOnReturn = false,
  onStop,
  isOffline = false
}: InputBarProps): React.JSX.Element {
  const {
    inputMessage,
    setInputMessage,
    inputHeight,
    setInputHeight,
    isFocused,
    setIsFocused,
    attachedImage,
    setAttachedImage,
    workletRPC,
    isConnected,
    isTyping,
    inputRef
  } = useUIState()

  // Fire haptics when the user crosses character-limit warning thresholds.
  // Medium bump at 1800 (counter appears), warning pulse at 1950 (counter turns red).
  const prevLengthRef = useRef(inputMessage.length)
  useEffect(() => {
    const prev = prevLengthRef.current
    const curr = inputMessage.length
    if (prev <= 1800 && curr > 1800) hapticMedium()
    else if (prev <= 1950 && curr > 1950) hapticWarning()
    prevLengthRef.current = curr
  }, [inputMessage.length])

  // Show the stop button when typing and the input field is empty (user isn't
  // composing a new message). If the user starts typing, the send button takes
  // priority so they can fire off a follow-up without stopping generation first.
  const showStop = isTyping && !canSend && !!onStop

  // Animate send button background/border over 180 ms.
  // 0 = idle (grey), 1 = active send (accent)
  const sendProgress = useSharedValue(canSend ? 1 : 0)
  useEffect(() => {
    sendProgress.value = withTiming(canSend ? 1 : 0, { duration: 180 })
  }, [canSend, sendProgress])

  // Animate stop button background/border over 180 ms.
  // 0 = send mode, 1 = stop mode (error/red)
  const stopProgress = useSharedValue(showStop ? 1 : 0)
  useEffect(() => {
    stopProgress.value = withTiming(showStop ? 1 : 0, { duration: 180 })
  }, [showStop, stopProgress])

  const animatedSendStyle = useAnimatedStyle(() => {
    // When in stop mode, override with error colours
    if (stopProgress.value > 0.5) {
      return {
        backgroundColor: interpolateColor(
          stopProgress.value,
          [0.5, 1],
          [C.surfaceLight, C.error]
        ),
        borderColor: interpolateColor(
          stopProgress.value,
          [0.5, 1],
          [C.border, C.error]
        )
      }
    }
    return {
      backgroundColor: interpolateColor(
        sendProgress.value,
        [0, 1],
        [C.surfaceLight, C.accent]
      ),
      borderColor: interpolateColor(
        sendProgress.value,
        [0, 1],
        [C.border, C.accent]
      )
    }
  })

  // Animate the input wrapper height so multi-line grow/shrink feels smooth
  // instead of snapping. The TextInput keeps its immediate height for correct
  // text rendering; the wrapper provides the visual transition.
  const wrapperHeight = useSharedValue(inputHeight)
  useEffect(() => {
    wrapperHeight.value = withTiming(inputHeight, {
      duration: 120,
      easing: Easing.out(Easing.cubic)
    })
  }, [inputHeight, wrapperHeight])

  const animatedWrapperStyle = useAnimatedStyle(() => ({
    height: wrapperHeight.value
  }))

  const handleSend = useCallback((): void => {
    hapticLight()
    onSend()
  }, [onSend])

  const handleStop = useCallback((): void => {
    hapticMedium()
    onStop?.()
  }, [onStop])

  const handlePickImage = useCallback((): void => {
    hapticLight()
    onPickImage()
  }, [onPickImage])

  const handleContentSizeChange = useCallback(
    (event: TextInputContentSizeChangeEvent): void => {
      const contentHeight = event.nativeEvent.contentSize.height + 12
      const newHeight = Math.min(
        Math.max(INPUT_DEFAULT_HEIGHT, contentHeight),
        INPUT_MAX_HEIGHT
      )
      setInputHeight(newHeight)
    },
    [setInputHeight]
  )

  const handleRemoveImage = useCallback((): void => {
    hapticLight()
    setAttachedImage(null)
  }, [setAttachedImage])

  const handleFocus = useCallback((): void => {
    setIsFocused(true)
  }, [setIsFocused])

  const handleBlur = useCallback((): void => {
    setIsFocused(false)
  }, [setIsFocused])

  const handleSubmitEditing = useCallback((): void => {
    if (canSend) handleSend()
  }, [canSend, handleSend])

  const isDisabled = !workletRPC || isOffline
  const attachDisabled = isDisabled || isPickingImage

  const placeholder = useMemo(
    () =>
      isOffline
        ? 'Connect to send messages'
        : isLoadingConversation
          ? 'Loading conversation…'
          : workletRPC
            ? isConnected
              ? 'Message Mia…'
              : 'Offline — messages will queue'
            : 'Connecting…',
    [workletRPC, isConnected, isLoadingConversation, isOffline]
  )

  return (
    <AnimatedView style={[styles.inputArea, animatedStyle]}>
      {inputMessage.length > 1800 && (
        <Reanimated.View
          entering={FadeIn.duration(200)}
          exiting={FadeOut.duration(150)}
          style={styles.charCounterWrap}
        >
          <Text
            style={[
              styles.charCounter,
              inputMessage.length > 1950 && styles.charCounterDanger
            ]}
          >
            {inputMessage.length}/2000
          </Text>
        </Reanimated.View>
      )}

      {attachedImage && (
        <Reanimated.View
          style={styles.imagePreviewContainer}
          entering={FadeInDown.duration(200)}
          exiting={FadeOutUp.duration(150)}
          layout={LinearTransition.duration(200)}
        >
          <View style={styles.thumbnailWrap}>
            <Image
              source={{ uri: attachedImage.uri }}
              style={styles.thumbnail}
              accessibilityLabel='Attached image preview'
            />
            <TouchableOpacity
              style={styles.thumbnailRemove}
              onPress={handleRemoveImage}
              activeOpacity={0.7}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole='button'
              accessibilityLabel='Remove attached image'
            >
              <X size={12} color={C.textPrimary} strokeWidth={2.5} />
            </TouchableOpacity>
          </View>
        </Reanimated.View>
      )}

      <Reanimated.View
        style={styles.inputRow}
        layout={LinearTransition.duration(200)}
      >
        <TouchableOpacity
          style={[
            styles.attachButton,
            attachDisabled && styles.attachButtonDisabled
          ]}
          onPress={handlePickImage}
          disabled={attachDisabled}
          activeOpacity={0.7}
          accessibilityRole='button'
          accessibilityLabel={
            isPickingImage ? 'Opening image picker' : 'Attach image'
          }
        >
          {isPickingImage ? (
            <ActivityIndicator size={16} color={C.accent} />
          ) : (
            <ImagePlus
              size={18}
              color={attachDisabled ? C.textMuted : C.textSecondary}
              strokeWidth={2}
            />
          )}
        </TouchableOpacity>

        <Reanimated.View
          style={[
            styles.inputWrapper,
            animatedWrapperStyle,
            isFocused && styles.inputWrapperFocused
          ]}
        >
          <TextInput
            ref={inputRef as React.RefObject<TextInput>}
            style={[styles.messageInput, { height: inputHeight }]}
            placeholder={placeholder}
            placeholderTextColor={C.textMuted}
            value={inputMessage}
            onChangeText={setInputMessage}
            onContentSizeChange={handleContentSizeChange}
            onFocus={handleFocus}
            onBlur={handleBlur}
            editable={!isDisabled}
            multiline
            maxLength={2000}
            selectionColor={C.accent}
            returnKeyType={sendOnReturn ? 'send' : 'default'}
            blurOnSubmit={sendOnReturn}
            onSubmitEditing={sendOnReturn ? handleSubmitEditing : undefined}
          />
        </Reanimated.View>

        <AnimatedTouchableOpacity
          style={[
            styles.sendButton,
            (canSend || showStop) && styles.sendButtonShadow,
            showStop && styles.stopButtonShadow,
            animatedSendStyle
          ]}
          onPress={showStop ? handleStop : handleSend}
          disabled={!canSend && !showStop}
          activeOpacity={0.7}
          accessibilityRole='button'
          accessibilityLabel={showStop ? 'Stop generating' : 'Send message'}
        >
          {showStop ? (
            <Square size={14} color={C.bg} strokeWidth={2.5} fill={C.bg} />
          ) : (
            <ArrowUp
              size={18}
              color={canSend ? C.bg : C.textMuted}
              strokeWidth={2.5}
            />
          )}
        </AnimatedTouchableOpacity>
      </Reanimated.View>
    </AnimatedView>
  )
})

const styles = StyleSheet.create({
  inputArea: {
    paddingHorizontal: 14,
    paddingTop: 10,
    backgroundColor: C.surface,
    borderTopWidth: 1,
    borderTopColor: C.border,
    position: 'relative' as const
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10
  },
  charCounterWrap: {
    position: 'absolute' as const,
    top: -18,
    right: 20
  },
  charCounter: {
    fontSize: 11,
    color: C.textMuted,
    letterSpacing: 0.3
  },
  charCounterDanger: {
    color: C.error
  },
  inputWrapper: {
    flex: 1,
    backgroundColor: C.surfaceLight,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: C.border,
    justifyContent: 'center',
    overflow: 'hidden'
  },
  inputWrapperFocused: {
    borderColor: C.borderLight,
    backgroundColor: C.surfaceLight
  },
  messageInput: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    color: C.textPrimary,
    fontSize: 15,
    maxHeight: 120,
    letterSpacing: 0.1
  },
  sendButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8
  },
  // Shadow-only half of the old sendButtonActive — colours are now animated.
  sendButtonShadow: {
    shadowColor: C.accent,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 4
  },
  stopButtonShadow: {
    shadowColor: C.error,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 4
  },
  attachButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8
  },
  attachButtonDisabled: {
    opacity: 0.4
  },
  imagePreviewContainer: {
    paddingBottom: 8
  },
  thumbnailWrap: {
    alignSelf: 'flex-start',
    position: 'relative'
  },
  thumbnail: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  thumbnailRemove: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center'
  }
})
