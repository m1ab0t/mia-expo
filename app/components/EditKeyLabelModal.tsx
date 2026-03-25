import React from 'react'
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet
} from 'react-native'
import { C } from './Colors'
import { hapticLight, hapticWarning } from './Utils'
import { getSavedKeyProfiles, updateSavedKeyLabel } from './Storage'
import type { SavedKeyProfile } from './Types'
import type { ToastRef } from './Toast'

// ── Types ─────────────────────────────────────────────────────────────

interface EditKeyLabelModalProps {
  editingProfile: SavedKeyProfile | null
  editLabel: string
  onChangeLabel: (label: string) => void
  onClose: () => void
  onSavedKeysUpdated: (keys: SavedKeyProfile[]) => void
  toastRef: React.RefObject<ToastRef | null>
}

// ── Component ─────────────────────────────────────────────────────────

export function EditKeyLabelModal({
  editingProfile,
  editLabel,
  onChangeLabel,
  onClose,
  onSavedKeysUpdated,
  toastRef
}: EditKeyLabelModalProps): React.JSX.Element {
  const handleSave = (): void => {
    if (!editingProfile || !editLabel.trim()) return
    hapticLight()
    updateSavedKeyLabel(editingProfile.key, editLabel.trim())
      .then(() => getSavedKeyProfiles().then(onSavedKeysUpdated))
      .catch(() => {
        hapticWarning()
        toastRef.current?.show('Failed to update label', 'error')
      })
    onClose()
  }

  return (
    <Modal
      visible={editingProfile !== null}
      transparent
      animationType='fade'
      onRequestClose={() => {
        hapticLight()
        onClose()
      }}
    >
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <View style={styles.container}>
          <Text style={styles.title}>Edit Label</Text>
          <View style={styles.section}>
            <TextInput
              style={styles.input}
              value={editLabel}
              onChangeText={onChangeLabel}
              autoFocus
              selectionColor={C.accent}
              placeholderTextColor={C.textMuted}
              placeholder='Connection name'
            />
            <View style={styles.actions}>
              <TouchableOpacity
                onPress={onClose}
                style={styles.cancelButton}
                activeOpacity={0.7}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSave}
                style={[
                  styles.saveButton,
                  !editLabel.trim() && styles.saveButtonDisabled
                ]}
                disabled={!editLabel.trim()}
                activeOpacity={0.7}
              >
                <Text style={styles.saveText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </TouchableOpacity>
    </Modal>
  )
}

// ── Styles ────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40
  },
  container: {
    backgroundColor: C.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8
  },
  title: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: C.textSecondary,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
    letterSpacing: 0.2
  },
  section: { padding: 18 },
  input: {
    backgroundColor: C.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.borderLight,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: C.textPrimary,
    fontSize: 15,
    marginBottom: 14
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10
  },
  cancelButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: C.textSecondary
  },
  saveButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: C.accent
  },
  saveButtonDisabled: { opacity: 0.5 },
  saveText: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: '#fff'
  }
})
