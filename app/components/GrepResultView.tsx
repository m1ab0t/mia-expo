/**
 * GrepResultView
 *
 * Parses standard grep output (file:line:content or file:content) into a
 * grouped, collapsible, match-highlighted view.
 *
 * Extracted from CompactToolExecution.tsx to keep that file maintainable.
 * When the output cannot be parsed as grep format, `fallbackRenderer` is
 * called so callers can supply their own plain-text / syntax-highlighted view.
 */

import React, { useMemo, useState } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform
} from 'react-native'
import Reanimated, { FadeIn } from 'react-native-reanimated'
import { ChevronDown, ChevronRight, FileText, Hash } from 'lucide-react-native'
import CopyButton from './CopyButton'
import { C } from './Colors'
import { hapticLight } from './Utils'

// ── Types ─────────────────────────────────────────────────────────────

interface GrepMatch {
  lineNo: number
  content: string
}

interface GrepFileGroup {
  filePath: string
  matches: GrepMatch[]
}

// ── Parser ────────────────────────────────────────────────────────────

function parseGrepOutput(raw: string): GrepFileGroup[] | null {
  const lines = raw.split('\n').filter((l) => l.trim().length > 0)
  if (lines.length === 0) return null

  const fileMap = new Map<string, GrepMatch[]>()
  let parsedCount = 0

  for (const line of lines) {
    const m3 = line.match(/^([^:]+):(\d+):(.*)$/)
    if (m3) {
      const filePath = m3[1] as string
      const lineNo = parseInt(m3[2] as string, 10)
      const content = (m3[3] as string).trim()
      if (!fileMap.has(filePath)) fileMap.set(filePath, [])
      fileMap.get(filePath)!.push({ lineNo, content })
      parsedCount++
      continue
    }

    const m2 = line.match(/^([^:]+):(.+)$/)
    if (m2) {
      const filePath = m2[1] as string
      const content = (m2[2] as string).trim()
      if (!fileMap.has(filePath)) fileMap.set(filePath, [])
      fileMap.get(filePath)!.push({ lineNo: -1, content })
      parsedCount++
      continue
    }
  }

  if (parsedCount < Math.ceil(lines.length * 0.5)) return null
  if (fileMap.size === 0) return null

  return Array.from(fileMap.entries()).map(([filePath, matches]) => ({
    filePath,
    matches
  }))
}

// ── HighlightedLine ───────────────────────────────────────────────────

function HighlightedLine({
  text,
  pattern
}: {
  text: string
  pattern: string
}): React.ReactElement {
  if (!pattern) {
    return <Text style={grepStyles.matchContent}>{text}</Text>
  }

  const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  let regex: RegExp
  try {
    regex = new RegExp(escaped, 'gi')
  } catch {
    return <Text style={grepStyles.matchContent}>{text}</Text>
  }

  const parts: Array<{ text: string; highlight: boolean }> = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ text: text.slice(lastIndex, match.index), highlight: false })
    }
    parts.push({ text: match[0], highlight: true })
    lastIndex = regex.lastIndex
    if (match[0].length === 0) {
      regex.lastIndex++
    }
  }

  if (lastIndex < text.length) {
    parts.push({ text: text.slice(lastIndex), highlight: false })
  }

  if (parts.length === 0) {
    return <Text style={grepStyles.matchContent}>{text}</Text>
  }

  return (
    <Text style={grepStyles.matchContent}>
      {parts.map((p, i) =>
        p.highlight ? (
          <Text key={i} style={grepStyles.matchHighlight}>
            {p.text}
          </Text>
        ) : (
          <Text key={i}>{p.text}</Text>
        )
      )}
    </Text>
  )
}

// ── Constants ─────────────────────────────────────────────────────────

const GREP_MAX_VISIBLE_FILES = 20
const GREP_MAX_VISIBLE_MATCHES = 8

// ── GrepFileGroupView ─────────────────────────────────────────────────

const GrepFileGroupView: React.FC<{
  group: GrepFileGroup
  pattern: string
  startExpanded: boolean
}> = ({ group, pattern, startExpanded }) => {
  const [collapsed, setCollapsed] = useState(!startExpanded)
  const [showAll, setShowAll] = useState(false)

  const visibleMatches = showAll
    ? group.matches
    : group.matches.slice(0, GREP_MAX_VISIBLE_MATCHES)
  const hiddenMatchCount = group.matches.length - GREP_MAX_VISIBLE_MATCHES

  return (
    <View style={grepStyles.fileGroup}>
      <TouchableOpacity
        style={grepStyles.fileHeader}
        onPress={() => {
          hapticLight()
          setCollapsed((c) => !c)
        }}
        activeOpacity={0.7}
        accessibilityRole='button'
        accessibilityLabel={`${group.filePath}, ${group.matches.length} match${group.matches.length === 1 ? '' : 'es'}, ${collapsed ? 'collapsed' : 'expanded'}`}
        accessibilityHint='Double tap to toggle'
      >
        <View style={grepStyles.fileHeaderLeft}>
          {collapsed ? (
            <ChevronRight size={10} color={C.textMuted} strokeWidth={2.5} />
          ) : (
            <ChevronDown size={10} color={C.textMuted} strokeWidth={2.5} />
          )}
          <FileText size={11} color={C.accent} strokeWidth={1.5} />
          <Text style={grepStyles.filePath} numberOfLines={1}>
            {group.filePath}
          </Text>
        </View>
        <View style={grepStyles.fileHeaderRight}>
          <View style={grepStyles.matchCountBadge}>
            <Hash size={8} color={C.textMuted} strokeWidth={2} />
            <Text style={grepStyles.matchCountText}>
              {group.matches.length}
            </Text>
          </View>
          <CopyButton content={group.filePath} />
        </View>
      </TouchableOpacity>

      {!collapsed && (
        <Reanimated.View
          entering={FadeIn.duration(200)}
          style={grepStyles.matchList}
        >
          {visibleMatches.map((match, i) => (
            <View key={i} style={grepStyles.matchRow}>
              {match.lineNo > 0 && (
                <Text style={grepStyles.lineNo}>{match.lineNo}</Text>
              )}
              <View style={grepStyles.matchContentWrap}>
                <HighlightedLine text={match.content} pattern={pattern} />
              </View>
              <CopyButton content={match.content} />
            </View>
          ))}
          {!showAll && hiddenMatchCount > 0 && (
            <TouchableOpacity
              style={grepStyles.showMoreMatches}
              onPress={() => {
                hapticLight()
                setShowAll(true)
              }}
              activeOpacity={0.7}
            >
              <Text style={grepStyles.showMoreMatchesText}>
                +{hiddenMatchCount} more line{hiddenMatchCount === 1 ? '' : 's'}
              </Text>
            </TouchableOpacity>
          )}
        </Reanimated.View>
      )}
    </View>
  )
}

