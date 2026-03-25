/**
 * HighlightedCode
 *
 * Renders syntax-highlighted code using the shared hljs utilities.
 * Used by the markdown fence rule and the fullscreen CodeViewerModal.
 */

import React, { useMemo } from 'react'
import { Text, StyleSheet } from 'react-native'
import { C, MonoFont } from './Colors'
import { highlightCode, type SyntaxToken } from './syntax'

interface HighlightedCodeProps {
  /** The raw code string to highlight. */
  code: string
  /** Language hint (e.g. "typescript", "bash"). Empty string = auto-detect. */
  language: string
  /** Font size override. Defaults to 13. */
  fontSize?: number
  /** Line height override. Defaults to 20. */
  lineHeight?: number
}

export const HighlightedCode: React.FC<HighlightedCodeProps> = React.memo(
  function HighlightedCode({ code, language, fontSize = 13, lineHeight = 20 }) {
    const tokens = useMemo<SyntaxToken[]>(
      () => highlightCode(code, language),
      [code, language]
    )

    return (
      <Text style={[styles.code, { fontSize, lineHeight }]}>
        {tokens.map((token, i) => (
          <Text key={i} style={{ color: token.color }}>
            {token.text}
          </Text>
        ))}
      </Text>
    )
  }
)

const styles = StyleSheet.create({
  code: {
    fontFamily: MonoFont,
    color: C.textPrimary
  }
})
