import React, { memo, useMemo, useState } from 'react'
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native'
import Reanimated, { FadeIn } from 'react-native-reanimated'
import { C, MonoFont } from './Colors'
import CopyButton from './CopyButton'
import { hapticLight } from './Utils'

// ── Diff view ─────────────────────────────────────────────────────────
// Renders old_string / new_string pairs as colour-coded diff lines
// with LCS-based context detection and word-level inline highlights.

const DIFF_PREVIEW_LINES = 12

/**
 * Maximum combined line count (old + new) before we fall back to the
 * simple "all removed / all added" view. Keeps the O(mn) LCS bounded.
 */
const LCS_LINE_LIMIT = 400

/**
 * Maximum combined token count for word-level diff within a line pair.
 */
const LCS_TOKEN_LIMIT = 200

// ── Types ─────────────────────────────────────────────────────────────

export interface DiffSpan {
  text: string
  highlighted: boolean
}

export type DiffLineData =
  | { kind: 'added'; text: string; spans?: DiffSpan[] }
  | { kind: 'removed'; text: string; spans?: DiffSpan[] }
  | { kind: 'context'; text: string }
  | { kind: 'divider' }

export interface EditHunk {
  oldStr: string
  newStr: string
}

// ── LCS helpers ───────────────────────────────────────────────────────

/**
 * Compute the LCS length table for two arrays.
 * Returns a (m+1)×(n+1) DP table.
 */
function lcsTable<T>(
  a: readonly T[],
  b: readonly T[],
  eq: (x: T, y: T) => boolean
): number[][] {
  const m = a.length
  const n = b.length
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  )
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = eq(a[i - 1], b[j - 1])
        ? dp[i - 1][j - 1] + 1
        : Math.max(dp[i - 1][j], dp[i][j - 1])
    }
  }
  return dp
}

type DiffOp<T> = { kind: 'keep' | 'remove' | 'add'; value: T }

/**
 * Backtrack the LCS table to produce an ordered list of diff operations.
 */
function diffFromLcs<T>(
  a: readonly T[],
  b: readonly T[],
  dp: number[][],
  eq: (x: T, y: T) => boolean
): DiffOp<T>[] {
  const result: DiffOp<T>[] = []
  let i = a.length
  let j = b.length

  while (i > 0 && j > 0) {
    if (eq(a[i - 1], b[j - 1])) {
      result.push({ kind: 'keep', value: a[i - 1] })
      i--
      j--
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      result.push({ kind: 'remove', value: a[i - 1] })
      i--
    } else {
      result.push({ kind: 'add', value: b[j - 1] })
      j--
    }
  }
  while (i > 0) {
    result.push({ kind: 'remove', value: a[--i] })
  }
  while (j > 0) {
    result.push({ kind: 'add', value: b[--j] })
  }

  return result.reverse()
}

// ── Word-level diff ─────────────────────────────────────────────────

/** Split a line into alternating word and whitespace tokens. */
function tokenize(line: string): string[] {
  return line.match(/\S+|\s+/g) ?? []
}

/**
 * Compute word-level diff spans for a removed/added line pair.
 * Returns separate span arrays for the removed and added sides,
 * where `highlighted: true` marks the specific changed tokens.
 */
function computeWordDiff(
  oldLine: string,
  newLine: string
): { removed: DiffSpan[]; added: DiffSpan[] } {
  const oldTokens = tokenize(oldLine)
  const newTokens = tokenize(newLine)

  // Guard against pathologically large lines
  if (oldTokens.length + newTokens.length > LCS_TOKEN_LIMIT) {
    return {
      removed: [{ text: oldLine, highlighted: true }],
      added: [{ text: newLine, highlighted: true }]
    }
  }

  const eq = (a: string, b: string): boolean => a === b
  const dp = lcsTable(oldTokens, newTokens, eq)
  const ops = diffFromLcs(oldTokens, newTokens, dp, eq)

  const removedSpans: DiffSpan[] = []
  const addedSpans: DiffSpan[] = []

  for (const op of ops) {
    if (op.kind === 'keep') {
      removedSpans.push({ text: op.value, highlighted: false })
      addedSpans.push({ text: op.value, highlighted: false })
    } else if (op.kind === 'remove') {
      removedSpans.push({ text: op.value, highlighted: true })
    } else {
      addedSpans.push({ text: op.value, highlighted: true })
    }
  }

  return { removed: removedSpans, added: addedSpans }
}

