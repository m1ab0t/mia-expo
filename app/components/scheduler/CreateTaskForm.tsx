import React, {
  useState,
  useCallback,
  type FC
} from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
  ActivityIndicator
} from 'react-native'
import {
  ChevronDown,
  ChevronUp,
  Calendar,
  Settings2
} from 'lucide-react-native'
import Reanimated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { C } from '../Colors'
import { hapticLight } from '../Utils'
import { CRON_PRESETS, describeCron, isCronValid, minutesToMs } from './cron-utils'
import { TaskSettingsPanel } from './EditTaskDialog'

// ── Props ─────────────────────────────────────────────────────────────

export type CreateFormProps = {
  onSubmit: (
    name: string,
    cronExpression: string,
    taskPrompt: string,
    timeoutMs?: number
  ) => void
  onCancel: () => void
  isLoading: boolean
}

// ── Component ─────────────────────────────────────────────────────────

export const CreateTaskForm: FC<CreateFormProps> = ({
  onSubmit,
  onCancel,
  isLoading
}) => {
  const [name, setName] = useState('')
  const [cronExpression, setCronExpression] = useState('0 9 * * *')
  const [taskPrompt, setTaskPrompt] = useState('')
  const [showPresets, setShowPresets] = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [timeoutMinutes, setTimeoutMinutes] = useState<number | undefined>(
    undefined
  )

  const selectedPreset = CRON_PRESETS.find((p) => p.value === cronExpression)

  const handleSubmit = useCallback(() => {
    if (!name.trim() || !cronExpression.trim() || !taskPrompt.trim()) return
    hapticLight()
    const timeoutMs =
      timeoutMinutes !== undefined ? minutesToMs(timeoutMinutes) : undefined
    onSubmit(name.trim(), cronExpression.trim(), taskPrompt.trim(), timeoutMs)
  }, [name, cronExpression, taskPrompt, timeoutMinutes, onSubmit])

  const cronIsValid = isCronValid(cronExpression.trim())
  const canSubmit =
    name.trim().length > 0 &&
    cronExpression.trim().length > 0 &&
    taskPrompt.trim().length > 0 &&
    cronIsValid

  return (
    <ScrollView
      style={styles.createForm}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps='handled'
    >
      <Text style={styles.createTitle}>New Scheduled Task</Text>

      {/* Task Name */}
      <Text style={styles.fieldLabel}>NAME</Text>
      <TextInput
        style={styles.textInput}
        value={name}
        onChangeText={setName}
        placeholder='e.g. Daily standup summary'
        placeholderTextColor={C.textMuted}
        selectionColor={C.accent}
        autoCapitalize='none'
        autoCorrect={false}
        maxLength={80}
      />

      {/* Schedule */}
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
            {selectedPreset ? selectedPreset.label : 'Custom'}
          </Text>
          <Text style={styles.presetSelectorDesc}>
            {selectedPreset
              ? selectedPreset.description
              : describeCron(cronExpression)}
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
          style={[styles.presetList]}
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
              <Text style={styles.presetItemDesc}>{preset.description}</Text>
            </TouchableOpacity>
          ))}
          {/* Custom cron input */}
          <View style={styles.presetItem}>
            <Text style={styles.presetItemLabel}>Custom expression</Text>
            <TextInput
              style={[styles.cronInput, !cronIsValid && styles.cronInputError]}
              value={cronExpression}
              onChangeText={setCronExpression}
              placeholder='* * * * *'
              placeholderTextColor={C.textMuted}
              selectionColor={C.accent}
              autoCapitalize='none'
              autoCorrect={false}
            />
            {!cronIsValid && (
              <Text style={styles.cronErrorHint}>Invalid cron expression</Text>
            )}
          </View>
        </Reanimated.View>
      )}

      {/* Task Prompt */}
      <Text style={styles.fieldLabel}>TASK PROMPT</Text>
      <TextInput
        style={[styles.textInput, styles.textArea]}
        value={taskPrompt}
        onChangeText={setTaskPrompt}
        placeholder='What should Mia do when this task runs? e.g. Summarize my active projects and update the memory with current status.'
        placeholderTextColor={C.textMuted}
        selectionColor={C.accent}
        multiline
        numberOfLines={4}
        textAlignVertical='top'
        autoCapitalize='sentences'
        autoCorrect
        maxLength={1000}
      />

      {/* Advanced / Settings toggle */}
      <TouchableOpacity
        style={styles.advancedToggle}
        onPress={() => {
          hapticLight()
          setShowAdvanced(!showAdvanced)
        }}
        activeOpacity={0.7}
      >
        <Settings2 size={14} color={C.textMuted} strokeWidth={2} />
        <Text style={styles.advancedToggleText}>Advanced settings</Text>
        {showAdvanced ? (
          <ChevronUp size={14} color={C.textMuted} strokeWidth={2} />
        ) : (
          <ChevronDown size={14} color={C.textMuted} strokeWidth={2} />
        )}
      </TouchableOpacity>

      {showAdvanced && (
        <Reanimated.View
          entering={FadeIn.duration(160)}
          exiting={FadeOut.duration(110)}
          style={styles.advancedPanel}
        >
          <TaskSettingsPanel
            timeoutMinutes={timeoutMinutes}
            onTimeoutChange={setTimeoutMinutes}
          />
        </Reanimated.View>
      )}

      {/* Actions */}
      <View style={styles.createActions}>
        <TouchableOpacity
          style={styles.cancelButton}
          onPress={() => {
            hapticLight()
            onCancel()
          }}
          activeOpacity={0.7}
        >
          <Text style={styles.cancelButtonText}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.createButton,
            !canSubmit && styles.createButtonDisabled
          ]}
          onPress={handleSubmit}
          disabled={!canSubmit || isLoading}
          activeOpacity={0.7}
        >
          {isLoading ? (
            <ActivityIndicator size='small' color='#fff' />
          ) : (
            <Text style={styles.createButtonText}>Create Task</Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  )
}

// ── Styles ────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  createForm: {
    flex: 1,
    padding: 20
  },
  createTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: C.textPrimary,
    marginBottom: 20,
    letterSpacing: 0.2
  },
  fieldLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: C.textMuted,
    letterSpacing: 1.5,
    marginBottom: 8,
    marginTop: 16
  },
  textInput: {
    backgroundColor: C.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: C.textPrimary,
    fontSize: 14,
    letterSpacing: 0.1
  },
  textArea: {
    minHeight: 100,
    paddingTop: 12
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
  },
  advancedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 20,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border
  },
  advancedToggleText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: C.textMuted
  },
  advancedPanel: {
    backgroundColor: C.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    padding: 16,
    marginTop: 8
  },
  createActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 24,
    marginBottom: 40
  },
  cancelButton: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  cancelButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: C.textSecondary
  },
  createButton: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: C.accent,
    minWidth: 100,
    alignItems: 'center'
  },
  createButtonDisabled: {
    opacity: 0.4
  },
  createButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#fff'
  }
})
