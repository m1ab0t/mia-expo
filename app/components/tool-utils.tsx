/**
 * Shared utility functions used by both CompactToolExecution.tsx and
 * tool-details.tsx. Extracted to break the circular dependency between
 * those two files.
 */

import React from 'react'
import { View } from 'react-native'
import {
  Terminal,
  FileText,
  FilePlus,
  Search,
  FolderOpen,
  ListTodo,
  Cpu,
  GitBranch,
  Globe,
  Bot,
  BookOpen,
  ScanSearch
} from 'lucide-react-native'
import { C } from './Colors'
import type { ToolExecution } from './Types'
import { parseTodos, getTodoProgress } from './TodoToolExecution'

// ── Path helpers ──────────────────────────────────────────────────────

export function basename(path: string): string {
  const parts = path.replace(/\\/g, '/').split('/')
  return parts[parts.length - 1] || path
}

// ── Input/result parsers ──────────────────────────────────────────────

export function parseToolInput(input?: string): Record<string, unknown> | null {
  if (!input) return null
  try {
    const parsed = JSON.parse(input)
    return typeof parsed === 'object' && parsed !== null ? parsed : null
  } catch {
    return null
  }
}

/**
 * Parse XML-like read tool results from opencode plugin.
 * Format: <path>...</path><type>...</type><content>...</content>
 * Returns extracted content and path, or null if not in XML format.
 */
export function parseXMLToolResult(
  result: string
): { path: string; content: string } | null {
  const pathMatch = result.match(/<path>([\s\S]*?)<\/path>/)
  const contentMatch = result.match(/<content>([\s\S]*?)<\/content>/)
  if (!pathMatch && !contentMatch) return null
  return {
    path: pathMatch?.[1]?.trim() || '',
    content: contentMatch?.[1] || ''
  }
}

// ── Per-tool colour palette ───────────────────────────────────────────

const TOOL_COLORS: Record<string, string> = {
  bash: '#F97316', // orange
  read: '#60A5FA', // blue
  write: '#34D399', // emerald
  edit: '#A78BFA', // violet
  multiedit: '#A78BFA', // violet
  glob: '#22D3EE', // cyan
  grep: '#22D3EE', // cyan
  ls: '#94A3B8', // slate
  todowrite: '#FBBF24', // amber
  webfetch: '#818CF8', // indigo
  websearch: '#818CF8', // indigo
  task: '#2DD4BF', // teal
  notebookedit: '#F472B6' // pink
}

export function getToolColor(type: string): string {
  return TOOL_COLORS[type] ?? C.accent
}

const ICON_SIZE = 13
const ICON_STROKE = 2

export function getToolIcon(type: string, size = ICON_SIZE): React.ReactNode {
  const color = getToolColor(type)
  switch (type) {
    case 'bash':
      return <Terminal size={size} color={color} strokeWidth={ICON_STROKE} />
    case 'read':
      return <FileText size={size} color={color} strokeWidth={ICON_STROKE} />
    case 'write':
      return <FilePlus size={size} color={color} strokeWidth={ICON_STROKE} />
    case 'edit':
    case 'multiedit':
      return <GitBranch size={size} color={color} strokeWidth={ICON_STROKE} />
    case 'glob':
    case 'grep':
      return <Search size={size} color={color} strokeWidth={ICON_STROKE} />
    case 'ls':
      return <FolderOpen size={size} color={color} strokeWidth={ICON_STROKE} />
    case 'todowrite':
      return <ListTodo size={size} color={color} strokeWidth={ICON_STROKE} />
    case 'webfetch':
      return <Globe size={size} color={color} strokeWidth={ICON_STROKE} />
    case 'websearch':
      return <ScanSearch size={size} color={color} strokeWidth={ICON_STROKE} />
    case 'task':
      return <Bot size={size} color={color} strokeWidth={ICON_STROKE} />
    case 'notebookedit':
      return <BookOpen size={size} color={color} strokeWidth={ICON_STROKE} />
    default:
      return <Cpu size={size} color={color} strokeWidth={ICON_STROKE} />
  }
}

// ── Tool icon box (tinted background) ────────────────────────────────