// ── Build diff lines ────────────────────────────────────────────────

/** Simple fallback: all old lines removed, all new lines added. */
function buildSimpleDiffLines(oldStr: string, newStr: string): DiffLineData[] {
  const lines: DiffLineData[] = []
  const removedLines = oldStr === '' ? [] : oldStr.split('\n')
  const addedLines = newStr === '' ? [] : newStr.split('\n')
  for (const l of removedLines) lines.push({ kind: 'removed', text: l })
  for (const l of addedLines) lines.push({ kind: 'added', text: l })
  return lines
}

/**
 * Build a flat list of diff lines from an old/new string pair using
 * LCS to find context lines and word-level diff for changed pairs.
 */
function buildDiffLines(oldStr: string, newStr: string): DiffLineData[] {
  const oldLines = oldStr === '' ? [] : oldStr.split('\n')
  const newLines = newStr === '' ? [] : newStr.split('\n')

  // Fast paths
  if (oldLines.length === 0 && newLines.length === 0) return []
  if (oldLines.length === 0)
    return newLines.map((l) => ({ kind: 'added' as const, text: l }))
  if (newLines.length === 0)
    return oldLines.map((l) => ({ kind: 'removed' as const, text: l }))

  // Fall back for very large diffs to keep UI responsive
  if (oldLines.length + newLines.length > LCS_LINE_LIMIT) {
    return buildSimpleDiffLines(oldStr, newStr)
  }

  const eq = (a: string, b: string): boolean => a === b
  const dp = lcsTable(oldLines, newLines, eq)
  const ops = diffFromLcs(oldLines, newLines, dp, eq)

  const result: DiffLineData[] = []
  let idx = 0

  while (idx < ops.length) {
    const op = ops[idx]

    if (op.kind === 'keep') {
      result.push({ kind: 'context', text: op.value })
      idx++
      continue
    }

    // Collect consecutive removes and adds
    const removes: string[] = []
    const adds: string[] = []

    while (idx < ops.length && ops[idx].kind === 'remove') {
      removes.push(ops[idx].value)
      idx++
    }
    while (idx < ops.length && ops[idx].kind === 'add') {
      adds.push(ops[idx].value)
      idx++
    }

    // Pair up removes and adds for word-level diff
    const paired = Math.min(removes.length, adds.length)
    for (let p = 0; p < paired; p++) {
      const wordDiff = computeWordDiff(removes[p], adds[p])
      result.push({
        kind: 'removed',
        text: removes[p],
        spans: wordDiff.removed
      })
      result.push({ kind: 'added', text: adds[p], spans: wordDiff.added })
    }

    // Remaining unpaired lines (pure additions or deletions)
    for (let p = paired; p < removes.length; p++) {
      result.push({ kind: 'removed', text: removes[p] })
    }
    for (let p = paired; p < adds.length; p++) {
      result.push({ kind: 'added', text: adds[p] })
    }
  }

  return result
}

// ── DiffLineRow ───────────────────────────────────────────────────────

