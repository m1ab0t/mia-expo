import React, { useState, useCallback, useMemo, type FC } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
  type LayoutChangeEvent
} from 'react-native'
import Reanimated, { FadeIn, FadeOut } from 'react-native-reanimated'
import {
  Trash2,
  Pencil,
  AlertTriangle,
  Pin,
  Archive,
  ArchiveRestore
} from 'lucide-react-native'
import { C } from './Colors'
import type { ConversationLabelColor } from './Colors'
import { hapticLight, hapticWarning } from './Utils'
import type { Conversation } from './Types'

// ── Constants ─────────────────────────────────────────────────────────

const SCREEN = Dimensions.get('window')
const POPOVER_WIDTH = Math.min(SCREEN.width * 0.72, 280)
const SCREEN_PADDING = 16

// ── Props ────────────────────────────────────────────────────────────

type ConversationActionsModalProps = {
  /** The conversation to act on, or null to hide the modal. */
  conversation: Conversation | null
  /** Screen coordinates of the long-press that triggered the popover. */
  anchorPoint: { x: number; y: number } | null
  onClose: () => void
  onRename: (id: string, title: string) => void
  onDelete: (id: string) => void
  onDeleteAll: () => void
  onTogglePin: (id: string) => void
  onToggleArchive: (id: string) => void
  pinnedConversationIds: string[]
  archivedConversationIds: string[]
  conversationColorLabels: Readonly<Record<string, string>>
  onSetColorLabel?: (id: string, color: ConversationLabelColor | null) => void
}

// ── Component ────────────────────────────────────────────────────────

