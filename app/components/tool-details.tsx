/**
 * Per-tool expanded detail renderers for CompactToolExecution.
 *
 * Extracted from CompactToolExecution.tsx to keep that file focused on
 * the card shell, grouping logic, and interaction (expand/collapse, copy).
 * This module owns the "expanded content" that appears when a tool card
 * is tapped open — syntax-highlighted code blocks, diff views, metadata
 * rows, and the full-screen code modal.
 */

import React, { useMemo, useState } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Modal,
  StyleSheet,
  Platform,
  ActivityIndicator
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Maximize2, X, Bot, GitBranch, FileCode } from 'lucide-react-native'
import CopyButton from './CopyButton'
import { FileTreeView } from './FileTreeView'
import DiffBlock from './DiffBlock'
import type { EditHunk } from './DiffBlock'
import { C } from './Colors'
import { hapticLight } from './Utils'
import type { ToolExecution } from './Types'
import { TodoListContent, parseTodos } from './TodoToolExecution'
import { GrepResultView } from './GrepResultView'
import { ToolErrorBoundary } from './ToolErrorBoundary'
import { highlightCode, type SyntaxToken } from './syntax'
import {
  parseToolInput,
  parseXMLToolResult,
  basename,
  getToolIcon,
  getToolColor,
  getToolSummary
} from './tool-utils'

// ── Helpers (only used by detail renderers) ──────────────────────────

/**
 * Parse a unified diff (V4A / standard) into removed + added strings.
 * Handles Codex apply_patch diffs: lines starting with '-' are removals,
 * '+' are additions, ' ' or bare lines are context (ignored for diff view).
 */
export function parseUnifiedDiff(
  diff: string
): { oldStr: string; newStr: string } | null {
  const lines = diff.split('\n')
  const removed: string[] = []
  const added: string[] = []
  let hasDiffContent = false
  for (const line of lines) {
    if (
      line.startsWith('@@') ||
      line.startsWith('---') ||
      line.startsWith('+++')
    )
      continue
    if (line.startsWith('-')) {
      removed.push(line.slice(1))
      hasDiffContent = true
    } else if (line.startsWith('+')) {
      added.push(line.slice(1))
      hasDiffContent = true
    }
  }
  if (!hasDiffContent) return null
  return { oldStr: removed.join('\n'), newStr: added.join('\n') }
}

export function detectLanguage(toolType: string, filePath?: string): string {
  if (filePath) {
    const ext = filePath.split('.').pop()?.toLowerCase()
    switch (ext) {
      case 'ts':
      case 'tsx':
        return 'typescript'
      case 'js':
      case 'jsx':
        return 'javascript'
      case 'json':
        return 'json'
      case 'py':
        return 'python'
      case 'sh':
      case 'bash':
      case 'zsh':
        return 'bash'
      default:
        break
    }
  }
  switch (toolType) {
    case 'bash':
      return 'bash'
    default:
      return 'plaintext'
  }
}

// ── Syntax-highlighted code renderer ─────────────────────────────────

const HighlightedCode: React.FC<{ code: string; language: string }> = ({
  code,
  language
}) => {
  const tokens = useMemo<SyntaxToken[]>(
    () => highlightCode(code, language),
    [code, language]
  )

  return (
    <Text style={s.codeText}>
      {tokens.map((token, i) => (
        <Text key={i} style={{ color: token.color }}>
          {token.text}
        </Text>
      ))}
    </Text>
  )
}

// ── Full-screen code modal ────────────────────────────────────────────