const DiffLineRow: React.FC<{ data: DiffLineData }> = memo(
  ({ data }) => {
    if (data.kind === 'divider') {
      return <View style={diffStyles.hunkDivider} />
    }

    const isAdded = data.kind === 'added'
    const isRemoved = data.kind === 'removed'
    const spans =
      data.kind === 'added' || data.kind === 'removed' ? data.spans : undefined

    return (
      <View
        style={[
          diffStyles.line,
          isAdded && diffStyles.lineAdded,
          isRemoved && diffStyles.lineRemoved
        ]}
        accessibilityLabel={`${isAdded ? 'Added' : isRemoved ? 'Removed' : 'Context'}: ${data.text}`}
      >
        <Text
          style={[
            diffStyles.lineGutter,
            isAdded
              ? diffStyles.gutterAdded
              : isRemoved
                ? diffStyles.gutterRemoved
                : diffStyles.gutterContext
          ]}
        >
          {isAdded ? '+' : isRemoved ? '-' : ' '}
        </Text>
        {spans && spans.length > 0 ? (
          <Text
            style={[
              diffStyles.lineText,
              isAdded ? diffStyles.textAdded : diffStyles.textRemoved
            ]}
          >
            {spans.map((span, i) =>
              span.highlighted ? (
                <Text
                  key={i}
                  style={
                    isAdded
                      ? diffStyles.wordHighlightAdded
                      : diffStyles.wordHighlightRemoved
                  }
                >
                  {span.text}
                </Text>
              ) : (
                span.text
              )
            )}
          </Text>
        ) : (
          <Text
            style={[
              diffStyles.lineText,
              isAdded
                ? diffStyles.textAdded
                : isRemoved
                  ? diffStyles.textRemoved
                  : diffStyles.textContext
            ]}
          >
            {data.text}
          </Text>
        )}
      </View>
    )
  },
  (prev, next) => {
    const a = prev.data
    const b = next.data
    if (a.kind !== b.kind) return false
    if (a.kind === 'divider') return true
    if (b.kind === 'divider') return true
    if ((a as { text: string }).text !== (b as { text: string }).text)
      return false
    if (a.kind === 'added' || a.kind === 'removed') {
      return (
        (a as { spans?: DiffSpan[] }).spans ===
        (b as { spans?: DiffSpan[] }).spans
      )
    }
    return true
  }
)

// ── DiffBlock ─────────────────────────────────────────────────────────

const DiffBlock: React.FC<{
  hunks: EditHunk[]
  fileName?: string
  previewLines?: number
}> = ({ hunks, fileName, previewLines = DIFF_PREVIEW_LINES }) => {
  const [expanded, setExpanded] = useState(false)

  const { allLines, parseError } = useMemo<{
    allLines: DiffLineData[]
    parseError: boolean
  }>(() => {
    try {
      const result: DiffLineData[] = []
      for (let i = 0; i < hunks.length; i++) {
        if (i > 0) result.push({ kind: 'divider' })
        result.push(...buildDiffLines(hunks[i].oldStr, hunks[i].newStr))
      }
      return { allLines: result, parseError: false }
    } catch {
      // Malformed diff — fall back to raw text so content isn't lost
      return { allLines: [], parseError: true }
    }
  }, [hunks])

  const rawFallbackText = useMemo(() => {
    if (!parseError) return ''
    return hunks
      .map((h, i) => {
        const parts: string[] = []
        if (hunks.length > 1) parts.push(`--- hunk ${i + 1} ---`)
        if (h.oldStr) parts.push(h.oldStr)
        if (h.newStr) parts.push(h.newStr)
        return parts.join('\n')
      })
      .join('\n\n')
  }, [hunks, parseError])

  const stats = useMemo(() => {
    let added = 0
    let removed = 0
    for (const l of allLines) {
      if (l.kind === 'added') added++
      else if (l.kind === 'removed') removed++
    }
    return { added, removed }
  }, [allLines])

  const isTruncated = !expanded && allLines.length > previewLines

  // Build copy text as unified diff
  const copyText = useMemo(() => {
    return allLines
      .map((l) => {
        if (l.kind === 'divider') return '---'
        const prefix =
          l.kind === 'added' ? '+' : l.kind === 'removed' ? '-' : ' '
        return `${prefix}${l.text}`
      })
      .join('\n')
  }, [allLines])

  if (parseError) {
    return (
      <View style={diffStyles.block}>
        <View style={diffStyles.blockHeader}>
          <View style={diffStyles.statsRow}>
            {fileName ? (
              <Text style={diffStyles.blockHeaderLabel} numberOfLines={1}>
                {fileName}
              </Text>
            ) : null}
            <Text style={diffStyles.parseErrorLabel}>parse error</Text>
          </View>
          <CopyButton content={rawFallbackText} />
        </View>
        <View style={diffStyles.linesWrap}>
          <Text style={diffStyles.rawFallbackText} selectable>
            {rawFallbackText}
          </Text>
        </View>
      </View>
    )
  }

  return (
    <View style={diffStyles.block}>
      <View style={diffStyles.blockHeader}>
        <View style={diffStyles.statsRow}>
          {fileName ? (
            <Text style={diffStyles.blockHeaderLabel} numberOfLines={1}>
              {fileName}
            </Text>
          ) : null}
          {stats.removed > 0 && (
            <Text style={diffStyles.statRemoved}>−{stats.removed}</Text>
          )}
          {stats.added > 0 && (
            <Text style={diffStyles.statAdded}>+{stats.added}</Text>
          )}
        </View>
        <CopyButton content={copyText} />
      </View>

      <View style={diffStyles.linesWrap}>
        {allLines.slice(0, previewLines).map((line, i) => (
          <DiffLineRow key={i} data={line} />
        ))}
        {expanded && allLines.length > previewLines && (
          <Reanimated.View entering={FadeIn.duration(250)}>
            {allLines.slice(previewLines).map((line, i) => (
              <DiffLineRow key={previewLines + i} data={line} />
            ))}
          </Reanimated.View>
        )}
      </View>

      {isTruncated && (
        <TouchableOpacity
          onPress={() => {
            hapticLight()
            setExpanded(true)
          }}
          style={diffStyles.truncatedBadge}
        >
          <Text style={diffStyles.truncatedText}>
            +{allLines.length - previewLines} more lines — tap to expand
          </Text>
        </TouchableOpacity>
      )}
    </View>
  )
}

