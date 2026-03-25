import React, { useState, useCallback, useEffect, useRef, type FC } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  StyleSheet,
  Alert,
  ActivityIndicator
} from 'react-native'
import { X, Plus, Edit3, Trash2, RotateCcw } from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { C } from './Colors'
import { hapticLight, hapticWarning } from './Utils'
import type { PersonaInfo } from '../hooks/usePersonas'
import type { SystemMessageInfo } from '../hooks/useSystemMessages'

// ── Props ────────────────────────────────────────────────────────────────────

export type SidebarConfigTabProps = {
  // Personas
  personas?: PersonaInfo[]
  activePersona?: string | null
  isPersonaSwitching?: boolean
  isPersonasLoading?: boolean
  onSwitchPersona?: (name: string) => void
  onRefreshPersonas?: () => void
  onCreatePersona?: (name: string, content: string) => void
  onUpdatePersona?: (name: string, content: string) => void
  onDeletePersona?: (name: string) => void
  onGetPersonaContent?: (name: string) => void
  isPersonaSaving?: boolean
  isPersonaContentLoading?: boolean
  editingPersona?: { name: string; content: string } | null
  onSetEditingPersona?: (
    persona: { name: string; content: string } | null
  ) => void
  isPersonaGenerating?: boolean
  onGeneratePersona?: (description: string) => void
  // System messages
  systemMessages?: SystemMessageInfo[]
  activeSystemMessage?: string | null
  isSystemMessageSwitching?: boolean
  isSystemMessagesLoading?: boolean
  onSwitchSystemMessage?: (name: string) => void
  onRefreshSystemMessages?: () => void
  onCreateSystemMessage?: (name: string, content: string) => void
  onUpdateSystemMessage?: (name: string, content: string) => void
  onDeleteSystemMessage?: (name: string) => void
  onGetSystemMessageContent?: (name: string) => void
  isSystemMessageSaving?: boolean
  isSystemMessageContentLoading?: boolean
  editingSystemMessage?: { name: string; content: string } | null
  onSetEditingSystemMessage?: (
    msg: { name: string; content: string } | null
  ) => void
}

// ── Component ────────────────────────────────────────────────────────────────

