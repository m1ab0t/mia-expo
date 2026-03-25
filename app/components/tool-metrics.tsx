/**
 * tool-metrics.tsx
 *
 * Tool result metric badges shown on collapsed CompactToolExecution headers.
 *
 * Exports:
 *   - ToolMetric  — discriminated union for the four metric kinds
 *   - getToolMetrics  — derives metrics from a ToolExecution
 *   - ToolMetricBadges  — renders a row of compact metric pills
 */

import React from 'react'
import { View, Text, StyleSheet, Platform } from 'react-native'
import { C } from './Colors'
import { parseToolInput, parseXMLToolResult } from './tool-utils'
import { parseUnifiedDiff } from './tool-details'
import type { ToolExecution } from './Types'

// ── Types ─────────────────────────────────────────────────────────────

export type ToolMetric =
  | { kind: 'diff'; added: number; removed: number }
  | { kind: 'lines'; count: number }
  | { kind: 'matches'; count: number }
  | { kind: 'exit'; code: number }

// ── Helpers ───────────────────────────────────────────────────────────

const MONO = Platform.OS === 'ios' ? 'Menlo' : 'monospace'

function countLines(s: string): number {
  if (!s) return 0
  // Count newlines; a trailing newline shouldn't add an empty line
  const n = s.split('\n').length
  return s.endsWith('\n') ? n - 1 : n
}

// ── Metric derivation ─────────────────────────────────────────────────

export function getToolMetrics(tool: ToolExecution): ToolMetric[] {
  const input = parseToolInput(tool.toolInput)
  const metrics: ToolMetric[] = []

  switch (tool.type) {
    case 'bash': {
      if (tool.status !== 'running' && tool.exitCode != null) {
        metrics.push({ kind: 'exit', code: tool.exitCode })
      }
      if (tool.toolResult) {
        const lc = countLines(tool.toolResult)
        if (lc > 0) metrics.push({ kind: 'lines', count: lc })
      }
      break
    }
    case 'edit': {
      const oldStr =
        (input?.old_string as string) ?? (input?.oldString as string) ?? ''
      const newStr =
        (input?.new_string as string) ?? (input?.newString as string) ?? ''
      if (oldStr || newStr) {
        const removed = oldStr ? countLines(oldStr) : 0
        const added = newStr ? countLines(newStr) : 0
        metrics.push({ kind: 'diff', added, removed })
      } else {
        // Fallback: try unified diff from apply_patch / patch tools
        const op = input?.operation as Record<string, unknown> | undefined
        const rawDiff =
          (op?.diff as string) ||
          (input?.diff as string) ||
          (input?.patch as string) ||
          null
        if (rawDiff) {
          const parsed = parseUnifiedDiff(rawDiff)
          if (parsed) {
            metrics.push({
              kind: 'diff',
              added: countLines(parsed.newStr),
              removed: countLines(parsed.oldStr)
            })
          }
        }
      }
      break
    }
    case 'multiedit': {
      const editsRaw = input?.edits
      if (Array.isArray(editsRaw)) {
        let totalAdded = 0
        let totalRemoved = 0
        for (const e of editsRaw as Array<Record<string, unknown>>) {
          const oldS = (e.old_string as string) ?? (e.oldString as string) ?? ''
          const newS = (e.new_string as string) ?? (e.newString as string) ?? ''
          totalRemoved += oldS ? countLines(oldS) : 0
          totalAdded += newS ? countLines(newS) : 0
        }
        if (totalAdded > 0 || totalRemoved > 0) {
          metrics.push({
            kind: 'diff',
            added: totalAdded,
            removed: totalRemoved
          })
        }
      }
      break
    }
    case 'write': {
      const content = (input?.content as string) || ''
      if (content) {
        metrics.push({ kind: 'lines', count: countLines(content) })
      }
      break
    }
    case 'read': {
      if (tool.toolResult) {
        const xmlResult = parseXMLToolResult(tool.toolResult)
        const displayContent = xmlResult?.content ?? tool.toolResult
        if (displayContent) {
          metrics.push({ kind: 'lines', count: countLines(displayContent) })
        }
      }
      break
    }
    case 'glob': {
      if (tool.toolResult) {
        const lc = countLines(tool.toolResult.trim())
        if (lc > 0) metrics.push({ kind: 'matches', count: lc })
      }
      break
    }
    case 'grep': {
      if (tool.toolResult) {
        const lc = countLines(tool.toolResult.trim())
        if (lc > 0) metrics.push({ kind: 'matches', count: lc })
      }
      break
    }
    default:
      break
  }

  return metrics
}

// ── Component ─────────────────────────────────────────────────────────

/** Compact inline badge row showing tool result metrics on the collapsed header. */
export const ToolMetricBadges: React.FC<{ metrics: ToolMetric[] }> = ({
  metrics
}) => {
  if (metrics.length === 0) return null
  return (
    <View style={styles.row}>
      {metrics.map((m, i) => {
        switch (m.kind) {
          case 'diff':
            return (
              <View key={i} style={styles.diffBadge}>
                {m.added > 0 && (
                  <Text style={styles.addedText}>+{m.added}</Text>
                )}
                {m.removed > 0 && (
                  <Text style={styles.removedText}>−{m.removed}</Text>
                )}
                {m.added === 0 && m.removed === 0 && (
                  <Text style={styles.neutralText}>±0</Text>
                )}
              </View>
            )
          case 'lines':
            return (
              <View key={i} style={styles.badge}>
                <Text style={styles.badgeText}>
                  {m.count} {m.count === 1 ? 'ln' : 'ln'}
                </Text>
              </View>
            )
          case 'matches':
            return (
              <View key={i} style={styles.badge}>
                <Text style={styles.badgeText}>
                  {m.count} {m.count === 1 ? 'match' : 'matches'}
                </Text>
              </View>
            )
          case 'exit': {
            const ok = m.code === 0
            return (
              <View
                key={i}
                style={[
                  styles.exitBadge,
                  {
                    backgroundColor: ok ? `${C.success}14` : `${C.error}14`,
                    borderColor: ok ? `${C.success}30` : `${C.error}30`
                  }
                ]}
              >
                <Text
                  style={[styles.exitText, { color: ok ? C.success : C.error }]}
                >
                  {ok ? '✓' : `E${m.code}`}
                </Text>
              </View>
            )
          }
          default:
            return null
        }
      })}
    </View>
  )
}

// ── Styles ────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0
  },
  badge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 8,
    backgroundColor: `${C.accent}14`,
    borderWidth: 1,
    borderColor: `${C.accent}25`
  },
  badgeText: {
    fontSize: 8,
    fontWeight: '600',
    color: C.textMuted,
    fontFamily: MONO,
    letterSpacing: 0.3
  },
  diffBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 8,
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.border
  },
  addedText: {
    fontSize: 8,
    fontWeight: '700',
    color: C.success,
    fontFamily: MONO
  },
  removedText: {
    fontSize: 8,
    fontWeight: '700',
    color: C.error,
    fontFamily: MONO
  },
  neutralText: {
    fontSize: 8,
    fontWeight: '600',
    color: C.textMuted,
    fontFamily: MONO
  },
  exitBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 8,
    borderWidth: 1
  },
  exitText: {
    fontSize: 8,
    fontWeight: '700',
    fontFamily: MONO
  }
})