export const ConversationActionsModal: FC<ConversationActionsModalProps> = ({
  conversation,
  anchorPoint,
  onClose,
  onRename,
  onDelete,
  onDeleteAll,
  onTogglePin,
  onToggleArchive,
  pinnedConversationIds,
  archivedConversationIds,
}) => {
  // Internal state machine: default → rename | confirmDelete | confirmDeleteAll
  const [renameMode, setRenameMode] = useState(false)
  const [renameText, setRenameText] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false)
  const [contentHeight, setContentHeight] = useState(0)
  // Keep a stable ref to the conversation being renamed, since the parent
  // sets conversation=null when the menu closes (before rename dialog opens).
  const renameConvIdRef = React.useRef<string | null>(null)

  const closeModal = useCallback((): void => {
    hapticLight()
    setRenameMode(false)
    setRenameText('')
    setConfirmDelete(false)
    setConfirmDeleteAll(false)
    onClose()
  }, [onClose])

  const handleRename = useCallback((): void => {
    const id = renameConvIdRef.current
    if (id && renameText.trim()) {
      hapticLight()
      onRename(id, renameText.trim())
      renameConvIdRef.current = null
      closeModal()
    }
  }, [renameText, onRename, closeModal])

  const handleDelete = useCallback((): void => {
    if (conversation) {
      hapticWarning()
      onDelete(conversation.id)
      closeModal()
    }
  }, [conversation, onDelete, closeModal])

  const handleDeleteAll = useCallback((): void => {
    hapticWarning()
    onDeleteAll()
    closeModal()
  }, [onDeleteAll, closeModal])

  // Reset internal state when conversation changes (new selection)
  const prevIdRef = React.useRef<string | null>(null)
  if (conversation?.id !== prevIdRef.current) {
    prevIdRef.current = conversation?.id ?? null
    if (conversation) {
      setRenameText(conversation.title)
      setRenameMode(false)
      setConfirmDelete(false)
      setConfirmDeleteAll(false)
    }
  }

  const handleLayout = useCallback((e: LayoutChangeEvent): void => {
    setContentHeight(e.nativeEvent.layout.height)
  }, [])

  // ── Popover positioning ───────────────────────────────────────────
  const popoverStyle = useMemo(() => {
    if (!anchorPoint)
      return { top: SCREEN.height / 2 - 100, left: SCREEN_PADDING }

    const anchorY = anchorPoint.y
    // Left-align within the sidebar area with padding
    const left = SCREEN_PADDING

    // Prefer placing below the touch point
    const spaceBelow = SCREEN.height - anchorY - SCREEN_PADDING
    const spaceAbove = anchorY - SCREEN_PADDING
    const h = contentHeight || 300 // estimate before first measure

    if (spaceBelow >= h) {
      // Enough room below — show below touch
      return { top: anchorY, left }
    }
    if (spaceAbove >= h) {
      // Not enough below, flip above
      return { top: anchorY - h, left }
    }
    // Neither side has enough room — clamp to screen
    return {
      top: Math.max(SCREEN_PADDING, SCREEN.height - h - SCREEN_PADDING),
      left
    }
  }, [anchorPoint, contentHeight])

  return (
    <>
      <Modal
        visible={conversation !== null || renameMode}
        transparent
        animationType='fade'
        onRequestClose={() => {
          if (renameMode) {
            setRenameMode(false)
            renameConvIdRef.current = null
          } else {
            closeModal()
          }
        }}
      >
        {renameMode ? (
          <KeyboardAvoidingView
            style={styles.keyboardView}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <TouchableOpacity
              style={styles.renameOverlay}
              activeOpacity={1}
              onPress={() => {
                setRenameMode(false)
                renameConvIdRef.current = null
              }}
            >
              <Reanimated.View
                entering={FadeIn.duration(150)}
                style={styles.renameDialog}
                onStartShouldSetResponder={() => true}
              >
                <Text style={styles.title} numberOfLines={1}>
                  Rename
                </Text>
                <View style={styles.section}>
                  <TextInput
                    style={styles.renameInput}
                    value={renameText}
                    onChangeText={setRenameText}
                    autoFocus
                    selectionColor={C.accent}
                    placeholderTextColor={C.textMuted}
                    placeholder='Conversation name'
                  />
                  <View style={styles.actions}>
                    <TouchableOpacity
                      onPress={() => {
                        setRenameMode(false)
                        renameConvIdRef.current = null
                      }}
                      style={styles.actionCancel}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.actionCancelText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={handleRename}
                      style={[
                        styles.actionConfirm,
                        !renameText.trim() && styles.actionDisabled
                      ]}
                      disabled={!renameText.trim()}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.actionConfirmText}>Save</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </Reanimated.View>
            </TouchableOpacity>
          </KeyboardAvoidingView>
        ) : (
          <TouchableOpacity
            style={styles.overlay}
            activeOpacity={1}
            onPress={closeModal}
          >
            <Reanimated.View
              entering={FadeIn.duration(150)}
              style={[
                styles.popover,
                { top: popoverStyle.top, left: popoverStyle.left }
              ]}
              onStartShouldSetResponder={() => true}
              onLayout={handleLayout}
            >
              <Text style={styles.title} numberOfLines={1}>
                {conversation?.title}
              </Text>

              {confirmDelete && (
                <Reanimated.View
                  entering={FadeIn.duration(150)}
                  exiting={FadeOut.duration(100)}
                >
                  <View style={styles.section}>
                    <Text style={styles.deleteWarning}>
                      Are you sure you want to delete this conversation? This
                      action cannot be undone.
                    </Text>
                    <View style={styles.actions}>
                      <TouchableOpacity
                        onPress={() => {
                          hapticLight()
                          closeModal()
                        }}
                        style={styles.actionCancel}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.actionCancelText}>Cancel</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={handleDelete}
                        style={styles.actionDelete}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.actionDeleteText}>Delete</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </Reanimated.View>
              )}

              {confirmDeleteAll && (
                <Reanimated.View
                  entering={FadeIn.duration(150)}
                  exiting={FadeOut.duration(100)}
                >
                  <View style={styles.section}>
                    <Text style={styles.deleteWarning}>
                      Are you sure you want to delete ALL conversations? This
                      will permanently delete all your chat history. This action
                      cannot be undone.
                    </Text>
                    <View style={styles.actions}>
                      <TouchableOpacity
                        onPress={() => {
                          hapticLight()
                          closeModal()
                        }}
                        style={styles.actionCancel}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.actionCancelText}>Cancel</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={handleDeleteAll}
                        style={styles.actionDelete}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.actionDeleteText}>Delete All</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </Reanimated.View>
              )}

              {!renameMode && !confirmDelete && !confirmDeleteAll && (
                <Reanimated.View
                  entering={FadeIn.duration(150)}
                  exiting={FadeOut.duration(100)}
                >
                  <TouchableOpacity
                    style={styles.item}
                    onPress={() => {
                      hapticLight()
                      if (conversation) onTogglePin(conversation.id)
                      closeModal()
                    }}
                    activeOpacity={0.7}
                  >
                    <Pin size={16} color={C.textSecondary} strokeWidth={2} />
                    <Text style={styles.itemText}>
                      {conversation &&
                      pinnedConversationIds.includes(conversation.id)
                        ? 'Unpin'
                        : 'Pin'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.item}
                    onPress={() => {
                      hapticLight()
                      if (conversation) onToggleArchive(conversation.id)
                      closeModal()
                    }}
                    activeOpacity={0.7}
                  >
                    {conversation &&
                    archivedConversationIds.includes(conversation.id) ? (
                      <ArchiveRestore
                        size={16}
                        color={C.textSecondary}
                        strokeWidth={2}
                      />
                    ) : (
                      <Archive
                        size={16}
                        color={C.textSecondary}
                        strokeWidth={2}
                      />
                    )}
                    <Text style={styles.itemText}>
                      {conversation &&
                      archivedConversationIds.includes(conversation.id)
                        ? 'Unarchive'
                        : 'Archive'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.item}
                    onPress={() => {
                      hapticLight()
                      renameConvIdRef.current = conversation?.id ?? null
                      setRenameMode(true)
                    }}
                    activeOpacity={0.7}
                  >
                    <Pencil size={16} color={C.textSecondary} strokeWidth={2} />
                    <Text style={styles.itemText}>Rename</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.item}
                    onPress={() => {
                      hapticWarning()
                      setConfirmDelete(true)
                    }}
                    activeOpacity={0.7}
                  >
                    <Trash2 size={16} color={C.error} strokeWidth={2} />
                    <Text style={[styles.itemText, styles.itemTextDanger]}>
                      Delete
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.item, styles.itemLast]}
                    onPress={() => {
                      hapticWarning()
                      setConfirmDeleteAll(true)
                    }}
                    activeOpacity={0.7}
                  >
                    <AlertTriangle size={16} color={C.error} strokeWidth={2} />
                    <Text style={[styles.itemText, styles.itemTextDanger]}>
                      Delete All
                    </Text>
                  </TouchableOpacity>
                </Reanimated.View>
              )}
            </Reanimated.View>
          </TouchableOpacity>
        )}
      </Modal>
    </>
  )
}