const CodeModal: React.FC<{
  visible: boolean
  onClose: () => void
  content: string
  language: string
  title?: string
}> = ({ visible, onClose, content, language, title }) => (
  <Modal
    visible={visible}
    animationType='slide'
    onRequestClose={() => {
      hapticLight()
      onClose()
    }}
    statusBarTranslucent
  >
    <SafeAreaView style={modalStyles.safeArea}>
      {/* Header */}
      <View style={modalStyles.header}>
        <Text style={modalStyles.title} numberOfLines={1}>
          {title || language}
        </Text>
        <View style={modalStyles.headerActions}>
          <CopyButton content={content} />
          <TouchableOpacity
            onPress={() => {
              hapticLight()
              onClose()
            }}
            hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
            style={s.iconBtn}
          >
            <X size={16} color={C.textSecondary} strokeWidth={2} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Scrollable code — vertical + horizontal */}
      <ScrollView
        style={modalStyles.vScroll}
        keyboardShouldPersistTaps='handled'
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator
          style={modalStyles.hScroll}
        >
          <View style={modalStyles.codeWrap}>
            <HighlightedCode code={content} language={language} />
          </View>
        </ScrollView>
      </ScrollView>
    </SafeAreaView>
  </Modal>
)

// ── Syntax code block (preview + expand) ─────────────────────────────
// UI shows a truncated preview; copy and full-view use the complete string.

const SyntaxCodeBlock: React.FC<{
  content: string
  language: string
  previewLines?: number
  error?: boolean
  label?: string
}> = ({ content, language, previewLines = 10, error, label }) => {
  const [modalVisible, setModalVisible] = useState(false)

  const lines = content.split('\n')
  const isTruncated = lines.length > previewLines
  const previewContent = isTruncated
    ? lines.slice(0, previewLines).join('\n')
    : content

  return (
    <>
      <View style={[s.codeBlock, error && s.codeBlockError]}>
        {/* Block action bar */}
        <View style={s.codeBlockHeader}>
          {isTruncated && (
            <TouchableOpacity
              onPress={() => {
                hapticLight()
                setModalVisible(true)
              }}
              hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
              style={s.iconBtn}
            >
              <Maximize2 size={11} color={C.textMuted} strokeWidth={2} />
            </TouchableOpacity>
          )}
          <CopyButton content={content} />
        </View>

        {/* Syntax-highlighted preview */}
        <HighlightedCode code={previewContent} language={language} />

        {isTruncated && (
          <TouchableOpacity
            onPress={() => {
              hapticLight()
              setModalVisible(true)
            }}
            style={s.truncatedBadge}
          >
            <Text style={s.truncatedText}>
              +{lines.length - previewLines} more lines — tap to expand
            </Text>
          </TouchableOpacity>
        )}
      </View>

      <CodeModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        content={content}
        language={language}
        title={label}
      />
    </>
  )
}

// ── Generic structured key-value renderer ────────────────────────────
// Used by the default case for unknown tools — renders parsed JSON input
// as labelled rows rather than a raw JSON blob.

/** Fields surfaced at the top of the generic view, in priority order. */
const PRIORITY_FIELDS = [
  'description',
  'query',
  'url',
  'message',
  'title',
  'name',
  'prompt',
  'content'
]

const StructuredKeyValue: React.FC<{ data: Record<string, unknown> }> = ({
  data
}) => {
  const entries = useMemo(() => {
    return Object.entries(data).sort(([a], [b]) => {
      const ai = PRIORITY_FIELDS.indexOf(a)
      const bi = PRIORITY_FIELDS.indexOf(b)
      if (ai >= 0 && bi >= 0) return ai - bi
      if (ai >= 0) return -1
      if (bi >= 0) return 1
      return a.localeCompare(b)
    })
  }, [data])

  return (
    <View style={genericStyles.kvContainer}>
      {entries.map(([key, value]) => {
        const str =
          typeof value === 'string' ? value : JSON.stringify(value, null, 2)
        const isLong = str.length > 80 || str.includes('\n')
        const lang =
          typeof value === 'object' && value !== null ? 'json' : 'plaintext'

        return (
          <View key={key} style={genericStyles.kvRow}>
            <Text style={genericStyles.kvKey}>{key}</Text>
            {isLong ? (
              <SyntaxCodeBlock
                content={str}
                language={lang}
                previewLines={4}
                label={key}
              />
            ) : (
              <Text style={genericStyles.kvValue} numberOfLines={3}>
                {str}
              </Text>
            )}
          </View>
        )
      })}
    </View>
  )
}

