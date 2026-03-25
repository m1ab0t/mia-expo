import React, { useCallback, useEffect, useRef, useState, type FC } from 'react'
import { View, TouchableOpacity, StyleSheet } from 'react-native'
import Reanimated, { FadeIn, FadeOut } from 'react-native-reanimated'
import {
  Check,
  Copy,
  Reply,
  Info,
  FileText,
  Share2,
  Bookmark,
  X
} from 'lucide-react-native'
import { C, Spacing } from './Colors'
import { hapticLight, hapticSuccess, COPY_FEEDBACK_DURATION } from './Utils'

export interface MessageActionBarProps {
  onClose: () => void
  onCopy: () => Promise<boolean>
  onQuote: () => void
  onInfo: () => void
  onRaw: () => void
  onShare: () => void
  /** Whether the currently selected message is bookmarked. */
  isBookmarked?: boolean
  onBookmark?: () => void
}

export const MessageActionBar: FC<MessageActionBarProps> = React.memo(
  ({
    onClose,
    onCopy,
    onQuote,
    onInfo,
    onRaw,
    onShare,
    isBookmarked = false,
    onBookmark
  }) => {
    const [copied, setCopied] = useState(false)
    const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

    // Clean up pending copy timeout on unmount
    useEffect(() => {
      return () => {
        if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current)
      }
    }, [])

    const handleClose = useCallback((): void => {
      hapticLight()
      onClose()
    }, [onClose])

    const handleQuote = useCallback((): void => {
      hapticLight()
      onQuote()
    }, [onQuote])

    const handleBookmark = useCallback((): void => {
      hapticLight()
      onBookmark?.()
    }, [onBookmark])

    const handleRaw = useCallback((): void => {
      hapticLight()
      onRaw()
    }, [onRaw])

    const handleInfo = useCallback((): void => {
      hapticLight()
      onInfo()
    }, [onInfo])

    const handleShare = useCallback((): void => {
      hapticLight()
      onShare()
    }, [onShare])

    const handleCopy = async (): Promise<void> => {
      // Fire immediately — every other action button does the same. Error/success
      // haptics are handled by the onCopy callback (error) or hapticSuccess below.
      hapticLight()
      const ok = await onCopy()
      if (!ok) return
      hapticSuccess()
      setCopied(true)
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current)
      copyTimeoutRef.current = setTimeout(() => {
        setCopied(false)
        onClose()
      }, COPY_FEEDBACK_DURATION)
    }

    return (
      <Reanimated.View
        entering={FadeIn}
        exiting={FadeOut}
        style={styles.container}
      >
        <TouchableOpacity
          style={styles.closeButton}
          onPress={handleClose}
          activeOpacity={0.6}
          accessibilityLabel='Close action bar'
          accessibilityRole='button'
        >
          <X size={18} color={C.textSecondary} strokeWidth={2} />
        </TouchableOpacity>

        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.actionButton, copied && styles.actionButtonCopied]}
            onPress={handleCopy}
            activeOpacity={0.6}
            accessibilityLabel={copied ? 'Copied to clipboard' : 'Copy message'}
            accessibilityRole='button'
          >
            {copied ? (
              <Check size={20} color={C.statusSuccess} strokeWidth={2.5} />
            ) : (
              <Copy size={20} color={C.textPrimary} strokeWidth={2} />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionButton}
            onPress={handleQuote}
            activeOpacity={0.6}
            accessibilityLabel='Quote message'
            accessibilityRole='button'
          >
            <Reply size={20} color={C.textPrimary} strokeWidth={2} />
          </TouchableOpacity>

          {onBookmark && (
            <TouchableOpacity
              style={styles.actionButton}
              onPress={handleBookmark}
              activeOpacity={0.6}
              accessibilityLabel={
                isBookmarked ? 'Remove bookmark' : 'Bookmark message'
              }
              accessibilityRole='button'
            >
              <Bookmark
                size={20}
                color={isBookmarked ? C.warning : C.textPrimary}
                fill={isBookmarked ? C.warning : 'none'}
                strokeWidth={2}
              />
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.actionButton}
            onPress={handleRaw}
            activeOpacity={0.6}
            accessibilityLabel='View raw message'
            accessibilityRole='button'
          >
            <FileText size={20} color={C.textPrimary} strokeWidth={2} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionButton}
            onPress={handleInfo}
            activeOpacity={0.6}
            accessibilityLabel='Message info'
            accessibilityRole='button'
          >
            <Info size={20} color={C.textPrimary} strokeWidth={2} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionButton}
            onPress={handleShare}
            activeOpacity={0.6}
            accessibilityLabel='Share message'
            accessibilityRole='button'
          >
            <Share2 size={20} color={C.textPrimary} strokeWidth={2} />
          </TouchableOpacity>
        </View>
      </Reanimated.View>
    )
  }
)

MessageActionBar.displayName = 'MessageActionBar'

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.lg
  },
  actionButton: {
    padding: 6
  },
  actionButtonCopied: {
    opacity: 0.9
  }
})