// ── Styles ───────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  keyboardView: {
    flex: 1
  },
  renameOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32
  },
  renameDialog: {
    width: '100%',
    backgroundColor: C.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 12
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.25)'
  },
  popover: {
    position: 'absolute',
    width: POPOVER_WIDTH,
    backgroundColor: C.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 12
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
    color: C.textMuted,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
    letterSpacing: 0.2
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border
  },
  itemLast: {
    borderBottomWidth: 0
  },
  itemText: {
    fontSize: 14,
    fontWeight: '600',
    color: C.textPrimary,
    letterSpacing: 0.2
  },
  itemTextDanger: {
    color: C.error
  },
  section: {
    padding: 14
  },
  renameInput: {
    backgroundColor: C.bg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.borderLight,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: C.textPrimary,
    fontSize: 14,
    marginBottom: 12
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8
  },
  actionCancel: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  actionCancelText: {
    fontSize: 13,
    fontWeight: '600',
    color: C.textSecondary
  },
  actionConfirm: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: C.accent
  },
  actionConfirmText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#fff'
  },
  actionDisabled: {
    opacity: 0.5
  },
  deleteWarning: {
    fontSize: 13,
    color: C.textSecondary,
    marginBottom: 12,
    lineHeight: 18
  },
  actionDelete: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: C.error
  },
  actionDeleteText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#fff'
  }
})
