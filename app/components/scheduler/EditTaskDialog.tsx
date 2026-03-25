import React, { useState, useCallback, type FC } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ScrollView,
  Platform,
  StatusBar,
  KeyboardAvoidingView
} from 'react-native'
import {
  ChevronDown,
  ChevronUp,
  Calendar,
  Pencil,
  Settings2
} from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Reanimated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { C } from '../Colors'
import { hapticLight } from '../Utils'
import type { ScheduledTask } from '../Types'
import {
  CRON_PRESETS,
  TIMEOUT_PRESETS,
  describeCron,
  isCronValid,
  msToMinutes,
  minutesToMs
} from './cron-utils'

// ── Task Settings Panel ───────────────────────────────────────────────
// Shared between CreateTaskForm (Advanced section) and EditTaskDialog (Settings tab)

export interface TaskSettingsProps {
  timeoutMinutes: number | undefined // undefined = use global default
  onTimeoutChange: (minutes: number | undefined) => void
}

export const TaskSettingsPanel: FC<TaskSettingsProps> = ({
  timeoutMinutes,
  onTimeoutChange
}) => {
  const [customTimeoutText, setCustomTimeoutText] = useState(
    timeoutMinutes !== undefined ? String(timeoutMinutes) : ''
  )

  const handlePresetTimeout = (minutes: number) => {
    hapticLight()
    setCustomTimeoutText(String(minutes))
    onTimeoutChange(minutes)
  }

  const handleCustomTimeoutChange = (text: string) => {
    setCustomTimeoutText(text)
    const parsed = parseInt(text, 10)
    if (!isNaN(parsed) && parsed > 0) {
      onTimeoutChange(parsed)
    } else if (text === '') {
      onTimeoutChange(undefined)
    }
  }

  return (
    <View>
      {/* Timeout */}
      <Text style={settingsStyles.sectionLabel}>TIMEOUT</Text>
      <Text style={settingsStyles.sectionHint}>
        Max time a task can run before being killed. Leave blank to use the
        global default (set in mia.json).
      </Text>
      <View style={settingsStyles.presetRow}>
        {TIMEOUT_PRESETS.map((p) => (
          <TouchableOpacity
            key={p.value}
            style={[
              settingsStyles.presetChip,
              timeoutMinutes === p.value && settingsStyles.presetChipActive
            ]}
            onPress={() => handlePresetTimeout(p.value)}
            activeOpacity={0.7}
          >
            <Text
              style={[
                settingsStyles.presetChipText,
                timeoutMinutes === p.value &&
                  settingsStyles.presetChipTextActive
              ]}
            >
              {p.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={settingsStyles.customRow}>
        <Text style={settingsStyles.customLabel}>Custom (min)</Text>
        <TextInput
          style={settingsStyles.smallInput}
          value={customTimeoutText}
          onChangeText={handleCustomTimeoutChange}
          placeholder='—'
          placeholderTextColor={C.textMuted}
          selectionColor={C.accent}
          keyboardType='numeric'
          maxLength={4}
        />
      </View>
    </View>
  )
}

// ── Edit Task Dialog ──────────────────────────────────────────────────

export type EditTaskDialogProps = {
  task: ScheduledTask | null
  onSave: (
    id: string,
    name: string,
    taskPrompt: string,
    cronExpression: string,
    timeoutMs?: number
  ) => void
  onCancel: () => void
}

export const EditTaskDialog: FC<EditTaskDialogProps> = ({
  task,
  onSave,
  onCancel
}) => {
  const insets = useSafeAreaInsets()
  const [editName, setEditName] = useState(task?.name ?? '')
  const [editText, setEditText] = useState(task?.task ?? '')
  const [activeTab, setActiveTab] = useState<
    'prompt' | 'schedule' | 'settings'
  >('prompt')
  const [cronExpression, setCronExpression] = useState(
    task?.cronExpression ?? '0 9 * * *'
  )
  const [showPresets, setShowPresets] = useState(false)
  const [timeoutMinutes, setTimeoutMinutes] = useState<number | undefined>(
    msToMinutes(task?.timeoutMs)
  )

  // Reset state when a new task is opened for editing
  React.useEffect(() => {
    if (task) {
      setEditName(task.name)
      setEditText(task.task)
      setActiveTab('prompt')
      setCronExpression(task.cronExpression)
      setShowPresets(false)
      setTimeoutMinutes(msToMinutes(task.timeoutMs))
    }
  }, [task?.id])

  const safePaddingTop =
    Platform.OS === 'android'
      ? Math.max(insets.top, StatusBar.currentHeight || 0)
      : insets.top

  const handleSave = useCallback(() => {
    if (!task) return
    const trimmedName = editName.trim()
    const trimmedText = editText.trim()
    if (!trimmedName || !trimmedText) return
    hapticLight()
    const timeoutMs =
      timeoutMinutes !== undefined ? minutesToMs(timeoutMinutes) : undefined
    onSave(task.id, trimmedName, trimmedText, cronExpression, timeoutMs)
  }, [task, editName, editText, cronExpression, timeoutMinutes, onSave])

  const editCronIsValid = isCronValid(cronExpression.trim())
  const canSave =
    editName.trim().length > 0 && editText.trim().length > 0 && editCronIsValid

  return (
    <Modal
      visible={!!task}
      animationType={Platform.OS === 'android' ? 'fade' : 'slide'}
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : undefined}
      transparent={Platform.OS === 'android'}
      onRequestClose={() => {
        hapticLight()
        onCancel()
      }}
    >
      <KeyboardAvoidingView
        style={[styles.editDialogRoot, { paddingTop: safePaddingTop }]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Header */}
        <View style={styles.editDialogHeader}>
          <TouchableOpacity
            style={styles.editDialogHeaderBtn}
            onPress={() => {
              hapticLight()
              onCancel()
            }}
            activeOpacity={0.7}
          >
            <Text style={styles.editDialogCancelText}>Cancel</Text>
          </TouchableOpacity>
          <View style={styles.editDialogTitleWrap}>
            <Pencil size={14} color={C.accent} strokeWidth={2} />
            <Text style={styles.editDialogTitle} numberOfLines={1}>
              {task?.name ?? 'Edit Task'}
            </Text>
          </View>
          <TouchableOpacity
            style={[
              styles.editDialogHeaderBtn,
              !canSave && styles.editDialogSaveBtnDisabled
            ]}
            onPress={handleSave}
            disabled={!canSave}
            activeOpacity={0.7}
          >
            <Text
              style={[styles.editDialogSaveText, !canSave && { opacity: 0.4 }]}
            >
              Save
            </Text>
          </TouchableOpacity>
        </View>

        {/* Tabs */}
        <View style={styles.editTabs}>
          <TouchableOpacity
            style={[
              styles.editTab,
              activeTab === 'prompt' && styles.editTabActive
            ]}
            onPress={() => {
              hapticLight()
              setActiveTab('prompt')
            }}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.editTabText,
                activeTab === 'prompt' && styles.editTabTextActive
              ]}
            >
              Prompt
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.editTab,
              activeTab === 'schedule' && styles.editTabActive
            ]}
            onPress={() => {
              hapticLight()
              setActiveTab('schedule')
            }}
            activeOpacity={0.7}
          >
            <Calendar
              size={12}
              color={activeTab === 'schedule' ? C.accent : C.textMuted}
              strokeWidth={2}
            />
            <Text
              style={[
                styles.editTabText,
                activeTab === 'schedule' && styles.editTabTextActive
              ]}
            >
              Schedule
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.editTab,
              activeTab === 'settings' && styles.editTabActive
            ]}
            onPress={() => {
              hapticLight()
              setActiveTab('settings')
            }}
            activeOpacity={0.7}
          >
            <Settings2
              size={12}
              color={activeTab === 'settings' ? C.accent : C.textMuted}
              strokeWidth={2}
            />
            <Text
              style={[
                styles.editTabText,
                activeTab === 'settings' && styles.editTabTextActive
              ]}
            >
              Settings
            </Text>
          </TouchableOpacity>
        </View>

        {activeTab === 'prompt' ? (
          <>
            {/* Name field */}
            <Text style={styles.editDialogLabel}>NAME</Text>
            <View style={styles.editDialogNameWrap}>
              <TextInput
                style={styles.editDialogNameInput}
                value={editName}
                onChangeText={setEditName}
                placeholder='Task name'
                placeholderTextColor={C.textMuted}
                selectionColor={C.accent}
                autoCapitalize='none'
                autoCorrect={false}
                maxLength={80}
              />
            </View>

            {/* Prompt label */}
            <Text style={styles.editDialogLabel}>TASK PROMPT</Text>

            {/* Full-height editable area */}
            <ScrollView
              style={styles.editDialogScroll}
              contentContainerStyle={styles.editDialogScrollContent}
              keyboardDismissMode='interactive'
              keyboardShouldPersistTaps='handled'
              showsVerticalScrollIndicator
            >
              <TextInput
                style={styles.editDialogInput}
                value={editText}
                onChangeText={setEditText}
                multiline
                textAlignVertical='top'
                selectionColor={C.accent}
                autoCapitalize='sentences'
                autoCorrect
                scrollEnabled={false}
              />
            </ScrollView>

            {/* Char count */}
            <Text
              style={[
                styles.editDialogCharCount,
                { paddingBottom: Math.max(insets.bottom, 16) }
              ]}
            >
              {editText.length} chars
            </Text>
          </>
        ) : activeTab === 'schedule' ? (
          <ScrollView
            style={styles.editDialogScroll}
            contentContainerStyle={[
              styles.editDialogScrollContent,
              { padding: 16 }
            ]}
            showsVerticalScrollIndicator={false}
            keyboardDismissMode='interactive'
            keyboardShouldPersistTaps='handled'
          >
            {/* Schedule preset selector */}
            <Text style={styles.fieldLabel}>SCHEDULE</Text>
            <TouchableOpacity
              style={styles.presetSelector}
              onPress={() => {
                hapticLight()
                setShowPresets(!showPresets)
              }}
              activeOpacity={0.7}
            >
              <Calendar size={16} color={C.accent} strokeWidth={2} />
              <View style={styles.presetSelectorText}>
                <Text style={styles.presetSelectorLabel}>
                  {CRON_PRESETS.find((p) => p.value === cronExpression)
                    ?.label ?? 'Custom'}
                </Text>
                <Text style={styles.presetSelectorDesc}>
                  {CRON_PRESETS.find((p) => p.value === cronExpression)
                    ?.description ?? describeCron(cronExpression)}
                </Text>
              </View>
              {showPresets ? (
                <ChevronUp size={16} color={C.textMuted} strokeWidth={2} />
              ) : (
                <ChevronDown size={16} color={C.textMuted} strokeWidth={2} />
              )}
            </TouchableOpacity>

            {showPresets && (
              <Reanimated.View
                entering={FadeIn.duration(160)}
                exiting={FadeOut.duration(110)}
                style={styles.presetList}
              >
                {CRON_PRESETS.map((preset) => (
                  <TouchableOpacity
                    key={preset.value}
                    style={[
                      styles.presetItem,
                      cronExpression === preset.value && styles.presetItemActive
                    ]}
                    onPress={() => {
                      hapticLight()
                      setCronExpression(preset.value)
                      setShowPresets(false)
                    }}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.presetItemLabel,
                        cronExpression === preset.value &&
                          styles.presetItemLabelActive
                      ]}
                    >
                      {preset.label}
                    </Text>
                    <Text style={styles.presetItemDesc}>
                      {preset.description}
                    </Text>
                  </TouchableOpacity>
                ))}
                {/* Custom cron expression input */}
                <View style={styles.presetItem}>
                  <Text style={styles.presetItemLabel}>Custom expression</Text>
                  <TextInput
                    style={[
                      styles.cronInput,
                      !editCronIsValid && styles.cronInputError
                    ]}
                    value={cronExpression}
                    onChangeText={setCronExpression}
                    placeholder='* * * * *'
                    placeholderTextColor={C.textMuted}
                    selectionColor={C.accent}
                    autoCapitalize='none'
                    autoCorrect={false}
                  />
                  {!editCronIsValid && (
                    <Text style={styles.cronErrorHint}>
                      Invalid cron expression
                    </Text>
                  )}
                </View>
              </Reanimated.View>
            )}

            <View style={{ height: Math.max(insets.bottom, 20) }} />
          </ScrollView>
        ) : (
          <ScrollView
            style={styles.editDialogScroll}
            contentContainerStyle={[
              styles.editDialogScrollContent,
              { padding: 16 }
            ]}
            showsVerticalScrollIndicator={false}
            keyboardDismissMode='interactive'
            keyboardShouldPersistTaps='handled'
          >
            <TaskSettingsPanel
              timeoutMinutes={timeoutMinutes}
              onTimeoutChange={setTimeoutMinutes}
            />
            <View style={{ height: Math.max(insets.bottom, 20) }} />
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </Modal>
  )
}

