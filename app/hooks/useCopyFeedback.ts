import { useState, useRef, useCallback } from 'react'
import Clipboard from '@react-native-clipboard/clipboard'
import { hapticLight, hapticSuccess, hapticWarning } from '../components/Utils'

const COPY_FEEDBACK_MS = 1500

export interface UseCopyFeedbackReturn {
  copied: boolean
  copyFailed: string | null
  handleLongPress: (getContent: () => string | null) => void
}

/**
 * Encapsulates the clipboard copy interaction used by tool execution cards:
 * tracks copied/failed transient state, manages the reset timeout, and fires
 * haptic feedback.  Both CompactToolExecution and GroupedToolItem share
 * identical logic, so extracting it here eliminates the duplication.
 */
export function useCopyFeedback(): UseCopyFeedbackReturn {
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState<string | null>(null)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearTimer = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
  }, [])

  const showFailed = useCallback(
    (label: string) => {
      setCopyFailed(label)
      clearTimer()
      timeoutRef.current = setTimeout(() => setCopyFailed(null), COPY_FEEDBACK_MS)
    },
    [clearTimer]
  )

  const handleLongPress = useCallback(
    (getContent: () => string | null) => {
      const content = getContent()
      if (!content) {
        hapticWarning()
        showFailed('No output')
        return
      }
      hapticLight()
      try {
        Clipboard.setString(content)
        hapticSuccess()
        setCopied(true)
        clearTimer()
        timeoutRef.current = setTimeout(() => setCopied(false), COPY_FEEDBACK_MS)
      } catch {
        hapticWarning()
        showFailed('Failed')
      }
    },
    [showFailed, clearTimer]
  )

  return { copied, copyFailed, handleLongPress }
}