// ── Per-tool expanded content ────────────────────────────────────────

export type ToolDetails = {
  icon: React.ReactNode
  summaryLine: string
  expandedContent: React.ReactNode | null
}

export function getToolDetails(tool: ToolExecution): ToolDetails {
  const input = parseToolInput(tool.toolInput)

  switch (tool.type) {
    case 'bash': {
      const cmd = tool.command || (input?.command as string) || ''
      const desc = (input?.description as string) || ''
      return {
        icon: getToolIcon('bash'),
        summaryLine: getToolSummary(tool),
        expandedContent: (
          <View style={s.expandedSection}>
            {cmd ? (
              <SyntaxCodeBlock
                content={cmd}
                language='bash'
                previewLines={3}
                label={desc || 'Command'}
              />
            ) : null}
            {tool.toolResult ? (
              <SyntaxCodeBlock
                content={tool.toolResult}
                language='plaintext'
                previewLines={10}
                error={tool.exitCode !== undefined && tool.exitCode !== 0}
                label='Output'
              />
            ) : tool.status === 'running' ? (
              <View style={s.runningOutputRow}>
                <ActivityIndicator size='small' color={C.textMuted} />
                <Text style={s.noOutputText}>Running…</Text>
              </View>
            ) : (
              <Text style={s.noOutputText}>
                {tool.exitCode !== undefined && tool.exitCode !== 0
                  ? 'Command failed with no output'
                  : 'No output'}
              </Text>
            )}
            {tool.exitCode !== undefined && tool.exitCode !== 0 && (
              <Text style={s.exitCodeBadge}>Exit {tool.exitCode}</Text>
            )}
          </View>
        )
      }
    }

    case 'read': {
      const xmlResult = tool.toolResult
        ? parseXMLToolResult(tool.toolResult)
        : null
      const filePath =
        tool.filePath ||
        (input?.file_path as string) ||
        (input?.filePath as string) ||
        xmlResult?.path ||
        ''
      const displayContent = xmlResult?.content ?? tool.toolResult
      const lang = detectLanguage('read', filePath)
      const offset = input?.offset as number | undefined
      const limit = input?.limit as number | undefined
      const rangeLabel =
        offset !== undefined || limit !== undefined
          ? `lines ${offset ?? 1}–${limit !== undefined ? (offset ?? 1) + limit - 1 : '…'}`
          : null
      return {
        icon: getToolIcon('read'),
        summaryLine: getToolSummary(tool),
        expandedContent: (
          <View style={s.expandedSection}>
            {filePath ? (
              <View style={detailStyles.metaRow}>
                <Text style={s.pathText}>{filePath}</Text>
                {rangeLabel ? (
                  <Text style={detailStyles.rangeTag}>{rangeLabel}</Text>
                ) : null}
              </View>
            ) : null}
            {displayContent !== undefined ? (
              <SyntaxCodeBlock
                content={displayContent || '(empty file)'}
                language={lang}
                previewLines={10}
                label={filePath ? basename(filePath) : 'File'}
              />
            ) : null}
          </View>
        )
      }
    }

    case 'write': {
      const filePath =
        tool.filePath ||
        (input?.file_path as string) ||
        (input?.filePath as string) ||
        (input?.path as string) ||
        ''
      const content = (input?.content as string) || tool.toolInput || ''
      const lang = detectLanguage('write', filePath)
      return {
        icon: getToolIcon('write'),
        summaryLine: getToolSummary(tool),
        expandedContent: (
          <View style={s.expandedSection}>
            {filePath ? <Text style={s.pathText}>{filePath}</Text> : null}
            {content ? (
              <SyntaxCodeBlock
                content={content}
                language={lang}
                previewLines={10}
                label={filePath ? basename(filePath) : 'Content'}
              />
            ) : null}
          </View>
        )
      }
    }

    case 'edit': {
      // Codex apply_patch: operation.path / operation.diff (unified diff)
      const op = input?.operation as Record<string, unknown> | undefined
      const filePath =
        tool.filePath ||
        (input?.file_path as string) ||
        (input?.filePath as string) ||
        (op?.path as string) ||
        (input?.path as string) ||
        ''
      const oldStr =
        (input?.old_string as string) ?? (input?.oldString as string) ?? null
      const newStr =
        (input?.new_string as string) ?? (input?.newString as string) ?? null
      const hasDiff = oldStr !== null || newStr !== null
      // Fallback: parse unified diff from apply_patch / patch tools
      const rawDiff =
        (op?.diff as string) ||
        (input?.diff as string) ||
        (input?.patch as string) ||
        null
      const unifiedDiff = !hasDiff && rawDiff ? parseUnifiedDiff(rawDiff) : null
      return {
        icon: getToolIcon('edit'),
        summaryLine: getToolSummary(tool),
        expandedContent: (
          <View style={s.expandedSection}>
            {filePath ? <Text style={s.pathText}>{filePath}</Text> : null}
            {hasDiff ? (
              <ToolErrorBoundary name='DiffBlock'>
                <DiffBlock
                  hunks={[{ oldStr: oldStr ?? '', newStr: newStr ?? '' }]}
                  fileName={filePath ? basename(filePath) : undefined}
                />
              </ToolErrorBoundary>
            ) : unifiedDiff ? (
              <ToolErrorBoundary name='DiffBlock'>
                <DiffBlock
                  hunks={[unifiedDiff]}
                  fileName={filePath ? basename(filePath) : undefined}
                />
              </ToolErrorBoundary>
            ) : tool.toolInput ? (
              <SyntaxCodeBlock
                content={tool.toolInput}
                language={detectLanguage('edit', filePath)}
                previewLines={10}
                label={filePath ? basename(filePath) : 'Edit'}
              />
            ) : null}
          </View>
        )
      }
    }

    case 'multiedit': {
      const filePath =
        tool.filePath ||
        (input?.file_path as string) ||
        (input?.filePath as string) ||
        ''
      // MultiEdit input shape: { file_path, edits: [{ old_string, new_string }] }
      const editsRaw = input?.edits
      const edits: EditHunk[] | null = Array.isArray(editsRaw)
        ? (editsRaw as Array<Record<string, unknown>>).map((e) => ({
            oldStr: (e.old_string as string) ?? (e.oldString as string) ?? '',
            newStr: (e.new_string as string) ?? (e.newString as string) ?? ''
          }))
        : null
      return {
        icon: getToolIcon('multiedit'),
        summaryLine: getToolSummary(tool),
        expandedContent: (
          <View style={s.expandedSection}>
            {filePath ? <Text style={s.pathText}>{filePath}</Text> : null}
            {edits && edits.length > 0 ? (
              <ToolErrorBoundary name='DiffBlock'>
                <DiffBlock
                  hunks={edits}
                  fileName={filePath ? basename(filePath) : undefined}
                />
              </ToolErrorBoundary>
            ) : tool.toolInput ? (
              <SyntaxCodeBlock
                content={tool.toolInput}
                language={detectLanguage('multiedit', filePath)}
                previewLines={10}
                label={filePath ? basename(filePath) : 'Edit'}
              />
            ) : null}
          </View>
        )
      }
    }

    case 'glob': {
      return {
        icon: getToolIcon('glob'),
        summaryLine: getToolSummary(tool),
        expandedContent: tool.toolResult ? (
          <View style={s.expandedSection}>
            <ToolErrorBoundary name='FileTreeView'>
              <FileTreeView
                content={tool.toolResult}
                label='Matches'
                emptyMessage='No files matched'
              />
            </ToolErrorBoundary>
          </View>
        ) : null
      }
    }

    case 'grep': {
      const grepPattern = (input?.pattern as string) || ''
      return {
        icon: getToolIcon('grep'),
        summaryLine: getToolSummary(tool),
        expandedContent: tool.toolResult ? (
          <View style={s.expandedSection}>
            <ToolErrorBoundary name='GrepResultView'>
              <GrepResultView
                content={tool.toolResult}
                pattern={grepPattern}
                fallbackRenderer={(c) => (
                  <SyntaxCodeBlock
                    content={c}
                    language='plaintext'
                    previewLines={10}
                    label='Results'
                  />
                )}
              />
            </ToolErrorBoundary>
          </View>
        ) : null
      }
    }

    case 'ls': {
      const dirPath = (input?.path as string) || tool.filePath || ''
      return {
        icon: getToolIcon('ls'),
        summaryLine: getToolSummary(tool),
        expandedContent: tool.toolResult ? (
          <View style={s.expandedSection}>
            {dirPath ? <Text style={s.pathText}>{dirPath}</Text> : null}
            <ToolErrorBoundary name='FileTreeView'>
              <FileTreeView
                content={tool.toolResult}
                label='Contents'
                emptyMessage='Empty directory'
              />
            </ToolErrorBoundary>
          </View>
        ) : null
      }
    }

    case 'todowrite': {
      const todos = parseTodos(tool.toolInput)
      // Only auto-complete in_progress items when the tool is done AND no tasks
      // are still pending — otherwise the agent is still working through the list
      // and in_progress items should stay as-is (prevents premature "done" when
      // plugins like opencode send an immediate tool_result acknowledgement).
      const toolDone = tool.status !== 'running'
      const hasPending = todos.some((t) => t.status === 'pending')
      return {
        icon: getToolIcon('todowrite'),
        summaryLine: getToolSummary(tool),
        expandedContent:
          todos.length > 0 ? (
            <ToolErrorBoundary name='TodoList'>
              <TodoListContent
                todos={todos}
                isToolComplete={toolDone && !hasPending}
              />
            </ToolErrorBoundary>
          ) : null
      }
    }

    case 'webfetch': {
      const url = (input?.url as string) || ''
      const prompt = (input?.prompt as string) || ''
      return {
        icon: getToolIcon('webfetch'),
        summaryLine: getToolSummary(tool),
        expandedContent: (
          <View style={s.expandedSection}>
            {url ? (
              <View style={detailStyles.metaRow}>
                <Text style={detailStyles.metaLabel}>URL</Text>
                <Text style={detailStyles.metaValue} numberOfLines={2}>
                  {url}
                </Text>
              </View>
            ) : null}
            {prompt ? (
              <View style={detailStyles.metaRow}>
                <Text style={detailStyles.metaLabel}>PROMPT</Text>
                <Text style={detailStyles.metaValue} numberOfLines={3}>
                  {prompt}
                </Text>
              </View>
            ) : null}
            {tool.toolResult ? (
              <SyntaxCodeBlock
                content={tool.toolResult}
                language='plaintext'
                previewLines={12}
                label='Response'
              />
            ) : null}
          </View>
        )
      }
    }

    case 'websearch': {
      const query = (input?.query as string) || ''
      const allowed = input?.allowed_domains as string[] | undefined
      const blocked = input?.blocked_domains as string[] | undefined
      return {
        icon: getToolIcon('websearch'),
        summaryLine: getToolSummary(tool),
        expandedContent: (
          <View style={s.expandedSection}>
            {query ? (
              <View style={detailStyles.metaRow}>
                <Text style={detailStyles.metaLabel}>QUERY</Text>
                <Text style={detailStyles.metaValue}>{query}</Text>
              </View>
            ) : null}
            {allowed && allowed.length > 0 ? (
              <View style={detailStyles.metaRow}>
                <Text style={detailStyles.metaLabel}>ONLY</Text>
                <Text style={detailStyles.metaValue}>{allowed.join(', ')}</Text>
              </View>
            ) : null}
            {blocked && blocked.length > 0 ? (
              <View style={detailStyles.metaRow}>
                <Text style={detailStyles.metaLabel}>EXCLUDE</Text>
                <Text style={detailStyles.metaValue}>{blocked.join(', ')}</Text>
              </View>
            ) : null}
            {tool.toolResult ? (
              <SyntaxCodeBlock
                content={tool.toolResult}
                language='plaintext'
                previewLines={14}
                label='Results'
              />
            ) : null}
          </View>
        )
      }
    }

    case 'task': {
      const desc = (input?.description as string) || ''
      const subagent = (input?.subagent_type as string) || ''
      const prompt = (input?.prompt as string) || ''
      const model = (input?.model as string) || ''
      const isolation = (input?.isolation as string) || ''
      const toolColor = getToolColor('task')
      return {
        icon: getToolIcon('task'),
        summaryLine: getToolSummary(tool),
        expandedContent: (
          <View style={s.expandedSection}>
            <View style={detailStyles.badgeRow}>
              {subagent ? (
                <View
                  style={[
                    detailStyles.badge,
                    {
                      borderColor: `${toolColor}40`,
                      backgroundColor: `${toolColor}12`
                    }
                  ]}
                >
                  <Bot size={9} color={toolColor} strokeWidth={2} />
                  <Text style={[detailStyles.badgeText, { color: toolColor }]}>
                    {subagent}
                  </Text>
                </View>
              ) : null}
              {isolation === 'worktree' ? (
                <View
                  style={[
                    detailStyles.badge,
                    {
                      borderColor: `${C.warning}40`,
                      backgroundColor: `${C.warning}12`
                    }
                  ]}
                >
                  <GitBranch size={9} color={C.warning} strokeWidth={2} />
                  <Text style={[detailStyles.badgeText, { color: C.warning }]}>
                    worktree
                  </Text>
                </View>
              ) : null}
              {model ? (
                <View style={detailStyles.badge}>
                  <Text style={detailStyles.badgeText}>{model}</Text>
                </View>
              ) : null}
            </View>
            {desc ? (
              <View style={detailStyles.metaRow}>
                <Text style={detailStyles.metaLabel}>TASK</Text>
                <Text style={detailStyles.metaValue}>{desc}</Text>
              </View>
            ) : null}
            {prompt ? (
              <SyntaxCodeBlock
                content={prompt}
                language='plaintext'
                previewLines={6}
                label='Prompt'
              />
            ) : null}
            {tool.toolResult ? (
              <SyntaxCodeBlock
                content={tool.toolResult}
                language='plaintext'
                previewLines={10}
                label='Output'
              />
            ) : null}
          </View>
        )
      }
    }

    case 'notebookedit': {
      const nbPath = (input?.notebook_path as string) || ''
      const newSource = (input?.new_source as string) || ''
      const cellNum = input?.cell_number as number | undefined
      const cellType = (input?.cell_type as string) || 'code'
      const editMode = (input?.edit_mode as string) || 'replace'
      const toolColor = getToolColor('notebookedit')
      const lang = cellType === 'markdown' ? 'plaintext' : 'python'
      return {
        icon: getToolIcon('notebookedit'),
        summaryLine: getToolSummary(tool),
        expandedContent: (
          <View style={s.expandedSection}>
            {nbPath ? <Text style={s.pathText}>{nbPath}</Text> : null}
            <View style={detailStyles.badgeRow}>
              <View
                style={[
                  detailStyles.badge,
                  {
                    borderColor: `${toolColor}40`,
                    backgroundColor: `${toolColor}12`
                  }
                ]}
              >
                <FileCode size={9} color={toolColor} strokeWidth={2} />
                <Text style={[detailStyles.badgeText, { color: toolColor }]}>
                  {cellType}
                </Text>
              </View>
              <View style={detailStyles.badge}>
                <Text style={detailStyles.badgeText}>{editMode}</Text>
              </View>
              {cellNum !== undefined ? (
                <View style={detailStyles.badge}>
                  <Text style={detailStyles.badgeText}>cell {cellNum}</Text>
                </View>
              ) : null}
            </View>
            {newSource ? (
              <SyntaxCodeBlock
                content={newSource}
                language={lang}
                previewLines={10}
                label='Source'
              />
            ) : null}
          </View>
        )
      }
    }

    default: {
      const parsedInput = parseToolInput(tool.toolInput)
      return {
        icon: getToolIcon(tool.type),
        summaryLine: getToolSummary(tool),
        expandedContent:
          tool.toolInput || tool.toolResult ? (
            <View style={s.expandedSection}>
              {parsedInput ? (
                <StructuredKeyValue data={parsedInput} />
              ) : tool.toolInput ? (
                <SyntaxCodeBlock
                  content={tool.toolInput}
                  language='plaintext'
                  previewLines={5}
                  label='Input'
                />
              ) : null}
              {tool.toolResult ? (
                <SyntaxCodeBlock
                  content={tool.toolResult}
                  language='plaintext'
                  previewLines={5}
                  label='Result'
                />
              ) : null}
            </View>
          ) : null
      }
    }
  }
}

