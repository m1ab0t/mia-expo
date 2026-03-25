import React, { useState } from 'react'
import { TouchableOpacity, StyleSheet } from 'react-native'
import { AlertCircle, CheckCircle2, Copy } from 'lucide-react-native'
import Clipboard from '@react-native-clipboard/clipboard'
import { C } from './Colors'
import { hapticLight, hapticSuccess, hapticWarning } from './Utils'

// ── CopyButton ─────────────────────────────────────────────────────────
// Tap-to-copy icon button with a brief check-mark confirmation flash.

const CopyButton: React.FC<{ content: string }> = React.memo(({ content }) => {
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)

  const handleCopy = (): void => {
    // Two-phase haptic: light click on press, success confirmation after
    // clipboard write. Matches the pattern established in MessageActionBar.
    hapticLight()
    try {
      Clipboard.setString(content)
      hapticSuccess()
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      hapticWarning()
      setFailed(true)
      setTimeout(() => setFailed(false), 1500)
    }
  }

  return (
    <TouchableOpacity
      onPress={handleCopy}
      hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
      style={styles.iconBtn}
    >
      {copied ? (
        <CheckCircle2 size={11} color={C.success} strokeWidth={2} />
      ) : failed ? (
        <AlertCircle size={11} color={C.error} strokeWidth={2} />
      ) : (
        <Copy size={11} color={C.textMuted} strokeWidth={2} />
      )}
    </TouchableOpacity>
  )
})

CopyButton.displayName = 'CopyButton'

const styles = StyleSheet.create({
  iconBtn: {
    padding: 2
  }
})

export default CopyButton
