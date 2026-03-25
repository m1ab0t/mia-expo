/**
 * Shared syntax highlighting utilities.
 *
 * Wraps highlight.js with language registration and an HTML→token parser
 * so any component can render syntax-highlighted code blocks without
 * duplicating the setup or the Atom One Dark colour palette.
 */

import hljs from 'highlight.js/lib/core'
import hljsBash from 'highlight.js/lib/languages/bash'
import hljsJavaScript from 'highlight.js/lib/languages/javascript'
import hljsTypeScript from 'highlight.js/lib/languages/typescript'
import hljsJson from 'highlight.js/lib/languages/json'
import hljsPython from 'highlight.js/lib/languages/python'
import hljsPlaintext from 'highlight.js/lib/languages/plaintext'
import { C } from './Colors'

// ── Language registration (idempotent — safe to import from multiple files) ──

try {
  hljs.registerLanguage('bash', hljsBash)
  hljs.registerLanguage('shell', hljsBash)
  hljs.registerLanguage('sh', hljsBash)
  hljs.registerLanguage('zsh', hljsBash)
  hljs.registerLanguage('javascript', hljsJavaScript)
  hljs.registerLanguage('js', hljsJavaScript)
  hljs.registerLanguage('jsx', hljsJavaScript)
  hljs.registerLanguage('typescript', hljsTypeScript)
  hljs.registerLanguage('ts', hljsTypeScript)
  hljs.registerLanguage('tsx', hljsTypeScript)
  hljs.registerLanguage('json', hljsJson)
  hljs.registerLanguage('python', hljsPython)
  hljs.registerLanguage('py', hljsPython)
  hljs.registerLanguage('plaintext', hljsPlaintext)
  hljs.registerLanguage('text', hljsPlaintext)
} catch (err) {
  console.warn('highlight.js registration failed:', err)
}

// ── Atom One Dark-inspired token colour palette ─────────────────────

const TOKEN_COLORS: Record<string, string> = {
  'hljs-keyword': '#c792ea',
  'hljs-built_in': '#82aaff',
  'hljs-type': '#ffcb6b',
  'hljs-literal': '#ff5370',
  'hljs-number': '#f78c6c',
  'hljs-operator': '#89ddff',
  'hljs-punctuation': '#89ddff',
  'hljs-property': '#80cbc4',
  'hljs-regexp': '#89ddff',
  'hljs-string': '#c3e88d',
  'hljs-char.escape_': '#c3e88d',
  'hljs-subst': '#f07178',
  'hljs-symbol': '#82aaff',
  'hljs-class': '#ffcb6b',
  'hljs-function': '#82aaff',
  'hljs-title': '#82aaff',
  'hljs-title function_': '#82aaff',
  'hljs-title function_.invoke__': '#82aaff',
  'hljs-title class_': '#ffcb6b',
  'hljs-title class_.inherited__': '#ffcb6b',
  'hljs-params': '#f07178',
  'hljs-comment': '#546e7a',
  'hljs-doctag': '#546e7a',
  'hljs-meta': '#c792ea',
  'hljs-meta keyword': '#c792ea',
  'hljs-meta string': '#c3e88d',
  'hljs-tag': '#f07178',
  'hljs-name': '#f07178',
  'hljs-attr': '#c792ea',
  'hljs-attribute': '#c792ea',
  'hljs-variable': '#f07178',
  'hljs-variable language_': '#c792ea',
  'hljs-template-variable': '#f07178',
  'hljs-template-tag': '#c792ea',
  'hljs-selector-tag': '#ff5370',
  'hljs-selector-id': '#82aaff',
  'hljs-selector-class': '#ffcb6b',
  'hljs-selector-attr': '#c792ea',
  'hljs-selector-pseudo': '#89ddff',
  'hljs-addition': '#c3e88d',
  'hljs-deletion': '#ff5370',
  'hljs-emphasis': '#f07178',
  'hljs-strong': '#f07178',
  'hljs-link': '#89ddff',
  'hljs-formula': '#c3e88d',
  'hljs-section': '#82aaff',
  'hljs-quote': '#546e7a',
  'hljs-bullet': '#f78c6c',
  'hljs-code': '#c3e88d',
  '': C.textSecondary
}

// ── Types ────────────────────────────────────────────────────────────

export type SyntaxToken = { text: string; color: string }

// ── HTML → Token parser ─────────────────────────────────────────────

const DEFAULT_COLOR = TOKEN_COLORS[''] as string

function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, '/')
}

/**
 * Parses highlight.js HTML output into a flat array of coloured tokens.
 * Handles nested spans by tracking a colour stack so that inner tokens
 * inherit or override the parent colour correctly.
 */
function parseHljsHtml(html: string): SyntaxToken[] {
  const result: SyntaxToken[] = []
  const colorStack: string[] = [DEFAULT_COLOR]

  const parts = html.split(/(<span[^>]*>|<\/span>)/)

  for (const part of parts) {
    if (part.startsWith('<span')) {
      const classMatch = part.match(/class="([^"]*)"/)
      const className = classMatch ? classMatch[1] : ''
      const color = TOKEN_COLORS[className] ?? DEFAULT_COLOR
      colorStack.push(color as string)
    } else if (part === '</span>') {
      colorStack.pop()
    } else if (part) {
      const text = decodeEntities(part)
      if (text) {
        result.push({
          text,
          color: colorStack[colorStack.length - 1] as string
        })
      }
    }
  }

  return result
}

// ── Public API ───────────────────────────────────────────────────────

/**
 * Highlight a code string and return coloured tokens.
 * Falls back to plain text when the language is unknown or highlighting fails.
 */
export function highlightCode(code: string, language: string): SyntaxToken[] {
  if (!code) return []

  // Normalise common language aliases that hljs might not know
  const lang = language.toLowerCase().trim()

  try {
    // Only attempt highlighting if the language is registered
    if (lang && hljs.getLanguage(lang)) {
      const result = hljs.highlight(code, {
        language: lang,
        ignoreIllegals: true
      })
      return parseHljsHtml(result.value)
    }

    // For unknown languages, try auto-detection on short snippets
    if (code.length < 2000) {
      const result = hljs.highlightAuto(code)
      if (result.language) {
        return parseHljsHtml(result.value)
      }
    }
  } catch {
    // Highlighting failed — fall through to plain text
  }

  return [{ text: code, color: C.textPrimary }]
}