// ── Styles ───────────────────────────────────────────────────────────

const MONO = Platform.OS === 'ios' ? 'Menlo' : 'monospace'

/** Styles used by detail renderers and their sub-components. */
const s = StyleSheet.create({
  // ── Expanded content area ────────────────────────────────────────────
  expandedSection: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border,
    gap: 6
  },
  pathText: {
    fontSize: 11,
    color: C.textMuted,
    fontFamily: MONO
  },
  exitCodeBadge: {
    fontSize: 11,
    color: C.error,
    fontWeight: '600'
  },
  runningOutputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  noOutputText: {
    fontSize: 11,
    color: C.textMuted,
    fontFamily: MONO,
    fontStyle: 'italic'
  },

  // ── Code block ───────────────────────────────────────────────────────
  codeBlock: {
    backgroundColor: C.bg,
    borderRadius: 6,
    padding: 8,
    borderWidth: 1,
    borderColor: C.border
  },
  codeBlockError: {
    borderColor: `${C.error}40`
  },
  codeBlockHeader: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6
  },
  iconBtn: {
    padding: 2
  },
  codeText: {
    fontSize: 11,
    color: C.textSecondary,
    fontFamily: MONO,
    lineHeight: 16
  },
  truncatedBadge: {
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border
  },
  truncatedText: {
    fontSize: 10,
    color: C.accent,
    fontStyle: 'italic'
  }
})

