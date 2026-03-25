/**
 * FileTreeView — collapsible file-system tree for Glob / LS tool results.
 *
 * Parses newline-separated paths into an interactive tree with folder/file
 * icons. Extracted from CompactToolExecution.tsx to keep that file focused on
 * the per-tool pill rendering logic.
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
import {
  ChevronDown,
  ChevronRight,
  FolderOpen,
  FileText
} from 'lucide-react-native'
import CopyButton from './CopyButton'
import { C } from './Colors'
import { hapticLight } from './Utils'

// ── Types ──────────────────────────────────────────────────────────────

interface FileTreeNode {
  name: string
  /** Reconstructed full relative path (for copy). */
  path: string
  children: Map<string, FileTreeNode>
  isFile: boolean
}

// ── Logic ──────────────────────────────────────────────────────────────

function buildFileTree(paths: string[]): FileTreeNode {
  const root: FileTreeNode = {
    name: '',
    path: '',
    children: new Map(),
    isFile: false
  }
  for (const rawPath of paths) {
    const p = rawPath.trim()
    if (!p) continue
    const parts = p.split('/')
    let current = root
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]
      if (!part) continue
      const isLast = i === parts.length - 1
      if (!current.children.has(part)) {
        current.children.set(part, {
          name: part,
          path: parts.slice(0, i + 1).join('/'),
          children: new Map(),
          isFile: isLast
        })
      } else if (isLast) {
        const existing = current.children.get(part)!
        if (existing.children.size === 0) {
          existing.isFile = true
        }
      }
      current = current.children.get(part)!
    }
  }
  return root
}

/** Sort: folders first, then files — each group alphabetical. */
function sortedTreeChildren(node: FileTreeNode): FileTreeNode[] {
  return Array.from(node.children.values()).sort((a, b) => {
    const aFolder = !a.isFile || a.children.size > 0
    const bFolder = !b.isFile || b.children.size > 0
    if (aFolder && !bFolder) return -1
    if (!aFolder && bFolder) return 1
    return a.name.localeCompare(b.name)
  })
}

// ── Constants ─────────────────────────────────────────────────────────

const TREE_INDENT = 12
const TREE_ICON_SIZE = 11
const FILE_TREE_MAX_ROOTS = 30

// ── FileTreeNodeView ──────────────────────────────────────────────────

const FileTreeNodeView: React.FC<{
  node: FileTreeNode
  depth: number
  startExpanded: boolean
}> = ({ node, depth, startExpanded }) => {
  const isFolder = !node.isFile || node.children.size > 0
  const [collapsed, setCollapsed] = useState(!startExpanded && depth > 0)
  const children = useMemo(() => sortedTreeChildren(node), [node])

  return (
    <View>
      <TouchableOpacity
        style={[treeStyles.row, { paddingLeft: 8 + depth * TREE_INDENT }]}
        onPress={
          isFolder
            ? () => {
                hapticLight()
                setCollapsed((c) => !c)
              }
            : undefined
        }
        activeOpacity={isFolder ? 0.7 : 1}
        disabled={!isFolder}
        accessibilityRole={isFolder ? 'button' : 'text'}
        accessibilityLabel={
          isFolder
            ? `${node.name} folder, ${collapsed ? 'collapsed' : 'expanded'}`
            : node.name
        }
        accessibilityHint={isFolder ? 'Double tap to toggle' : undefined}
      >
        {isFolder ? (
          <View style={treeStyles.folderIconRow}>
            {collapsed ? (
              <ChevronRight size={9} color={C.textMuted} strokeWidth={2.5} />
            ) : (
              <ChevronDown size={9} color={C.textMuted} strokeWidth={2.5} />
            )}
            <FolderOpen
              size={TREE_ICON_SIZE}
              color={C.accent}
              strokeWidth={1.5}
            />
          </View>
        ) : (
          <FileText
            size={TREE_ICON_SIZE}
            color={C.textMuted}
            strokeWidth={1.5}
            style={treeStyles.fileIcon}
          />
        )}
        <Text
          style={[treeStyles.nodeName, isFolder && treeStyles.folderName]}
          numberOfLines={1}
        >
          {node.name}
        </Text>
        {!isFolder && <CopyButton content={node.path} />}
      </TouchableOpacity>

      {isFolder && !collapsed ? (
        <Reanimated.View entering={FadeIn.duration(200)}>
          {children.map((child) => (
            <FileTreeNodeView
              key={child.name}
              node={child}
              depth={depth + 1}
              startExpanded={startExpanded}
            />
          ))}
        </Reanimated.View>
      ) : null}
    </View>
  )
}

