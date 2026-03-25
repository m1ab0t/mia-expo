import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ScrollView
} from 'react-native'
import { X } from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import CopyButton from './CopyButton'
import {
  C,
  BorderRadius,
  Spacing,
  FontSize,
  FontWeight,
  MonoFont
} from './Colors'
import { hapticLight } from './Utils'
import { highlightCode, type SyntaxToken } from './syntax'

// ── Module-level viewer bridge ──────────────────────────────────────
// Allows the markdown fence rule (a plain render function, not a hook-
// capable component) to trigger the fullscreen viewer without threading
// a callback through context or props.

type ViewerPayload = { code: string; language: string }
type ViewerCallback = (payload: ViewerPayload) => void

let _openViewer: ViewerCallback | null = null

/** Register the viewer callback. Called once by CodeViewerModal on mount. */
export function registerCodeViewer(fn: ViewerCallback): void {
  _openViewer = fn
}

/** Open the fullscreen code viewer. Called from the fence markdown rule. */
export function requestCodeViewer(code: string, language: string): void {
  _openViewer?.({ code, language })
}

// ── Line number gutter width calculation ────────────────────────────

function gutterWidth(lineCount: number): number {
  // Each digit ≈ 8px at font 12 monospace, plus 12px padding-right
  const digits = String(lineCount).length
  return digits * 8 + 12
}

// ── CodeViewerModal ─────────────────────────────────────────────────

export const CodeViewerModal: React.FC = () => {
  const insets = useSafeAreaInsets()
  const [visible, setVisible] = useState(false)
  const [code, setCode] = useState('')
  const [language, setLanguage] = useState('')
  const scrollRef = useRef<ScrollView>(null)

  // Register bridge on mount, deregister on unmount.
  useEffect(() => {
    registerCodeViewer(({ code: c, language: l }) => {
      setCode(c)
      setLanguage(l)
      setVisible(true)
    })
    return () => {
      _openViewer = null
    }
  }, [])

  const handleClose = useCallback(() => {
    hapticLight()
    setVisible(false)
  }, [])

  const lines = code ? code.split('\n') : []
  // Remove trailing empty line that most code blocks have
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop()
  }
  const gw = gutterWidth(lines.length)

  // Highlight the full code block and split tokens into per-line arrays
  // so each line gets properly coloured while preserving gutter alignment.
  const tokensByLine = useMemo<SyntaxToken[][]>(() => {
    if (!code) return []
    const allTokens = highlightCode(code, language)
    const result: SyntaxToken[][] = [[]]

    for (const token of allTokens) {
      // A single token may span multiple lines — split on newlines
      const parts = token.text.split('\n')
      for (let p = 0; p < parts.length; p++) {
        if (p > 0) {
          // Start a new line
          result.push([])
        }
        const text = parts[p]
        if (text) {
          result[result.length - 1].push({ text, color: token.color })
        }
      }
    }

    // Remove trailing empty line to match `lines` array
    if (result.length > 1 && result[result.length - 1].length === 0) {
      result.pop()
    }

    return result
  }, [code, language])

  return (
    <Modal
      visible={visible}
      animationType='slide'
      presentationStyle='fullScreen'
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <View style={[styles.container, { paddingTop: insets.top }]}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            {language ? (
              <View style={styles.langBadge}>
                <Text style={styles.langBadgeText}>{language}</Text>
              </View>
            ) : null}
            <Text style={styles.lineCountText}>
              {lines.length} {lines.length === 1 ? 'line' : 'lines'}
            </Text>
          </View>
          <View style={styles.headerRight}>
            <CopyButton content={code} />
            <TouchableOpacity
              style={styles.closeButton}
              onPress={handleClose}
              activeOpacity={0.7}
              accessibilityRole='button'
              accessibilityLabel='Close code viewer'
            >
              <X size={18} color={C.textSecondary} strokeWidth={2} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Code area — vertical scroll wrapping horizontal scroll */}
        <ScrollView
          ref={scrollRef}
          style={styles.codeScroll}
          contentContainerStyle={[
            styles.codeScrollContent,
            { paddingBottom: insets.bottom + 20 }
          ]}
          showsVerticalScrollIndicator
          bounces
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            bounces={false}
            contentContainerStyle={styles.horizontalContent}
          >
            <View style={styles.codeBody}>
              {lines.map((line, i) => {
                const lineTokens = tokensByLine[i]
                return (
                  <View key={i} style={styles.lineRow}>
                    <Text style={[styles.lineNumber, { width: gw }]}>
                      {i + 1}
                    </Text>
                    <Text style={styles.lineText}>
                      {lineTokens && lineTokens.length > 0
                        ? lineTokens.map((t, j) => (
                            <Text key={j} style={{ color: t.color }}>
                              {t.text}
                            </Text>
                          ))
                        : line || ' '}
                    </Text>
                  </View>
                )
              })}
            </View>
          </ScrollView>
        </ScrollView>
      </View>
    </Modal>
  )
}

// ── Styles ────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.bg
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: C.surface,
    borderBottomWidth: 1,
    borderBottomColor: C.border
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md
  },
  langBadge: {
    backgroundColor: C.surfaceLight,
    borderRadius: BorderRadius.xs,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: C.border
  },
  langBadgeText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    color: C.textMuted,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    fontFamily: MonoFont
  },
  lineCountText: {
    fontSize: FontSize.sm,
    color: C.textMuted,
    letterSpacing: 0.3
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: BorderRadius.sm,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  codeScroll: {
    flex: 1
  },
  codeScrollContent: {
    paddingVertical: Spacing.md
  },
  horizontalContent: {
    minWidth: '100%'
  },
  codeBody: {
    paddingHorizontal: Spacing.sm
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start'
  },
  lineNumber: {
    fontFamily: MonoFont,
    fontSize: 12,
    lineHeight: 20,
    color: C.textMuted,
    textAlign: 'right',
    paddingRight: 12,
    flexShrink: 0,
    // Subtle right border for gutter
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: C.border,
    marginRight: 12
  },
  lineText: {
    fontFamily: MonoFont,
    fontSize: 13,
    lineHeight: 20,
    color: C.textPrimary,
    flexShrink: 0
  }
})