// ── Styles ────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  // Edit dialog
  editDialogRoot: {
    flex: 1,
    backgroundColor: C.bg
  },
  editDialogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: C.border
  },
  editDialogHeaderBtn: {
    minWidth: 60,
    alignItems: 'center',
    paddingVertical: 4
  },
  editDialogTitleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6
  },
  editDialogTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: C.textPrimary,
    maxWidth: '80%'
  },
  editDialogCancelText: {
    fontSize: 15,
    color: C.textSecondary,
    fontWeight: '500'
  },
  editDialogSaveText: {
    fontSize: 15,
    color: C.accent,
    fontWeight: '700'
  },
  editDialogSaveBtnDisabled: {
    opacity: 0.4
  },
  // Tabs
  editTabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    paddingHorizontal: 16
  },
  editTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 10,
    paddingHorizontal: 4,
    marginRight: 20,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent'
  },
  editTabActive: {
    borderBottomColor: C.accent
  },
  editTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: C.textMuted
  },
  editTabTextActive: {
    color: C.accent
  },
  editDialogLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: C.textMuted,
    letterSpacing: 1.5,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8
  },
  editDialogNameWrap: {
    marginHorizontal: 16,
    marginBottom: 4,
    backgroundColor: C.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border
  },
  editDialogNameInput: {
    color: C.textPrimary,
    fontSize: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    letterSpacing: 0.1
  },
  editDialogScroll: {
    flex: 1,
    paddingHorizontal: 16
  },
  editDialogScrollContent: {
    flexGrow: 1
  },
  editDialogInput: {
    flex: 1,
    color: C.textPrimary,
    fontSize: 14,
    lineHeight: 22,
    paddingTop: 4,
    paddingBottom: 20,
    minHeight: 200
  },
  editDialogCharCount: {
    fontSize: 11,
    color: C.textMuted,
    textAlign: 'right',
    paddingHorizontal: 16,
    paddingTop: 8
  },
  // Schedule tab shared styles
  fieldLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: C.textMuted,
    letterSpacing: 1.5,
    marginBottom: 8,
    marginTop: 16
  },
  presetSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: C.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 14,
    paddingVertical: 12
  },
  presetSelectorText: {
    flex: 1
  },
  presetSelectorLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: C.textPrimary,
    letterSpacing: 0.1
  },
  presetSelectorDesc: {
    fontSize: 11,
    color: C.textMuted,
    marginTop: 2
  },
  presetList: {
    backgroundColor: C.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    marginTop: 6,
    overflow: 'hidden'
  },
  presetItem: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border
  },
  presetItemActive: {
    backgroundColor: C.surfaceLight
  },
  presetItemLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: C.textPrimary,
    marginBottom: 2
  },
  presetItemLabelActive: {
    color: C.accent
  },
  presetItemDesc: {
    fontSize: 11,
    color: C.textMuted
  },
  cronInput: {
    backgroundColor: C.bg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.borderLight,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: C.textPrimary,
    fontSize: 13,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    marginTop: 8,
    letterSpacing: 0.5
  },
  cronInputError: {
    borderColor: C.error,
    backgroundColor: C.errorDim
  },
  cronErrorHint: {
    fontSize: 11,
    color: C.error,
    marginTop: 6,
    letterSpacing: 0.2
  }
})

// ── Settings panel styles (separate to avoid conflicts) ───────────────

const settingsStyles = StyleSheet.create({
  sectionLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: C.textMuted,
    letterSpacing: 1.5,
    marginBottom: 4
  },
  sectionHint: {
    fontSize: 11,
    color: C.textMuted,
    lineHeight: 16,
    marginBottom: 12
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  presetChipActive: {
    backgroundColor: C.accentGlow,
    borderColor: C.accentGlow2
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: C.textSecondary
  },
  presetChipTextActive: {
    color: C.accent
  },
  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  customLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: C.textPrimary
  },
  customHint: {
    fontSize: 11,
    color: C.textMuted,
    marginTop: 2
  },
  smallInput: {
    width: 64,
    backgroundColor: C.bg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: C.textPrimary,
    fontSize: 14,
    textAlign: 'center',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace'
  }
})