// ── FileTreeView ──────────────────────────────────────────────────────

export const FileTreeView: React.FC<{
  content: string
  label?: string
  /** Message shown when the content yields no paths. Defaults to 'No files'. */
  emptyMessage?: string
}> = ({ content, label, emptyMessage = 'No files' }) => {
  const paths = useMemo(
    () =>
      content
        .split('\n')
        .map((p) => p.trim())
        .filter(Boolean),
    [content]
  )

  const root = useMemo(() => buildFileTree(paths), [paths])
  const topChildren = useMemo(() => sortedTreeChildren(root), [root])

  const [showAll, setShowAll] = useState(false)

  const visibleChildren = showAll
    ? topChildren
    : topChildren.slice(0, FILE_TREE_MAX_ROOTS)
  const hiddenCount = topChildren.length - FILE_TREE_MAX_ROOTS

  if (paths.length === 0) {
    return (
      <View style={treeStyles.container}>
        {label !== undefined && (
          <View style={treeStyles.header}>
            <View style={treeStyles.headerLeft}>
              <Text style={treeStyles.headerLabel}>{label}</Text>
              <Text style={treeStyles.pathCount}>0 paths</Text>
            </View>
          </View>
        )}
        <View style={treeStyles.emptyBody}>
          <Text style={treeStyles.emptyText}>{emptyMessage}</Text>
        </View>
      </View>
    )
  }

  // Auto-expand top-level if there's only a small number of root entries
  const startExpanded = topChildren.length <= 4

  return (
    <View style={treeStyles.container}>
      {/* Header */}
      <View style={treeStyles.header}>
        <View style={treeStyles.headerLeft}>
          {label !== undefined && (
            <Text style={treeStyles.headerLabel}>{label}</Text>
          )}
          <Text style={treeStyles.pathCount}>
            {paths.length} {paths.length === 1 ? 'path' : 'paths'}
          </Text>
        </View>
        <CopyButton content={content} />
      </View>

      {/* Tree nodes */}
      <View style={treeStyles.treeBody}>
        {visibleChildren.map((node) => (
          <FileTreeNodeView
            key={node.name}
            node={node}
            depth={0}
            startExpanded={startExpanded}
          />
        ))}
      </View>

      {!showAll && hiddenCount > 0 && (
        <TouchableOpacity
          style={treeStyles.showMoreBtn}
          onPress={() => {
            hapticLight()
            setShowAll(true)
          }}
          activeOpacity={0.7}
        >
          <Text style={treeStyles.showMoreText}>
            +{hiddenCount} more — tap to expand
          </Text>
        </TouchableOpacity>
      )}
    </View>
  )
}

// ── Styles ────────────────────────────────────────────────────────────

const treeStyles = StyleSheet.create({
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
    fontWeight: '600',
    color: C.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace'
  },
  pathCount: {
    fontSize: 9,
    color: C.textMuted,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace'
  },
  treeBody: {
    paddingVertical: 4,
    paddingRight: 4
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 3,
    gap: 4,
    minHeight: 24
  },
  folderIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2
  },
  fileIcon: {
    marginLeft: 11
  },
  nodeName: {
    fontSize: 11,
    color: C.textSecondary,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    flex: 1,
    flexShrink: 1
  },
  folderName: {
    color: C.textPrimary,
    fontWeight: '600'
  },
  showMoreBtn: {
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border,
    alignItems: 'center'
  },
  showMoreText: {
    fontSize: 10,
    color: C.accent,
    fontStyle: 'italic'
  },
  emptyBody: {
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center' as const
  },
  emptyText: {
    fontSize: 11,
    color: C.textMuted,
    fontStyle: 'italic' as const,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace'
  }
})