export const SidebarConfigTab: FC<SidebarConfigTabProps> = ({
  personas = [],
  activePersona = null,
  isPersonaSwitching = false,
  isPersonasLoading = false,
  onSwitchPersona,
  onRefreshPersonas,
  onCreatePersona,
  onUpdatePersona,
  onDeletePersona,
  onGetPersonaContent,
  isPersonaSaving = false,
  isPersonaContentLoading = false,
  editingPersona = null,
  systemMessages = [],
  activeSystemMessage = null,
  isSystemMessageSwitching = false,
  isSystemMessagesLoading = false,
  onSwitchSystemMessage,
  onRefreshSystemMessages,
  onCreateSystemMessage,
  onUpdateSystemMessage,
  onDeleteSystemMessage,
  onGetSystemMessageContent,
  isSystemMessageSaving = false,
  isSystemMessageContentLoading = false,
  editingSystemMessage = null
}) => {
  const insets = useSafeAreaInsets()

  const [configSubTab, setConfigSubTab] = useState<'personas' | 'system'>(
    'personas'
  )

  // Persona editor state
  const [showPersonaEditor, setShowPersonaEditor] = useState(false)
  const [personaEditorName, setPersonaEditorName] = useState('')
  const [personaEditorContent, setPersonaEditorContent] = useState('')
  const [isNewPersona, setIsNewPersona] = useState(false)

  // System message editor state
  const [showSystemMessageEditor, setShowSystemMessageEditor] = useState(false)
  const [sysEditorName, setSysEditorName] = useState('')
  const [sysEditorContent, setSysEditorContent] = useState('')
  const [isNewSystemMessage, setIsNewSystemMessage] = useState(false)

  const prevPersonaSavingRef = useRef(false)
  const prevSysMessageSavingRef = useRef(false)

  // ── Persona handlers ─────────────────────────────────────────────────────

  const openNewPersona = useCallback(() => {
    setPersonaEditorName('')
    setPersonaEditorContent('')
    setIsNewPersona(true)
    setShowPersonaEditor(true)
  }, [])

  const openEditPersona = useCallback(
    (name: string) => {
      setPersonaEditorName(name)
      setPersonaEditorContent('')
      setIsNewPersona(false)
      setShowPersonaEditor(true)
      onGetPersonaContent?.(name)
    },
    [onGetPersonaContent]
  )

  const handleSavePersona = useCallback(() => {
    const name = personaEditorName.trim()
    const content = personaEditorContent.trim()
    if (!name || !content) return
    hapticLight()
    if (isNewPersona) {
      onCreatePersona?.(name, content)
    } else {
      onUpdatePersona?.(name, content)
    }
  }, [
    personaEditorName,
    personaEditorContent,
    isNewPersona,
    onCreatePersona,
    onUpdatePersona
  ])

  const handleDeletePersona = useCallback(
    (name: string) => {
      hapticWarning()
      Alert.alert(
        'Delete Persona',
        `Delete "${name}"? This cannot be undone.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () => {
              hapticWarning()
              onDeletePersona?.(name)
            }
          }
        ]
      )
    },
    [onDeletePersona]
  )

  // ── System message handlers ──────────────────────────────────────────────

  const openNewSystemMessage = useCallback(() => {
    setSysEditorName('')
    setSysEditorContent('')
    setIsNewSystemMessage(true)
    setShowSystemMessageEditor(true)
  }, [])

  const openEditSystemMessage = useCallback(
    (name: string) => {
      setSysEditorName(name)
      setSysEditorContent('')
      setIsNewSystemMessage(false)
      setShowSystemMessageEditor(true)
      onGetSystemMessageContent?.(name)
    },
    [onGetSystemMessageContent]
  )

  const handleSaveSystemMessage = useCallback(() => {
    const name = sysEditorName.trim()
    const content = sysEditorContent.trim()
    if (!name || !content) return
    hapticLight()
    if (isNewSystemMessage) {
      onCreateSystemMessage?.(name, content)
    } else {
      onUpdateSystemMessage?.(name, content)
    }
  }, [
    sysEditorName,
    sysEditorContent,
    isNewSystemMessage,
    onCreateSystemMessage,
    onUpdateSystemMessage
  ])

  const handleDeleteSystemMessage = useCallback(
    (name: string) => {
      hapticWarning()
      Alert.alert(
        'Delete System Message',
        `Delete "${name}"? This cannot be undone.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () => {
              hapticWarning()
              onDeleteSystemMessage?.(name)
            }
          }
        ]
      )
    },
    [onDeleteSystemMessage]
  )

  // ── Effects ──────────────────────────────────────────────────────────────

  // Sync editing persona content from daemon response
  useEffect(() => {
    if (editingPersona && showPersonaEditor && !isNewPersona) {
      setPersonaEditorContent(editingPersona.content)
    }
  }, [editingPersona, showPersonaEditor, isNewPersona])

  // Sync editing system message content from daemon response
  useEffect(() => {
    if (
      editingSystemMessage &&
      showSystemMessageEditor &&
      !isNewSystemMessage
    ) {
      setSysEditorContent(editingSystemMessage.content)
    }
  }, [editingSystemMessage, showSystemMessageEditor, isNewSystemMessage])

  // Close persona editor when save completes
  useEffect(() => {
    if (prevPersonaSavingRef.current && !isPersonaSaving) {
      setShowPersonaEditor(false)
    }
    prevPersonaSavingRef.current = isPersonaSaving
  }, [isPersonaSaving])

  // Close system message editor when save completes
  useEffect(() => {
    if (prevSysMessageSavingRef.current && !isSystemMessageSaving) {
      setShowSystemMessageEditor(false)
    }
    prevSysMessageSavingRef.current = isSystemMessageSaving
  }, [isSystemMessageSaving])

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <>
      <ScrollView style={styles.root} showsVerticalScrollIndicator={false}>
        {/* Sub-tab bar */}
        <View style={styles.subTabBar}>
          <TouchableOpacity
            style={[
              styles.subTab,
              configSubTab === 'personas' && styles.subTabActive
            ]}
            onPress={() => {
              hapticLight()
              setConfigSubTab('personas')
            }}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.subTabText,
                configSubTab === 'personas' && styles.subTabTextActive
              ]}
            >
              Personas
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.subTab,
              configSubTab === 'system' && styles.subTabActive
            ]}
            onPress={() => {
              hapticLight()
              setConfigSubTab('system')
            }}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.subTabText,
                configSubTab === 'system' && styles.subTabTextActive
              ]}
            >
              System
            </Text>
          </TouchableOpacity>
        </View>

        {configSubTab === 'personas' ? (
          <View style={{ paddingBottom: 20 }}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionLabel}>Persona</Text>
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
              >
                {isPersonaSwitching && (
                  <ActivityIndicator size='small' color={C.textMuted} />
                )}
                <TouchableOpacity
                  onPress={() => {
                    hapticLight()
                    openNewPersona()
                  }}
                  activeOpacity={0.7}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Plus size={18} color={C.textSecondary} strokeWidth={2} />
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.section}>
              {isPersonasLoading && personas.length === 0
                ? [0, 1, 2].map((i) => (
                    <View key={i}>
                      {i > 0 && <View style={styles.divider} />}
                      <View style={[styles.itemRow, styles.itemRowSkeleton]}>
                        <View style={styles.itemLeft}>
                          <View style={[styles.dot, styles.dotSkeleton]} />
                          <View style={styles.skeletonName} />
                        </View>
                        <View style={styles.skeletonTag} />
                      </View>
                    </View>
                  ))
                : null}
              {!isPersonasLoading && personas.length === 0 ? (
                <TouchableOpacity
                  style={styles.retryButton}
                  activeOpacity={0.7}
                  onPress={() => {
                    hapticLight()
                    onRefreshPersonas?.()
                  }}
                >
                  <RotateCcw
                    size={14}
                    color={C.textSecondary}
                    strokeWidth={2}
                  />
                  <Text style={styles.retryText}>
                    No personas found — tap to retry
                  </Text>
                </TouchableOpacity>
              ) : null}
              {personas.map((persona, idx) => {
                const isActive = activePersona
                  ? persona.name === activePersona
                  : persona.isActive
                return (
                  <View key={persona.name}>
                    {idx > 0 && <View style={styles.divider} />}
                    <TouchableOpacity
                      style={styles.itemRow}
                      activeOpacity={isActive ? 1 : 0.7}
                      disabled={isActive || isPersonaSwitching}
                      onPress={() => {
                        if (isActive) return
                        hapticLight()
                        onSwitchPersona?.(persona.name)
                      }}
                      onLongPress={() => {
                        if (!persona.isPreset) {
                          hapticLight()
                          openEditPersona(persona.name)
                        }
                      }}
                    >
                      <View style={styles.itemLeft}>
                        <View
                          style={[
                            styles.dot,
                            isActive ? styles.dotActive : styles.dotAvailable
                          ]}
                        />
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[
                              styles.itemName,
                              isActive && styles.itemNameActive
                            ]}
                          >
                            {persona.name}
                          </Text>
                          {persona.description ? (
                            <Text style={styles.itemMeta} numberOfLines={1}>
                              {persona.description}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 10,
                          paddingRight: 16
                        }}
                      >
                        {!persona.isPreset && (
                          <>
                            <TouchableOpacity
                              onPress={() => {
                                hapticLight()
                                openEditPersona(persona.name)
                              }}
                              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            >
                              <Edit3
                                size={14}
                                color={C.textMuted}
                                strokeWidth={2}
                              />
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => handleDeletePersona(persona.name)}
                              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            >
                              <Trash2
                                size={14}
                                color={C.error}
                                strokeWidth={2}
                              />
                            </TouchableOpacity>
                          </>
                        )}
                        {isActive ? (
                          <Text style={styles.activeTag}>active</Text>
                        ) : (
                          <Text style={styles.availableTag}>tap to switch</Text>
                        )}
                      </View>
                    </TouchableOpacity>
                  </View>
                )
              })}
            </View>
          </View>
        ) : (
          <View style={{ paddingBottom: 20 }}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionLabel}>System Message</Text>
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
              >
                {isSystemMessageSwitching && (
                  <ActivityIndicator size='small' color={C.textMuted} />
                )}
                <TouchableOpacity
                  onPress={() => {
                    hapticLight()
                    openNewSystemMessage()
                  }}
                  activeOpacity={0.7}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Plus size={18} color={C.textSecondary} strokeWidth={2} />
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.section}>
              {isSystemMessagesLoading && systemMessages.length === 0
                ? [0, 1, 2].map((i) => (
                    <View key={i}>
                      {i > 0 && <View style={styles.divider} />}
                      <View style={[styles.itemRow, styles.itemRowSkeleton]}>
                        <View style={styles.itemLeft}>
                          <View style={[styles.dot, styles.dotSkeleton]} />
                          <View style={styles.skeletonName} />
                        </View>
                        <View style={styles.skeletonTag} />
                      </View>
                    </View>
                  ))
                : null}
              {!isSystemMessagesLoading && systemMessages.length === 0 ? (
                <TouchableOpacity
                  style={styles.retryButton}
                  activeOpacity={0.7}
                  onPress={() => {
                    hapticLight()
                    onRefreshSystemMessages?.()
                  }}
                >
                  <RotateCcw
                    size={14}
                    color={C.textSecondary}
                    strokeWidth={2}
                  />
                  <Text style={styles.retryText}>
                    No system messages — tap to retry
                  </Text>
                </TouchableOpacity>
              ) : null}
              {systemMessages.map((msg, idx) => {
                const isActive = activeSystemMessage
                  ? msg.name === activeSystemMessage
                  : msg.isActive
                return (
                  <View key={msg.name}>
                    {idx > 0 && <View style={styles.divider} />}
                    <TouchableOpacity
                      style={styles.itemRow}
                      activeOpacity={isActive ? 1 : 0.7}
                      disabled={isActive || isSystemMessageSwitching}
                      onPress={() => {
                        if (isActive) return
                        hapticLight()
                        onSwitchSystemMessage?.(msg.name)
                      }}
                      onLongPress={() => {
                        hapticLight()
                        openEditSystemMessage(msg.name)
                      }}
                    >
                      <View style={styles.itemLeft}>
                        <View
                          style={[
                            styles.dot,
                            isActive ? styles.dotActive : styles.dotAvailable
                          ]}
                        />
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[
                              styles.itemName,
                              isActive && styles.itemNameActive
                            ]}
                          >
                            {msg.name}
                          </Text>
                          {msg.description ? (
                            <Text style={styles.itemMeta} numberOfLines={1}>
                              {msg.description}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 10,
                          paddingRight: 16
                        }}
                      >
                        <TouchableOpacity
                          onPress={() => {
                            hapticLight()
                            openEditSystemMessage(msg.name)
                          }}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Edit3
                            size={14}
                            color={C.textMuted}
                            strokeWidth={2}
                          />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleDeleteSystemMessage(msg.name)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Trash2 size={14} color={C.error} strokeWidth={2} />
                        </TouchableOpacity>
                        {isActive ? (
                          <Text style={styles.activeTag}>active</Text>
                        ) : (
                          <Text style={styles.availableTag}>tap to switch</Text>
                        )}
                      </View>
                    </TouchableOpacity>
                  </View>
                )
              })}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Persona editor modal */}
      <Modal
        visible={showPersonaEditor}
        animationType='slide'
        presentationStyle='pageSheet'
        onRequestClose={() => {
          hapticLight()
          setShowPersonaEditor(false)
        }}
      >
        <View
          style={[
            editorStyles.container,
            {
              paddingTop: insets.top + 16,
              paddingBottom: Math.max(insets.bottom, 16)
            }
          ]}
        >
          <View style={editorStyles.header}>
            <Text style={editorStyles.title}>
              {isNewPersona ? 'New Persona' : `Edit: ${personaEditorName}`}
            </Text>
            <TouchableOpacity
              onPress={() => {
                hapticLight()
                setShowPersonaEditor(false)
              }}
              activeOpacity={0.7}
            >
              <X size={20} color={C.textSecondary} strokeWidth={2} />
            </TouchableOpacity>
          </View>
          {isNewPersona && (
            <TextInput
              style={editorStyles.nameInput}
              value={personaEditorName}
              onChangeText={setPersonaEditorName}
              placeholder='Persona name'
              placeholderTextColor={C.textMuted}
              autoCapitalize='none'
              autoCorrect={false}
            />
          )}
          <View style={editorStyles.contentWrap}>
            <TextInput
              style={editorStyles.contentInput}
              value={personaEditorContent}
              onChangeText={setPersonaEditorContent}
              placeholder='Persona content (markdown)'
              placeholderTextColor={C.textMuted}
              multiline
              textAlignVertical='top'
              autoCapitalize='none'
              autoCorrect={false}
              editable={!isPersonaContentLoading || isNewPersona}
            />
            {isPersonaContentLoading && !isNewPersona && (
              <View style={editorStyles.loadingOverlay}>
                <ActivityIndicator size='small' color={C.textMuted} />
                <Text style={editorStyles.loadingText}>
                  Loading content…
                </Text>
              </View>
            )}
          </View>
          <TouchableOpacity
            style={[
              editorStyles.saveButton,
              (isPersonaSaving ||
                !personaEditorName.trim() ||
                !personaEditorContent.trim()) &&
                editorStyles.saveButtonDisabled
            ]}
            onPress={handleSavePersona}
            disabled={
              isPersonaSaving ||
              !personaEditorName.trim() ||
              !personaEditorContent.trim()
            }
            activeOpacity={0.7}
          >
            {isPersonaSaving ? (
              <ActivityIndicator size='small' color='#fff' />
            ) : (
              <Text style={editorStyles.saveButtonText}>Save</Text>
            )}
          </TouchableOpacity>
        </View>
      </Modal>

      {/* System message editor modal */}
      <Modal
        visible={showSystemMessageEditor}
        animationType='slide'
        presentationStyle='pageSheet'
        onRequestClose={() => {
          hapticLight()
          setShowSystemMessageEditor(false)
        }}
      >
        <View
          style={[
            editorStyles.container,
            {
              paddingTop: insets.top + 16,
              paddingBottom: Math.max(insets.bottom, 16)
            }
          ]}
        >
          <View style={editorStyles.header}>
            <Text style={editorStyles.title}>
              {isNewSystemMessage
                ? 'New System Message'
                : `Edit: ${sysEditorName}`}
            </Text>
            <TouchableOpacity
              onPress={() => {
                hapticLight()
                setShowSystemMessageEditor(false)
              }}
              activeOpacity={0.7}
            >
              <X size={20} color={C.textSecondary} strokeWidth={2} />
            </TouchableOpacity>
          </View>
          {isNewSystemMessage && (
            <TextInput
              style={editorStyles.nameInput}
              value={sysEditorName}
              onChangeText={setSysEditorName}
              placeholder='System message name'
              placeholderTextColor={C.textMuted}
              autoCapitalize='none'
              autoCorrect={false}
            />
          )}
          <View style={editorStyles.contentWrap}>
            <TextInput
              style={editorStyles.contentInput}
              value={sysEditorContent}
              onChangeText={setSysEditorContent}
              placeholder='System message content (markdown)'
              placeholderTextColor={C.textMuted}
              multiline
              textAlignVertical='top'
              autoCapitalize='none'
              autoCorrect={false}
              editable={!isSystemMessageContentLoading || isNewSystemMessage}
            />
            {isSystemMessageContentLoading && !isNewSystemMessage && (
              <View style={editorStyles.loadingOverlay}>
                <ActivityIndicator size='small' color={C.textMuted} />
                <Text style={editorStyles.loadingText}>
                  Loading content…
                </Text>
              </View>
            )}
          </View>
          <TouchableOpacity
            style={[
              editorStyles.saveButton,
              (isSystemMessageSaving ||
                !sysEditorName.trim() ||
                !sysEditorContent.trim()) &&
                editorStyles.saveButtonDisabled
            ]}
            onPress={handleSaveSystemMessage}
            disabled={
              isSystemMessageSaving ||
              !sysEditorName.trim() ||
              !sysEditorContent.trim()
            }
            activeOpacity={0.7}
          >
            {isSystemMessageSaving ? (
              <ActivityIndicator size='small' color='#fff' />
            ) : (
              <Text style={editorStyles.saveButtonText}>Save</Text>
            )}
          </TouchableOpacity>
        </View>
      </Modal>
    </>
  )
}

// ── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingTop: 12
  },
  subTabBar: {
    flexDirection: 'row',
    marginHorizontal: 12,
    marginTop: 8,
    marginBottom: 12,
    backgroundColor: C.surfaceLight,
    borderRadius: 8,
    padding: 3,
    borderWidth: 1,
    borderColor: C.border
  },
  subTab: {
    flex: 1,
    paddingVertical: 6,
    alignItems: 'center',
    borderRadius: 6
  },
  subTabActive: {
    backgroundColor: C.bg
  },
  subTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: C.textMuted,
    letterSpacing: 0.2
  },
  subTabTextActive: {
    color: C.textPrimary
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 8
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: C.textMuted,
    letterSpacing: 1.4,
    textTransform: 'uppercase'
  },
  section: {
    marginHorizontal: 12,
    backgroundColor: C.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    overflow: 'hidden'
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: C.border,
    marginHorizontal: 14
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingLeft: 14,
    minHeight: 52
  },
  itemRowSkeleton: {
    opacity: 0.5
  },
  itemLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginRight: 8
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4
  },
  dotActive: {
    backgroundColor: C.accent
  },
  dotAvailable: {
    backgroundColor: C.border
  },
  dotSkeleton: {
    backgroundColor: C.surfaceLight
  },
  itemName: {
    fontSize: 14,
    fontWeight: '500',
    color: C.textSecondary,
    letterSpacing: 0.1
  },
  itemNameActive: {
    color: C.textPrimary,
    fontWeight: '600'
  },
  itemMeta: {
    fontSize: 11,
    color: C.textMuted,
    marginTop: 2
  },
  activeTag: {
    fontSize: 10,
    fontWeight: '700',
    color: C.accent,
    letterSpacing: 0.5,
    textTransform: 'uppercase'
  },
  availableTag: {
    fontSize: 10,
    color: C.textMuted,
    letterSpacing: 0.2
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 14
  },
  retryText: {
    fontSize: 13,
    color: C.textMuted
  },
  skeletonName: {
    height: 12,
    width: 80,
    borderRadius: 4,
    backgroundColor: C.surfaceLight
  },
  skeletonTag: {
    height: 10,
    width: 40,
    borderRadius: 4,
    backgroundColor: C.surfaceLight,
    marginRight: 14
  }
})

const editorStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.bg,
    padding: 16
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: C.textPrimary
  },
  nameInput: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    color: C.textPrimary,
    marginBottom: 12
  },
  contentWrap: {
    flex: 1,
    marginBottom: 12
  },
  contentInput: {
    flex: 1,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 8,
    padding: 12,
    fontSize: 13,
    color: C.textPrimary,
    minHeight: 200
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: C.surface,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    opacity: 0.92
  },
  loadingText: {
    fontSize: 12,
    color: C.textMuted,
    letterSpacing: 0.2
  },
  saveButton: {
    backgroundColor: C.accent,
    borderRadius: 8,
    padding: 14,
    alignItems: 'center'
  },
  saveButtonDisabled: {
    opacity: 0.5
  },
  saveButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff'
  }
})
