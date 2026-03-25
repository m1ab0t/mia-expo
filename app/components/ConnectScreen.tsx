import React, { useMemo } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Alert,
  Image
} from 'react-native'
import Reanimated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { QrCode, X, CheckCircle2, AlertCircle } from 'lucide-react-native'
import { C } from './Colors'
import { hapticLight, hapticWarning } from './Utils'
import { getSavedKeyProfiles, removeSavedKeyProfile } from './Storage'
import { ScanLine } from './ScanLine'
import { useUIState } from '../hooks/useUIState'
import { validateTopicKey } from './validate-topic-key'

interface ConnectScreenProps {
  connectFade: Animated.Value
  onShowQRScanner: () => void
  onConnect: () => void
}

export function ConnectScreen({
  connectFade,
  onShowQRScanner,
  onConnect
}: ConnectScreenProps): React.JSX.Element {
  const {
    topicKey,
    setTopicKey,
    savedKeys,
    setSavedKeys,
    editingProfile: _editingProfile,
    setEditingProfile,
    setEditLabel
  } = useUIState()

  const insets = useSafeAreaInsets()

  // Real-time validation — shows inline feedback as the user types/pastes
  const validation = useMemo(() => {
    const trimmed = topicKey.trim()
    if (!trimmed) return null // empty = no feedback
    return validateTopicKey(trimmed)
  }, [topicKey])

  const isKeyValid = validation?.valid === true

  return (
    <Animated.View style={[styles.connectContainer, { opacity: connectFade }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.connectKAV}
      >
        <ScrollView
          contentContainerStyle={[
            styles.connectScrollContent,
            { paddingBottom: Math.max(24, insets.bottom + 12) }
          ]}
          keyboardShouldPersistTaps='handled'
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <View style={styles.connectCard}>
            <View style={styles.gridOverlay} pointerEvents='none'>
              <View style={[styles.gridLine, styles.gridH1]} />
              <View style={[styles.gridLine, styles.gridH2]} />
              <View style={[styles.gridLine, styles.gridV1]} />
              <View style={[styles.gridLine, styles.gridV2]} />
            </View>

            <View style={styles.connectIconWrap}>
              <View style={styles.connectIcon}>
                <Image
                  source={require('../../assets/images/icon.png')}
                  style={{ width: 40, height: 40 }}
                  resizeMode='contain'
                />
                <ScanLine />
              </View>
            </View>

            <Text style={styles.connectTitle}>Connect to Mia</Text>
            <Text style={styles.connectSubtitle}>
              Paste your topic key to establish{'\n'}a secure connection.
            </Text>

            <TouchableOpacity
              style={styles.qrScanButton}
              onPress={() => {
                hapticLight()
                onShowQRScanner()
              }}
              activeOpacity={0.7}
            >
              <QrCode size={20} color={C.accent} strokeWidth={2} />
              <Text style={styles.qrScanText}>Scan QR Code</Text>
            </TouchableOpacity>

            {savedKeys.length > 0 && (
              <View style={styles.savedKeysSection}>
                <View style={styles.savedKeysHeader}>
                  <Text style={styles.savedKeysLabel}>SAVED KEYS</Text>
                  <Text style={styles.savedKeysHint}>Hold to rename</Text>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.savedKeysRow}
                >
                  {savedKeys.map((profile) => (
                    <View key={profile.key} style={styles.savedKeyChip}>
                      <TouchableOpacity
                        style={styles.savedKeyTouchable}
                        activeOpacity={0.7}
                        onPress={() => {
                          setTopicKey(profile.key)
                          hapticLight()
                        }}
                        onLongPress={() => {
                          hapticLight()
                          setEditingProfile(profile)
                          setEditLabel(profile.label)
                        }}
                      >
                        <Text style={styles.savedKeyLabel}>
                          {profile.label}
                        </Text>
                        <Text style={styles.savedKeyText}>
                          {profile.key.slice(0, 6)}...{profile.key.slice(-4)}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.savedKeyRemove}
                        activeOpacity={0.7}
                        onPress={() => {
                          hapticWarning()
                          Alert.alert(
                            'Remove Saved Key',
                            `Delete "${profile.label}"? You\u2019ll need to re-enter the key to reconnect.`,
                            [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: 'Remove',
                                style: 'destructive',
                                onPress: () => {
                                  removeSavedKeyProfile(profile.key)
                                    .then(() =>
                                      getSavedKeyProfiles().then(setSavedKeys)
                                    )
                                    .catch(() => {
                                      hapticWarning()
                                      Alert.alert(
                                        'Error',
                                        'Failed to remove key \u2014 please try again.'
                                      )
                                    })
                                }
                              }
                            ]
                          )
                        }}
                      >
                        <X size={14} color={C.textMuted} strokeWidth={2} />
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}

            <View style={styles.orDivider}>
              <View style={styles.orLine} />
              <Text style={styles.orText}>OR</Text>
              <View style={styles.orLine} />
            </View>

            <View style={styles.inputSection}>
              <Text style={styles.inputLabel}>TOPIC KEY</Text>
              <View
                style={[
                  styles.topicInputWrap,
                  validation && isKeyValid && styles.topicInputWrapValid,
                  validation && !isKeyValid && styles.topicInputWrapInvalid
                ]}
              >
                <TextInput
                  style={styles.topicInput}
                  placeholder='e.g. a1b2c3d4e5f6…'
                  placeholderTextColor={C.textMuted}
                  value={topicKey}
                  onChangeText={setTopicKey}
                  multiline
                  textAlignVertical='top'
                  autoCapitalize='none'
                  autoCorrect={false}
                  selectionColor={C.accent}
                />
              </View>
              {validation && (
                <Reanimated.View
                  entering={FadeIn.duration(200)}
                  exiting={FadeOut.duration(150)}
                  style={styles.validationRow}
                >
                  {isKeyValid ? (
                    <>
                      <CheckCircle2
                        size={13}
                        color={C.statusSuccess}
                        strokeWidth={2}
                      />
                      <Text style={styles.validationTextValid}>
                        Valid key — ready to connect
                      </Text>
                    </>
                  ) : (
                    <>
                      <AlertCircle size={13} color={C.error} strokeWidth={2} />
                      <Text style={styles.validationTextInvalid}>
                        {validation.error}
                      </Text>
                    </>
                  )}
                </Reanimated.View>
              )}
            </View>

            <TouchableOpacity
              style={[
                styles.connectButton,
                !isKeyValid && styles.connectButtonDisabled
              ]}
              onPress={() => {
                hapticLight()
                onConnect()
              }}
              disabled={!isKeyValid}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.connectButtonText,
                  !isKeyValid && styles.connectButtonTextDisabled
                ]}
              >
                {isKeyValid
                  ? 'Establish Connection'
                  : topicKey.trim()
                    ? 'Invalid Key'
                    : 'Enter Key to Connect'}
              </Text>
              {isKeyValid && (
                <Reanimated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(150)}>
                  <Text style={styles.connectButtonArrow}>→</Text>
                </Reanimated.View>
              )}
            </TouchableOpacity>

          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  connectContainer: {
    flex: 1
  },
  connectKAV: {
    flex: 1
  },
  connectScrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 20
  },
  connectCard: {
    backgroundColor: C.surface,
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: C.border,
    overflow: 'hidden'
  },
  gridOverlay: {
    ...StyleSheet.absoluteFillObject
  },
  gridLine: {
    position: 'absolute',
    backgroundColor: C.border,
    opacity: 0.3
  },
  gridH1: {
    top: '30%',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth
  },
  gridH2: {
    top: '65%',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth
  },
  gridV1: {
    left: '25%',
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth
  },
  gridV2: {
    left: '75%',
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth
  },
  connectIconWrap: {
    alignItems: 'center',
    marginBottom: 14
  },
  connectIcon: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden'
  },
  connectTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: C.textPrimary,
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: 0.3
  },
  connectSubtitle: {
    fontSize: 14,
    color: C.textSecondary,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 20,
    letterSpacing: 0.2
  },
  inputSection: {
    marginBottom: 20
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: C.textMuted,
    letterSpacing: 1.5,
    marginBottom: 8,
    marginLeft: 4
  },
  topicInputWrap: {
    backgroundColor: C.bg,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: C.borderLight
  },
  topicInputWrapValid: {
    borderColor: C.statusSuccess + '80'
  },
  topicInputWrapInvalid: {
    borderColor: C.error + '80'
  },
  topicInput: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    color: C.textPrimary,
    fontSize: 14,
    minHeight: 64,
    maxHeight: 100,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    letterSpacing: 0.5
  },
  connectButton: {
    backgroundColor: C.accent,
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: C.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 0
  },
  connectButtonDisabled: {
    backgroundColor: C.surfaceLight,
    shadowOpacity: 0,
    elevation: 0
  },
  connectButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: C.bg,
    letterSpacing: 0.3
  },
  connectButtonTextDisabled: {
    color: C.textMuted
  },
  connectButtonArrow: {
    fontSize: 18,
    fontWeight: '700',
    color: C.bg
  },
  qrScanButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: C.surfaceLight,
    borderRadius: 14,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: C.borderLight,
    marginBottom: 14
  },
  qrScanText: {
    fontSize: 15,
    fontWeight: '600',
    color: C.textPrimary,
    letterSpacing: 0.3
  },
  orDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 12
  },
  orLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: C.border
  },
  orText: {
    fontSize: 11,
    fontWeight: '600',
    color: C.textMuted,
    letterSpacing: 1.5
  },
  savedKeysSection: {
    marginBottom: 14
  },
  savedKeysHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    marginHorizontal: 4
  },
  savedKeysLabel: {
    fontSize: 11,
    fontWeight: '600' as const,
    color: C.textMuted,
    letterSpacing: 1.5
  },
  savedKeysHint: {
    fontSize: 11,
    color: C.textMuted,
    letterSpacing: 0.2
  },
  savedKeysRow: {
    gap: 8
  },
  savedKeyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.surfaceLight,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    overflow: 'hidden'
  },
  savedKeyTouchable: {
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 6
  },
  savedKeyLabel: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: C.textPrimary,
    letterSpacing: 0.2,
    marginBottom: 2
  },
  savedKeyText: {
    fontSize: 11,
    color: C.textMuted,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    letterSpacing: 0.3
  },
  savedKeyRemove: {
    paddingVertical: 10,
    paddingHorizontal: 8,
    justifyContent: 'center',
    alignItems: 'center'
  },
  validationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    marginLeft: 4
  },
  validationTextValid: {
    fontSize: 12,
    color: C.statusSuccess,
    letterSpacing: 0.2
  },
  validationTextInvalid: {
    fontSize: 12,
    color: C.error,
    letterSpacing: 0.2,
    flex: 1
  },
  versionText: {
    marginTop: 12,
    fontSize: 11,
    color: C.textMuted,
    textAlign: 'center',
    letterSpacing: 0.5
  }
})