// ── GrepResultView (exported) ─────────────────────────────────────────

export const GrepResultView: React.FC<{
  content: string
  pattern?: string
  /** Called when output cannot be parsed as grep format. */
  fallbackRenderer: (content: string) => React.ReactElement
}> = ({ content, pattern = '', fallbackRenderer }) => {
  const groups = useMemo(() => parseGrepOutput(content), [content])
  const [showAll, setShowAll] = useState(false)

  const totalMatches = useMemo(
    () => (groups ?? []).reduce((sum, g) => sum + g.matches.length, 0),
    [groups]
  )

  if (!groups) {
    return fallbackRenderer(content)
  }

  const visibleGroups = showAll
    ? groups
    : groups.slice(0, GREP_MAX_VISIBLE_FILES)
  const hiddenFileCount = groups.length - GREP_MAX_VISIBLE_FILES

  const startExpanded = groups.length <= 3

  return (
    <View style={grepStyles.container}>
      <View style={grepStyles.header}>
        <View style={grepStyles.headerLeft}>
          <Text style={grepStyles.headerLabel}>Results</Text>
          <Text style={grepStyles.headerStats}>
            {totalMatches} match{totalMatches === 1 ? '' : 'es'} in{' '}
            {groups.length} file{groups.length === 1 ? '' : 's'}
          </Text>
        </View>
        <CopyButton content={content} />
      </View>

      <View style={grepStyles.body}>
        {visibleGroups.map((group) => (
          <GrepFileGroupView
            key={group.filePath}
            group={group}
            pattern={pattern}
            startExpanded={startExpanded}
          />
        ))}
      </View>

      {!showAll && hiddenFileCount > 0 && (
        <TouchableOpacity
          style={grepStyles.showMoreFiles}
          onPress={() => {
            hapticLight()
            setShowAll(true)
          }}
          activeOpacity={0.7}
        >
          <Text style={grepStyles.showMoreFilesText}>
            +{hiddenFileCount} more file{hiddenFileCount === 1 ? '' : 's'} — tap
            to expand
          </Text>
        </TouchableOpacity>
      )}
    </View>
  )
}

// ── Styles ────────────────────────────────────────────────────────────

const MONO = Platform.OS === 'ios' ? 'Menlo' : 'monospace'

const grepStyles = StyleSheet.create({
  container: {
    backgroundColor: C.bg,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: C.border,
    overflow: 'hidden',
    marginTop: 4
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
    backgroundColor: C.surfaceLight
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1
  },
  headerLabel: {
    fontSize: 9,
    fontWeight: '600' as const,
    color: C.textMuted,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.7,
    fontFamily: MONO
  },
  headerStats: {
    fontSize: 9,
    color: C.textMuted,
    fontFamily: MONO
  },
  body: {
    paddingVertical: 2
  },
  fileGroup: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border
  },
  fileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingVertical: 5,
    backgroundColor: C.surfaceLight,
    gap: 4
  },
  fileHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
    overflow: 'hidden'
  },
  fileHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0
  },
  filePath: {
    fontSize: 11,
    color: C.textPrimary,
    fontWeight: '600' as const,
    fontFamily: MONO,
    flex: 1,
    flexShrink: 1
  },
  matchCountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 6,
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.border
  },
  matchCountText: {
    fontSize: 9,
    fontWeight: '600' as const,
    color: C.textMuted,
    fontFamily: MONO
  },
  matchList: {
    paddingHorizontal: 0
  },
  matchRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
    gap: 4,
    minHeight: 22
  },
  lineNo: {
    fontSize: 9,
    color: C.accent,
    fontFamily: MONO,
    minWidth: 28,
    textAlign: 'right',
    paddingTop: 1,
    opacity: 0.8
  },
  matchContentWrap: {
    flex: 1,
    flexShrink: 1
  },
  matchContent: {
    fontSize: 11,
    color: C.textSecondary,
    fontFamily: MONO,
    lineHeight: 16
  },
  matchHighlight: {
    color: C.textPrimary,
    backgroundColor: `${C.accent}26`,
    fontWeight: '600' as const
  },
  showMoreMatches: {
    paddingVertical: 4,
    paddingHorizontal: 6,
    alignItems: 'flex-start'
  },
  showMoreMatchesText: {
    fontSize: 10,
    color: C.accent,
    fontStyle: 'italic'
  },
  showMoreFiles: {
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border,
    alignItems: 'center'
  },
  showMoreFilesText: {
    fontSize: 10,
    color: C.accent,
    fontStyle: 'italic'
  }
})