/** Metadata label/value rows used by webfetch, websearch, task, etc. */
const detailStyles = StyleSheet.create({
  metaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    flexWrap: 'wrap'
  },
  metaLabel: {
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: C.textMuted,
    fontFamily: MONO,
    marginTop: 2,
    minWidth: 44
  },
  metaValue: {
    flex: 1,
    fontSize: 11,
    color: C.textSecondary,
    fontFamily: MONO,
    lineHeight: 16
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.bg
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '600',
    color: C.textMuted,
    fontFamily: MONO,
    letterSpacing: 0.4
  },
  rangeTag: {
    fontSize: 9,
    color: C.textMuted,
    fontFamily: MONO,
    fontStyle: 'italic',
    marginTop: 2
  }
})

/** Key-value styles for the generic tool fallback. */
const genericStyles = StyleSheet.create({
  kvContainer: {
    gap: 8
  },
  kvRow: {
    gap: 3
  },
  kvKey: {
    fontSize: 9,
    fontWeight: '600',
    color: C.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    fontFamily: MONO
  },
  kvValue: {
    fontSize: 12,
    color: C.textSecondary,
    fontFamily: MONO,
    lineHeight: 17
  }
})

/** Full-screen code modal styles. */
const modalStyles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: C.surface
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
    color: C.textPrimary,
    fontFamily: MONO,
    flex: 1,
    marginRight: 12
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  vScroll: {
    flex: 1,
    backgroundColor: C.bg
  },
  hScroll: {
    flex: 1
  },
  codeWrap: {
    padding: 16,
    minWidth: '100%'
  }
})