// ── Styles ─────────────────────────────────────────────────────────────

const diffStyles = StyleSheet.create({
  block: {
    backgroundColor: C.bg,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: C.border,
    overflow: 'hidden',
    marginTop: 4
  },
  blockHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
    backgroundColor: C.surfaceLight
  },
  blockHeaderLabel: {
    fontSize: 9,
    fontWeight: '600',
    color: C.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    fontFamily: MonoFont
  },
  linesWrap: {
    paddingVertical: 4
  },
  hunkDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: C.border,
    marginVertical: 2,
    marginHorizontal: 8
  },
  line: {
    flexDirection: 'row',
    paddingHorizontal: 4,
    paddingVertical: 1
  },
  lineAdded: {
    backgroundColor: C.diffAddedBg
  },
  lineRemoved: {
    backgroundColor: C.diffRemovedBg
  },
  lineGutter: {
    width: 14,
    fontFamily: MonoFont,
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '600',
    flexShrink: 0
  },
  gutterAdded: { color: C.success },
  gutterRemoved: { color: C.error },
  gutterContext: { color: C.textMuted },
  lineText: {
    fontFamily: MonoFont,
    fontSize: 11,
    lineHeight: 16,
    flex: 1
  },
  textAdded: { color: C.diffAddedText },
  textRemoved: { color: C.diffRemovedText },
  textContext: { color: C.textSecondary },
  // Word-level inline highlights for changed tokens
  wordHighlightAdded: {
    backgroundColor: C.diffAddedHighlightBg,
    color: C.diffAddedHighlightText,
    borderRadius: 2
  },
  wordHighlightRemoved: {
    backgroundColor: C.diffRemovedHighlightBg,
    color: C.diffRemovedHighlightText,
    borderRadius: 2
  },
  truncatedBadge: {
    marginTop: 4,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border,
    alignItems: 'center'
  },
  truncatedText: {
    fontSize: 10,
    color: C.accent,
    fontStyle: 'italic'
  },
  multiHunkLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: C.textMuted,
    fontFamily: MonoFont,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: 2
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center'
  },
  statAdded: {
    fontSize: 9,
    fontWeight: '700',
    color: C.success,
    fontFamily: MonoFont
  },
  statRemoved: {
    fontSize: 9,
    fontWeight: '700',
    color: C.error,
    fontFamily: MonoFont
  },
  parseErrorLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: C.warning,
    fontFamily: MonoFont,
    textTransform: 'uppercase',
    letterSpacing: 0.6
  },
  rawFallbackText: {
    fontFamily: MonoFont,
    fontSize: 11,
    lineHeight: 16,
    color: C.textSecondary,
    paddingHorizontal: 8,
    paddingVertical: 4
  }
})

export default DiffBlock
