import React from 'react'
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Linking,
  StyleSheet,
  Platform
} from 'react-native'
import { Maximize2 } from 'lucide-react-native'
import { C, BorderRadius, Spacing, FontSize, FontWeight } from './Colors'
import { hapticLight } from './Utils'
import CopyButton from './CopyButton'
import { requestCodeViewer } from './CodeViewerModal'
import { HighlightedCode } from './HighlightedCode'
import { showToast } from './Toast'

export type FontSizeOption = 'small' | 'medium' | 'large'

const BODY_FONT_SIZES: Record<FontSizeOption, number> = {
  small: 13,
  medium: 15,
  large: 17
}

export function getBodyFontSize(option: FontSizeOption = 'medium'): number {
  return BODY_FONT_SIZES[option]
}

// ─── Markdown Styles ─────────────────────────────────────────────────
export function getMarkdownStyles(fontSizeOption: FontSizeOption = 'medium') {
  const bodySize = BODY_FONT_SIZES[fontSizeOption]
  const lineHeight = Math.round(bodySize * 1.47)
  return {
    ...markdownStyles,
    body: {
      ...markdownStyles.body,
      fontSize: bodySize,
      lineHeight
    }
  }
}

export const markdownStyles = {
  body: {
    color: C.textPrimary,
    fontSize: 15,
    lineHeight: 22,
    letterSpacing: 0.1
  },
  heading1: {
    color: C.textPrimary,
    fontSize: 24,
    fontWeight: 'bold' as const,
    marginTop: 12,
    marginBottom: 8
  },
  heading2: {
    color: C.textPrimary,
    fontSize: 20,
    fontWeight: 'bold' as const,
    marginTop: 10,
    marginBottom: 6
  },
  heading3: {
    color: C.textPrimary,
    fontSize: 17,
    fontWeight: '600' as const,
    marginTop: 8,
    marginBottom: 4
  },
  paragraph: {
    marginTop: 0,
    marginBottom: 8
  },
  link: {
    color: C.accent,
    textDecorationLine: 'underline' as const
  },
  blockquote: {
    backgroundColor: C.surfaceLight,
    borderLeftColor: C.accent,
    borderLeftWidth: 3,
    paddingLeft: 12,
    paddingVertical: 8,
    marginVertical: 8
  },
  code_inline: {
    backgroundColor: C.surfaceLight,
    color: C.accent,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 13,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4
  },
  code_block: {
    backgroundColor: C.surface,
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginVertical: 8
  },
  fence: {
    backgroundColor: C.surface,
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginVertical: 8,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 13,
    color: C.textPrimary
  },
  list_item: {
    marginVertical: 4
  },
  bullet_list: {
    marginVertical: 8
  },
  ordered_list: {
    marginVertical: 8
  },
  bullet_list_icon: {
    color: C.accent,
    marginRight: 8
  },
  ordered_list_icon: {
    color: C.accent,
    marginRight: 8
  },
  table: {
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 4,
    marginVertical: 8
  },
  thead: {
    backgroundColor: C.surfaceLight
  },
  th: {
    padding: 8,
    borderColor: C.border,
    borderBottomWidth: 1,
    fontWeight: 'bold' as const
  },
  td: {
    padding: 8,
    borderColor: C.border,
    borderBottomWidth: 1
  },
  hr: {
    backgroundColor: C.border,
    height: 1,
    marginVertical: 12
  },
  strong: {
    fontWeight: 'bold' as const,
    color: C.textPrimary
  },
  em: {
    fontStyle: 'italic' as const,
    color: C.textPrimary
  },
  s: {
    textDecorationLine: 'line-through' as const
  }
}

// ─── User Bubble Markdown Styles ─────────────────────────────────────
// Optimised for the user bubble background (C.userBubble #555555).
// Inline code uses a semi-transparent dark background instead of the
// opaque surface tones that work on the assistant's dark canvas.
export function getUserMarkdownStyles(
  fontSizeOption: FontSizeOption = 'medium'
) {
  const bodySize = BODY_FONT_SIZES[fontSizeOption]
  const lineHeight = Math.round(bodySize * 1.47)
  return {
    ...userMarkdownStyles,
    body: {
      ...userMarkdownStyles.body,
      fontSize: bodySize,
      lineHeight
    }
  }
}