export const ToolIconBox = React.memo<{ type: string }>(function ToolIconBox({
  type
}) {
  const color = getToolColor(type)
  return (
    <View
      style={{
        width: 24,
        height: 24,
        borderRadius: 5,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        backgroundColor: `${color}1a`
      }}
    >
      {getToolIcon(type)}
    </View>
  )
})

// ── URL helper ────────────────────────────────────────────────────────

export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url.length > 40 ? url.substring(0, 40) + '…' : url
  }
}

// ── Tool summary ──────────────────────────────────────────────────────

export function getToolSummary(tool: ToolExecution): string {
  const input = parseToolInput(tool.toolInput)
  switch (tool.type) {
    case 'bash': {
      const desc = (input?.description as string) || ''
      const cmd = tool.command || (input?.command as string) || ''
      const text = desc || cmd
      return text
        ? text.substring(0, 60) + (text.length > 60 ? '…' : '')
        : 'Bash'
    }
    case 'read': {
      const xmlResult = tool.toolResult
        ? parseXMLToolResult(tool.toolResult)
        : null
      const fp =
        tool.filePath ||
        (input?.file_path as string) ||
        (input?.filePath as string) ||
        xmlResult?.path ||
        ''
      const offset = input?.offset as number | undefined
      const limit = input?.limit as number | undefined
      const name = fp ? basename(fp) : 'Read'
      if (offset !== undefined || limit !== undefined) {
        const from = offset ?? 1
        const to = limit !== undefined ? from + limit - 1 : '…'
        return `${name}  [${from}–${to}]`
      }
      return name
    }
    case 'write': {
      const fp =
        tool.filePath ||
        (input?.file_path as string) ||
        (input?.filePath as string) ||
        (input?.path as string) ||
        ''
      return fp ? basename(fp) : 'Write'
    }
    case 'edit': {
      const op = input?.operation as Record<string, unknown> | undefined
      const fp =
        tool.filePath ||
        (input?.file_path as string) ||
        (input?.filePath as string) ||
        (op?.path as string) ||
        (input?.path as string) ||
        ''
      return fp ? basename(fp) : 'Edit'
    }
    case 'multiedit': {
      const fp =
        tool.filePath ||
        (input?.file_path as string) ||
        (input?.filePath as string) ||
        ''
      const edits = input?.edits
      const count = Array.isArray(edits) ? edits.length : 0
      const name = fp ? basename(fp) : 'Edit'
      return count > 1 ? `${name}  ×${count}` : name
    }
    case 'glob':
      return (input?.pattern as string) || 'Glob'
    case 'grep': {
      const p = (input?.pattern as string) || ''
      const path = (input?.path as string) || ''
      return p ? (path ? `/${p}/ in ${basename(path)}` : `/${p}/`) : 'Grep'
    }
    case 'ls': {
      const dp = (input?.path as string) || tool.filePath || ''
      return dp ? basename(dp) : 'LS'
    }
    case 'todowrite': {
      const todos = parseTodos(tool.toolInput)
      const { completed, total } = getTodoProgress(todos)
      return total > 0 ? `${completed}/${total} tasks` : 'Tasks'
    }
    case 'webfetch': {
      const url = (input?.url as string) || ''
      return url ? extractDomain(url) : 'Fetch'
    }
    case 'websearch': {
      const q = (input?.query as string) || ''
      return q ? q.substring(0, 60) + (q.length > 60 ? '…' : '') : 'Search'
    }
    case 'task': {
      const desc = (input?.description as string) || ''
      return desc
        ? desc.substring(0, 60) + (desc.length > 60 ? '…' : '')
        : 'Agent task'
    }
    case 'notebookedit': {
      const nb = (input?.notebook_path as string) || ''
      const cell = input?.cell_number as number | undefined
      const name = nb ? basename(nb) : 'Notebook'
      return cell !== undefined ? `${name}  cell ${cell}` : name
    }
    default: {
      const label =
        (input?.description as string) ||
        (input?.query as string) ||
        (input?.url as string) ||
        (input?.message as string) ||
        (input?.title as string) ||
        (input?.name as string) ||
        (input?.prompt as string)
      if (label) return label.substring(0, 60) + (label.length > 60 ? '…' : '')
      return tool.type.charAt(0).toUpperCase() + tool.type.slice(1)
    }
  }
}
