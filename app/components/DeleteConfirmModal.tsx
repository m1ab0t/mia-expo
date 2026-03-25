import React, { type FC } from 'react'
import { View, Text, TouchableOpacity, Modal, StyleSheet } from 'react-native'
import Reanimated, { ZoomIn } from 'react-native-reanimated'
import { C } from './Colors'
import { hapticLight, hapticWarning } from './Utils'

// ── Props ────────────────────────────────────────────────────────────

type DeleteConfirmModalProps = {
  visible: boolean
  message: string
  confirmLabel?: string
  onConfirm: () => void
  onCancel: () => void
}

// ── Component ────────────────────────────────────────────────────────

export const DeleteConfirmModal: FC<DeleteConfirmModalProps> = ({
  visible,
  message,
  confirmLabel = 'Delete',
  onConfirm,
  onCancel
}) => {
  const handleCancel = (): void => {
    hapticLight()
    onCancel()
  }

  const handleConfirm = (): void => {
    hapticWarning()
    onConfirm()
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType='fade'
      onRequestClose={handleCancel}
    >
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={handleCancel}
      >
        <Reanimated.View
          entering={ZoomIn.duration(220)}
          style={styles.container}
          onStartShouldSetResponder={() => true}
        >
          <View style={styles.section}>
            <Text style={styles.warning}>{message}</Text>
            <View style={styles.actions}>
              <TouchableOpacity
                onPress={handleCancel}
                style={styles.cancelButton}
                activeOpacity={0.7}
                accessibilityLabel='Cancel'
                accessibilityRole='button'
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleConfirm}
                style={styles.deleteButton}
                activeOpacity={0.7}
                accessibilityLabel={confirmLabel}
                accessibilityRole='button'
              >
                <Text style={styles.deleteText}>{confirmLabel}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Reanimated.View>
      </TouchableOpacity>
    </Modal>
  )
}

// ── Styles ───────────────────────────────────────────────────────────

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
  section: {
    padding: 18
  },
  warning: {
    fontSize: 14,
    color: C.textSecondary,
    marginBottom: 14,
    lineHeight: 20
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
    fontWeight: '600',
    color: C.textSecondary
  },
  deleteButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: C.error
  },
  deleteText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff'
  }
})