const userMarkdownStyles = {
  body: {
    color: C.textPrimary,
    fontSize: 15,
    lineHeight: 22,
    letterSpacing: 0.1
  },
  heading1: {
    color: C.textPrimary,
    fontSize: 20,
    fontWeight: 'bold' as const,
    marginTop: 8,
    marginBottom: 6
  },
  heading2: {
    color: C.textPrimary,
    fontSize: 18,
    fontWeight: 'bold' as const,
    marginTop: 6,
    marginBottom: 4
  },
  heading3: {
    color: C.textPrimary,
    fontSize: 16,
    fontWeight: '600' as const,
    marginTop: 6,
    marginBottom: 4
  },
  paragraph: {
    marginTop: 0,
    marginBottom: 8
  },
  link: {
    color: 'rgba(255,255,255,0.85)',
    textDecorationLine: 'underline' as const
  },
  blockquote: {
    backgroundColor: 'rgba(0,0,0,0.15)',
    borderLeftColor: 'rgba(255,255,255,0.4)',
    borderLeftWidth: 3,
    paddingLeft: 12,
    paddingVertical: 8,
    marginVertical: 8
  },
  code_inline: {
    backgroundColor: 'rgba(0,0,0,0.25)',
    color: '#fff',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 13,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4
  },
  code_block: {
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginVertical: 8
  },
  fence: {
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginVertical: 8,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 13,
    color: C.textPrimary
  },
  list_item: {
    marginVertical: 4
  },
  bullet_list: {
    marginVertical: 8
  },
  ordered_list: {
    marginVertical: 8
  },
  bullet_list_icon: {
    color: 'rgba(255,255,255,0.6)',
    marginRight: 8
  },
  ordered_list_icon: {
    color: 'rgba(255,255,255,0.6)',
    marginRight: 8
  },
  table: {
    borderColor: 'rgba(255,255,255,0.15)',
    borderWidth: 1,
    borderRadius: 4,
    marginVertical: 8
  },
  thead: {
    backgroundColor: 'rgba(0,0,0,0.15)'
  },
  th: {
    padding: 8,
    borderColor: 'rgba(255,255,255,0.15)',
    borderBottomWidth: 1,
    fontWeight: 'bold' as const
  },
  td: {
    padding: 8,
    borderColor: 'rgba(255,255,255,0.15)',
    borderBottomWidth: 1
  },
  hr: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    height: 1,
    marginVertical: 12
  },
  strong: {
    fontWeight: 'bold' as const,
    color: C.textPrimary
  },
  em: {
    fontStyle: 'italic' as const,
    color: C.textPrimary
  },
  s: {
    textDecorationLine: 'line-through' as const
  }
}

// ─── Auto-linkify ─────────────────────────────────────────────────────
// Converts bare URLs that aren't already wrapped in markdown []() syntax.
// Strips trailing markdown punctuation (* _ ` ~ ) that may have been
// captured as part of the URL (e.g. **https://example.com**).
export const autoLinkify = (text: string): string => {
  const urlRegex = /(?<!\]\()https?:\/\/[^\s<>\[\]]+(?!\))/gi
  return text.replace(urlRegex, (url) => {
    const clean = url.replace(/[*_`~)]+$/, '')
    return `[${clean}](${clean})`
  })
}

// ─── Code Block Styles ────────────────────────────────────────────────
export const codeStyles = StyleSheet.create({
  container: {
    backgroundColor: C.surface,
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: BorderRadius.sm,
    marginVertical: Spacing.sm,
    overflow: 'hidden' as const
  },
  // Header row: language badge (left) + copy button (right)
  header: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xs,
    gap: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border
  },
  headerSpacer: {
    flex: 1
  },
  badge: {
    backgroundColor: C.surfaceLight,
    borderRadius: BorderRadius.xs,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: C.border
  },
  badgeText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: C.textMuted,
    letterSpacing: 0.5,
    textTransform: 'uppercase' as const
  },
  expandBtn: {
    padding: 2
  },
  codeArea: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md
  },
  code: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 13,
    color: C.textPrimary,
    lineHeight: 20
  }
})

// ─── Markdown Rules ───────────────────────────────────────────────────
export const markdownRules = {
  fence: (node: any, _children: any, _parent: any) => {
    const lang = node.sourceInfo || ''
    const code = node.content || ''
    return (
      <View key={node.key} style={codeStyles.container}>
        {/* Header: language badge (left) + expand / copy buttons (right) */}
        <View style={codeStyles.header}>
          {lang ? (
            <View style={codeStyles.badge}>
              <Text style={codeStyles.badgeText}>{lang}</Text>
            </View>
          ) : null}
          <View style={codeStyles.headerSpacer} />
          <TouchableOpacity
            onPress={() => {
              hapticLight()
              requestCodeViewer(code, lang)
            }}
            hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
            style={codeStyles.expandBtn}
            accessibilityRole='button'
            accessibilityLabel='View code fullscreen'
          >
            <Maximize2 size={11} color={C.textMuted} strokeWidth={2} />
          </TouchableOpacity>
          <CopyButton content={code} />
        </View>
        {/* Code content — syntax highlighted */}
        <View style={codeStyles.codeArea}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <HighlightedCode code={code} language={lang} />
          </ScrollView>
        </View>
      </View>
    )
  },
  link: (node: any, children: any, _parent: any, styles: any) => {
    const url = node.attributes?.href
    return (
      <Text
        key={node.key}
        onPress={() => {
          if (url) {
            hapticLight()
            Linking.openURL(url).catch(() => {
              showToast('Cannot open link on this device', 'error')
            })
          }
        }}
        accessibilityRole='link'
        accessibilityHint={url}
        style={styles.link}
      >
        {children}
      </Text>
    )
  }
}
