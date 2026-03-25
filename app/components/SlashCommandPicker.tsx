import React, { useMemo } from 'react'
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native'
import Reanimated, { FadeInUp, FadeOutDown } from 'react-native-reanimated'
import { C } from './Colors'
import { hapticLight } from './Utils'
import { useUIState } from '../hooks/useUIState'
import {
  filterSlashCommands,
  type SlashCommand
} from '../slash-commands/registry'

// ─────────────────────────────────────────────────────────────────────────────

interface SlashCommandPickerProps {
  /**
   * Called when the user taps a command row.
   * - If `command.requiresArg` is true the parent should fill the input with
   *   `/<name> ` and keep focus so the user can type the argument.
   * - Otherwise the parent can fire the command immediately.
   */
  onSelect: (command: SlashCommand) => void
}

// ─────────────────────────────────────────────────────────────────────────────

export function SlashCommandPicker({
  onSelect
}: SlashCommandPickerProps): React.JSX.Element {
  const { inputMessage } = useUIState()

  // Only activate when the input text starts with "/"
  const isActive = inputMessage.startsWith('/')

  // The token after "/" up to the first space is the command prefix being typed.
  // We filter the registry against that prefix.
  const matches = useMemo(() => {
    if (!isActive) return []
    const prefix = inputMessage.slice(1).split(' ')[0]
    return filterSlashCommands(prefix)
  }, [isActive, inputMessage])

  return (
    <>
      {isActive && (
        <Reanimated.View
          style={styles.container}
          entering={FadeInUp.duration(160)}
          exiting={FadeOutDown.duration(120)}
        >
          {matches.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>⌘</Text>
              <Text style={styles.emptyTitle}>No matching commands</Text>
              <Text style={styles.emptyHint}>
                Type <Text style={styles.emptyHintCode}>/</Text> to see all
                commands
              </Text>
            </View>
          ) : (
            <ScrollView
              keyboardShouldPersistTaps='always'
              showsVerticalScrollIndicator={false}
              bounces={false}
              style={styles.scroll}
            >
              {matches.map((cmd, idx) => (
                <Pressable
                  key={cmd.name}
                  style={({ pressed }) => [
                    styles.row,
                    pressed && styles.rowPressed,
                    idx < matches.length - 1 && styles.rowBorder
                  ]}
                  onPress={() => {
                    hapticLight()
                    onSelect(cmd)
                  }}
                  accessible
                  accessibilityRole='button'
                  accessibilityLabel={`Slash command ${cmd.name}: ${cmd.description}`}
                >
                  {/* Icon */}
                  <Text style={styles.icon}>{cmd.icon}</Text>

                  {/* Name + description */}
                  <View style={styles.info}>
                    <Text style={styles.name}>/{cmd.name}</Text>
                    <Text style={styles.description} numberOfLines={1}>
                      {cmd.description}
                    </Text>
                  </View>

                  {/* Optional arg hint */}
                  {cmd.argPlaceholder && (
                    <Text style={styles.argHint} numberOfLines={1}>
                      {cmd.argPlaceholder}
                    </Text>
                  )}
                </Pressable>
              ))}
            </ScrollView>
          )}
        </Reanimated.View>
      )}
    </>
  )
}

// ─────────────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    backgroundColor: C.surface,
    borderTopWidth: 1,
    borderTopColor: C.border,
    maxHeight: 260
  },
  scroll: {
    flexGrow: 0
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border
  },
  rowPressed: {
    backgroundColor: C.surfaceLight
  },
  icon: {
    fontSize: 18,
    width: 28,
    textAlign: 'center'
  },
  info: {
    flex: 1,
    gap: 2
  },
  name: {
    fontSize: 14,
    fontWeight: '600',
    color: C.textPrimary,
    letterSpacing: 0.1
  },
  description: {
    fontSize: 12,
    color: C.textSecondary,
    letterSpacing: 0.1
  },
  argHint: {
    fontSize: 11,
    color: C.textMuted,
    fontStyle: 'italic',
    maxWidth: 110,
    textAlign: 'right'
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 20,
    paddingHorizontal: 16,
    gap: 4
  },
  emptyIcon: {
    fontSize: 22,
    color: C.textMuted,
    marginBottom: 4
  },
  emptyTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: C.textSecondary,
    letterSpacing: 0.1
  },
  emptyHint: {
    fontSize: 12,
    color: C.textMuted,
    letterSpacing: 0.1
  },
  emptyHintCode: {
    fontWeight: '700',
    color: C.accent
  }
})
