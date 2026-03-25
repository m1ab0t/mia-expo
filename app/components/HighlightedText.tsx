import React, { useMemo, type FC } from 'react'
import { Text, type TextStyle, type StyleProp } from 'react-native'

// ── Helpers ───────────────────────────────────────────────────────────

/**
 * Split `text` on every occurrence of `query` (case-insensitive).
 * Returns an ordered array of segments, each flagged as a match or not.
 */
export function splitOnQuery(
  text: string,
  query: string
): Array<{ text: string; match: boolean }> {
  const trimmed = query.trim()
  if (!trimmed) return [{ text, match: false }]
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'))
  const lc = trimmed.toLowerCase()
  return parts
    .filter((p) => p.length > 0)
    .map((part) => ({ text: part, match: part.toLowerCase() === lc }))
}

// ── Component ─────────────────────────────────────────────────────────

export interface HighlightedTextProps {
  text: string
  query: string
  style: StyleProp<TextStyle>
  highlightStyle: StyleProp<TextStyle>
  numberOfLines?: number
}

/**
 * Renders `text` with every occurrence of `query` wrapped in a
 * distinct highlight style. When `query` is empty the text renders
 * as a single unstyled span with zero overhead.
 */
export const HighlightedText: FC<HighlightedTextProps> = ({
  text,
  query,
  style,
  highlightStyle,
  numberOfLines
}) => {
  const segments = useMemo(() => splitOnQuery(text, query), [text, query])
  return (
    <Text style={style} numberOfLines={numberOfLines}>
      {segments.map((seg, i) =>
        seg.match ? (
          <Text key={i} style={highlightStyle}>
            {seg.text}
          </Text>
        ) : (
          seg.text
        )
      )}
    </Text>
  )
}
