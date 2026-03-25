import React, { type FC, useState, useRef, useEffect } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  Switch,
  Modal,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
  Linking
} from 'react-native'
import {
  X,
  Bell,
  Fingerprint,
  RotateCcw,
  CornerDownLeft,
  Vibrate,
  Share2,
  Trash2,
  Minimize2,
  AlertTriangle,
  FlaskConical,
  CheckCircle,
  XCircle,
  Settings as SettingsIcon,
  Heart
} from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { C, MonoFont } from './Colors'
import { hapticLight, hapticWarning } from './Utils'
import type { AppSettings, FontSizeOption } from '../hooks/useSettings'
import type { PluginInfo, PluginTestResult } from '../hooks/usePlugins'
type SettingsProps = {
  visible: boolean
  onClose: () => void
  settings: AppSettings
  onUpdateSetting: <K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K]
  ) => void
  plugins?: PluginInfo[]
  activePlugin?: string | null
  isSwitching?: boolean
  /** True while the initial plugins_request is in-flight (daemon hasn't responded yet). */
  isPluginsLoading?: boolean
  /** True when a plugins_request timed out without a daemon response. */
  isPluginsTimedOut?: boolean
  onSwitchPlugin?: (name: string) => void
  onTestPlugin?: () => void
  isTesting?: boolean
  testResult?: PluginTestResult | null
  onRefreshPlugins?: () => void
  onRestartServer?: () => void
  /** Called to share the current conversation as formatted markdown. */
  onExportConversation?: () => void
  /** True when there is an active conversation with messages to export. */
  hasActiveConversation?: boolean
  /** Called to permanently delete all conversations after confirmation. */
  onDeleteAllConversations?: () => void
}

const FONT_SIZES: { label: string; value: FontSizeOption }[] = [
  { label: 'S', value: 'small' },
  { label: 'M', value: 'medium' },
  { label: 'L', value: 'large' }
]


export const Settings: FC<SettingsProps> = ({
  visible,
  onClose,
  settings,
  onUpdateSetting,
  plugins = [],
  activePlugin = null,
  isSwitching = false,
  isPluginsLoading = false,
  isPluginsTimedOut = false,
  onSwitchPlugin,
  onTestPlugin,
  isTesting = false,
  testResult = null,
  onRefreshPlugins,
  onRestartServer,
  onExportConversation,
  hasActiveConversation = false,
  onDeleteAllConversations
}) => {
  const insets = useSafeAreaInsets()

  const [expandedPlugin, setExpandedPlugin] = useState<string | null>(null)
  const [isRestarting, setIsRestarting] = useState(false)
  const [restartTimedOut, setRestartTimedOut] = useState(false)
  const restartTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Clean up restart state when the modal is closed (e.g. by the RPC handler
  // on server_restarting, which means the restart was acknowledged).
  useEffect(() => {
    if (!visible) {
      if (restartTimeoutRef.current) {
        clearTimeout(restartTimeoutRef.current)
        restartTimeoutRef.current = null
      }
      setIsRestarting(false)
      setRestartTimedOut(false)
    }
  }, [visible])

  return (
    <Modal
      animationType={Platform.OS === 'android' ? 'fade' : 'slide'}
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : undefined}
      transparent={Platform.OS === 'android'}
      visible={visible}
      onRequestClose={() => {
        hapticLight()
        onClose()
      }}
    >
      <View
        style={[
          styles.container,
          { paddingTop: insets.top, paddingBottom: insets.bottom }
        ]}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <SettingsIcon size={18} color={C.textSecondary} strokeWidth={2} />
            <Text style={styles.headerTitle}>Settings</Text>
          </View>
          <TouchableOpacity
            style={styles.closeButton}
            onPress={() => {
              hapticLight()
              onClose()
            }}
            activeOpacity={0.7}
          >
            <X size={20} color={C.textSecondary} strokeWidth={2} />
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.content}
          contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Font Size */}
          <Text style={styles.groupLabel}>Font Size</Text>
          <View style={styles.section}>
            <View style={styles.fontSizeRow}>
              {FONT_SIZES.map((opt) => (
                <TouchableOpacity
                  key={opt.value}
                  style={[
                    styles.fontSizeButton,
                    settings.fontSize === opt.value &&
                      styles.fontSizeButtonActive
                  ]}
                  onPress={() => {
                    hapticLight()
                    onUpdateSetting('fontSize', opt.value)
                  }}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.fontSizeButtonText,
                      settings.fontSize === opt.value &&
                        styles.fontSizeButtonTextActive
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Plugins */}
          <View style={styles.groupLabelRow}>
            <Text style={styles.groupLabel}>Plugins</Text>
            {(isSwitching || isPluginsLoading) && (
              <ActivityIndicator size='small' color={C.textMuted} />
            )}
          </View>
          <View style={styles.section}>
            {isPluginsLoading && plugins.length === 0
              ? // Skeleton placeholder rows while plugin list loads from daemon
                [0, 1, 2].map((i) => (
                  <View key={i}>
                    {i > 0 && <View style={styles.pluginDivider} />}
                    <View style={[styles.pluginRow, styles.pluginRowSkeleton]}>
                      <View style={styles.pluginLeft}>
                        <View
                          style={[styles.pluginDot, styles.pluginDotSkeleton]}
                        />
                        <View style={styles.pluginSkeletonName} />
                      </View>
                      <View style={styles.pluginSkeletonTag} />
                    </View>
                  </View>
                ))
              : null}
            {!isPluginsLoading && plugins.length === 0 ? (
              <TouchableOpacity
                style={[
                  styles.pluginRetryButton,
                  isPluginsTimedOut && styles.pluginRetryButtonTimedOut
                ]}
                activeOpacity={0.7}
                accessibilityRole='button'
                accessibilityLabel={
                  isPluginsTimedOut
                    ? 'Server did not respond. Retry loading plugins'
                    : 'Retry loading plugins'
                }
                onPress={() => {
                  hapticLight()
                  onRefreshPlugins?.()
                }}
              >
                {isPluginsTimedOut ? (
                  <AlertTriangle size={14} color={C.warning} strokeWidth={2} />
                ) : (
                  <RotateCcw
                    size={14}
                    color={C.textSecondary}
                    strokeWidth={2}
                  />
                )}
                <Text
                  style={[
                    styles.pluginRetryText,
                    isPluginsTimedOut && styles.pluginRetryTextTimedOut
                  ]}
                >
                  {isPluginsTimedOut
                    ? 'Server didn\u2019t respond — tap to retry'
                    : 'No plugins found — tap to retry'}
                </Text>
              </TouchableOpacity>
            ) : null}
            {plugins.length > 0 && onTestPlugin && (
              <>
                <View style={styles.pluginDivider} />
                <TouchableOpacity
                  style={[
                    styles.pluginTestButton,
                    isTesting && styles.pluginTestButtonDisabled
                  ]}
                  activeOpacity={0.7}
                  disabled={isTesting}
                  onPress={() => {
                    hapticLight()
                    onTestPlugin()
                  }}
                >
                  {isTesting ? (
                    <ActivityIndicator size='small' color={C.textMuted} />
                  ) : (
                    <FlaskConical
                      size={14}
                      color={C.textSecondary}
                      strokeWidth={2}
                    />
                  )}
                  <Text style={styles.pluginTestText}>
                    {isTesting ? 'Testing…' : 'Test Plugin'}
                  </Text>
                </TouchableOpacity>
                {testResult && (
                  <View
                    style={[
                      styles.pluginTestResult,
                      testResult.success
                        ? styles.pluginTestResultPass
                        : styles.pluginTestResultFail
                    ]}
                  >
                    <View style={styles.pluginTestResultHeader}>
                      {testResult.success ? (
                        <CheckCircle
                          size={13}
                          color={C.success}
                          strokeWidth={2}
                        />
                      ) : (
                        <XCircle size={13} color={C.error} strokeWidth={2} />
                      )}
                      <Text
                        style={[
                          styles.pluginTestResultStatus,
                          testResult.success
                            ? styles.pluginTestResultStatusPass
                            : styles.pluginTestResultStatusFail
                        ]}
                      >
                        {testResult.success
                          ? `PASS · ${(testResult.elapsed / 1000).toFixed(1)}s`
                          : 'FAIL'}
                      </Text>
                    </View>
                    {testResult.output ? (
                      <Text
                        style={styles.pluginTestResultOutput}
                        numberOfLines={3}
                      >
                        {testResult.output}
                      </Text>
                    ) : testResult.error ? (
                      <Text
                        style={[
                          styles.pluginTestResultOutput,
                          { color: C.error }
                        ]}
                        numberOfLines={3}
                      >
                        {testResult.error}
                      </Text>
                    ) : null}
                  </View>
                )}
              </>
            )}
            {plugins.map((plugin, idx) => {
              const isActive = activePlugin
                ? plugin.name === activePlugin
                : plugin.isActive
              const isExpanded = expandedPlugin === plugin.name
              return (
                <View key={plugin.name}>
                  {idx > 0 && <View style={styles.pluginDivider} />}
                  <TouchableOpacity
                    style={styles.pluginRow}
                    activeOpacity={isActive ? 1 : 0.7}
                    onPress={() => {
                      if (isActive) return
                      hapticLight()
                      if (!plugin.available) {
                        setExpandedPlugin(isExpanded ? null : plugin.name)
                        return
                      }
                      onSwitchPlugin?.(plugin.name)
                    }}
                  >
                    <View style={styles.pluginLeft}>
                      <View
                        style={[
                          styles.pluginDot,
                          isActive
                            ? styles.pluginDotActive
                            : plugin.available
                              ? styles.pluginDotAvailable
                              : styles.pluginDotUnavailable
                        ]}
                      />
                      <View>
                        <Text
                          style={[
                            styles.pluginName,
                            isActive && styles.pluginNameActive
                          ]}
                        >
                          {plugin.name}
                        </Text>
                        {plugin.model ? (
                          <Text style={styles.pluginMeta}>{plugin.model}</Text>
                        ) : null}
                      </View>
                    </View>
                    <View style={styles.pluginRight}>
                      {isActive ? (
                        <Text style={styles.pluginActiveTag}>active</Text>
                      ) : plugin.available ? (
                        <Text style={styles.pluginAvailableTag}>
                          tap to switch
                        </Text>
                      ) : (
                        <Text style={styles.pluginUnavailableTag}>
                          not installed
                        </Text>
                      )}
                    </View>
                  </TouchableOpacity>
                  {isExpanded && !plugin.available && (
                    <View style={styles.pluginHint}>
                      <Text style={styles.pluginHintText}>
                        {plugin.installHint ||
                          `Install ${plugin.name} to use this plugin`}
                      </Text>
                    </View>
                  )}
                </View>
              )
            })}
          </View>

          {/* Preferences */}
          <Text style={styles.groupLabel}>Preferences</Text>
          <View style={styles.section}>
            <View style={styles.settingRow}>
              <View style={styles.settingLeft}>
                <Bell size={18} color={C.textSecondary} strokeWidth={2} />
                <View>
                  <Text style={styles.settingLabel}>Notifications</Text>
                  <Text style={styles.settingHint}>
                    Alert when a response arrives
                  </Text>
                </View>
              </View>
              <Switch
                value={settings.notificationsEnabled}
                onValueChange={(val) => {
                  hapticLight()
                  onUpdateSetting('notificationsEnabled', val)
                }}
                trackColor={{ false: C.surfaceLight, true: C.accentDim }}
                thumbColor={
                  settings.notificationsEnabled ? C.accent : C.textMuted
                }
              />
            </View>
            <View style={styles.itemDivider} />
            <View style={styles.settingRow}>
              <View style={styles.settingLeft}>
                <Fingerprint
                  size={18}
                  color={C.textSecondary}
                  strokeWidth={2}
                />
                <View>
                  <Text style={styles.settingLabel}>Biometric Lock</Text>
                  <Text style={styles.settingHint}>
                    Require Face ID or fingerprint to open
                  </Text>
                </View>
              </View>
              <Switch
                value={settings.biometricEnabled}
                onValueChange={(val) => {
                  hapticLight()
                  onUpdateSetting('biometricEnabled', val)
                }}
                trackColor={{ false: C.surfaceLight, true: C.accentDim }}
                thumbColor={settings.biometricEnabled ? C.accent : C.textMuted}
              />
            </View>
            <View style={styles.itemDivider} />
            <View style={styles.settingRow}>
              <View style={styles.settingLeft}>
                <CornerDownLeft
                  size={18}
                  color={C.textSecondary}
                  strokeWidth={2}
                />
                <View>
                  <Text style={styles.settingLabel}>Send on Return</Text>
                  <Text style={styles.settingHint}>
                    Return key sends message
                  </Text>
                </View>
              </View>
              <Switch
                value={settings.sendOnReturn}
                onValueChange={(val) => {
                  hapticLight()
                  onUpdateSetting('sendOnReturn', val)
                }}
                trackColor={{ false: C.surfaceLight, true: C.accentDim }}
                thumbColor={settings.sendOnReturn ? C.accent : C.textMuted}
              />
            </View>
            <View style={styles.itemDivider} />
            <View style={styles.settingRow}>
              <View style={styles.settingLeft}>
                <Vibrate size={18} color={C.textSecondary} strokeWidth={2} />
                <View>
                  <Text style={styles.settingLabel}>Haptic Feedback</Text>
                  <Text style={styles.settingHint}>
                    Vibration on taps and events
                  </Text>
                </View>
              </View>
              <Switch
                value={settings.hapticsEnabled}
                onValueChange={(val) => {
                  hapticLight()
                  onUpdateSetting('hapticsEnabled', val)
                }}
                trackColor={{ false: C.surfaceLight, true: C.accentDim }}
                thumbColor={settings.hapticsEnabled ? C.accent : C.textMuted}
              />
            </View>
            <View style={styles.itemDivider} />
            <View style={styles.settingRow}>
              <View style={styles.settingLeft}>
                <Minimize2 size={18} color={C.textSecondary} strokeWidth={2} />
                <View>
                  <Text style={styles.settingLabel}>Reduce Motion</Text>
                  <Text style={styles.settingHint}>
                    Disable entrance animations
                  </Text>
                </View>
              </View>
              <Switch
                value={settings.reduceMotion}
                onValueChange={(val) => {
                  hapticLight()
                  onUpdateSetting('reduceMotion', val)
                }}
                trackColor={{ false: C.surfaceLight, true: C.accentDim }}
                thumbColor={settings.reduceMotion ? C.accent : C.textMuted}
              />
            </View>
          </View>

          {/* Server */}
          <Text style={styles.groupLabel}>Server</Text>
          <View style={styles.section}>
            <TouchableOpacity
              style={[
                styles.settingRow,
                isRestarting && styles.settingRowDisabled,
                restartTimedOut && styles.settingRowWarning
              ]}
              activeOpacity={0.7}
              disabled={isRestarting}
              onPress={() => {
                if (!onRestartServer || isRestarting) return
                hapticLight()
                setIsRestarting(true)
                setRestartTimedOut(false)
                onRestartServer()
                if (restartTimeoutRef.current)
                  clearTimeout(restartTimeoutRef.current)
                restartTimeoutRef.current = setTimeout(() => {
                  setIsRestarting(false)
                  setRestartTimedOut(true)
                  hapticWarning()
                }, 8000)
              }}
            >
              <View style={styles.settingLeft}>
                {isRestarting ? (
                  <ActivityIndicator size='small' color={C.textMuted} />
                ) : (
                  <RotateCcw
                    size={18}
                    color={restartTimedOut ? C.warning : C.textSecondary}
                    strokeWidth={2}
                  />
                )}
                <Text
                  style={[
                    styles.settingLabel,
                    isRestarting && { color: C.textMuted },
                    restartTimedOut && { color: C.warning }
                  ]}
                >
                  {isRestarting
                    ? 'Restarting…'
                    : restartTimedOut
                      ? 'No response — tap to retry'
                      : 'Restart Server'}
                </Text>
              </View>
            </TouchableOpacity>
          </View>

          {/* Conversation */}
          <Text style={styles.groupLabel}>Conversation</Text>
          <View style={styles.section}>
            <TouchableOpacity
              style={[
                styles.settingRow,
                !hasActiveConversation && styles.settingRowDisabled
              ]}
              onPress={() => {
                hapticLight()
                onExportConversation?.()
              }}
              disabled={!hasActiveConversation}
              activeOpacity={0.7}
            >
              <View style={styles.settingLeft}>
                <Share2
                  size={18}
                  color={hasActiveConversation ? C.textSecondary : C.textMuted}
                  strokeWidth={2}
                />
                <Text
                  style={[
                    styles.settingLabel,
                    !hasActiveConversation && { color: C.textMuted }
                  ]}
                >
                  Export to Markdown
                </Text>
              </View>
            </TouchableOpacity>
            <View style={styles.itemDivider} />
            <TouchableOpacity
              style={styles.settingRow}
              onPress={() => {
                hapticWarning()
                Alert.alert(
                  'Clear All Conversations',
                  'This will permanently delete all conversations and cannot be undone.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Clear All',
                      style: 'destructive',
                      onPress: () => {
                        hapticWarning()
                        onDeleteAllConversations?.()
                      }
                    }
                  ]
                )
              }}
              activeOpacity={0.7}
            >
              <View style={styles.settingLeft}>
                <Trash2 size={18} color={C.error} strokeWidth={2} />
                <Text style={[styles.settingLabel, { color: C.error }]}>
                  Clear All Conversations
                </Text>
              </View>
            </TouchableOpacity>
          </View>

          {/* Support */}
          <Text style={styles.groupLabel}>Support</Text>
          <View style={styles.section}>
            <TouchableOpacity
              style={styles.settingRow}
              activeOpacity={0.7}
              onPress={() => {
                hapticLight()
                Linking.openURL('https://ko-fi.com/m1ab0t')
              }}
            >
              <View style={styles.settingLeft}>
                <Heart size={18} color="#FF5E5B" strokeWidth={2} />
                <View>
                  <Text style={styles.settingLabel}>Support on Ko-fi</Text>
                  <Text style={styles.settingHint}>
                    Help keep Mia free and open
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          </View>

        </ScrollView>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.bg
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: C.border
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: C.textPrimary,
    letterSpacing: 0.2
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 8
  },
  groupLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: C.textMuted,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: 8,
    marginTop: 20,
    paddingHorizontal: 4
  },
  groupLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    marginTop: 20,
    paddingHorizontal: 4
  },
  section: {
    backgroundColor: C.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    overflow: 'hidden'
  },
  sectionGroup: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 8
  },
  itemDivider: {
    height: 1,
    backgroundColor: C.border,
    marginHorizontal: 16
  },
  fontSizeRow: {
    flexDirection: 'row',
    gap: 8,
    padding: 12
  },
  fontSizeButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center'
  },
  fontSizeButtonActive: {
    backgroundColor: C.accent,
    borderColor: C.accent
  },
  fontSizeButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: C.textSecondary
  },
  fontSizeButtonTextActive: {
    color: '#fff'
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: 16
  },
  settingRowDisabled: {
    opacity: 0.4
  },
  settingRowWarning: {
    // tint handled via inline color on children
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1
  },
  settingLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: C.textPrimary,
    letterSpacing: 0.1
  },
  settingHint: {
    fontSize: 11,
    color: C.textMuted,
    marginTop: 2,
    letterSpacing: 0.1
  },
  aboutValue: {
    fontSize: 14,
    color: C.textMuted,
    letterSpacing: 0.3
  },
  pluginDivider: {
    height: 1,
    backgroundColor: C.border,
    marginVertical: 8,
    marginHorizontal: 16
  },
  pluginRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4
  },
  pluginLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1
  },
  pluginDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: 15
  },
  pluginDotActive: {
    backgroundColor: C.accent
  },
  pluginDotAvailable: {
    backgroundColor: C.textMuted
  },
  pluginDotUnavailable: {
    backgroundColor: C.border
  },
  pluginRowSkeleton: {
    opacity: 0.4
  },
  pluginDotSkeleton: {
    backgroundColor: C.border
  },
  pluginSkeletonName: {
    height: 12,
    borderRadius: 6,
    backgroundColor: C.border,
    width: 90
  },
  pluginSkeletonTag: {
    height: 10,
    borderRadius: 5,
    backgroundColor: C.border,
    width: 50
  },
  pluginName: {
    fontSize: 14,
    fontWeight: '600',
    color: C.textPrimary,
    letterSpacing: 0.2
  },
  pluginNameActive: {
    color: C.accent
  },
  pluginMeta: {
    fontSize: 11,
    color: C.textMuted,
    marginTop: 1,
    letterSpacing: 0.2
  },
  pluginRight: {
    alignItems: 'flex-end',
    paddingRight: 20
  },
  pluginActiveTag: {
    fontSize: 11,
    color: C.accent,
    fontWeight: '600',
    letterSpacing: 0.3
  },
  pluginAvailableTag: {
    fontSize: 11,
    color: C.textMuted,
    letterSpacing: 0.2
  },
  pluginUnavailableTag: {
    fontSize: 11,
    color: C.textMuted,
    letterSpacing: 0.2
  },
  pluginHint: {
    backgroundColor: C.surfaceLight,
    borderRadius: 8,
    padding: 10,
    marginTop: 6
  },
  pluginHintText: {
    fontSize: 12,
    color: C.textSecondary,
    lineHeight: 18,
    fontFamily: MonoFont
  },
  pluginRetryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    marginTop: 4
  },
  pluginTestButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 9,
    paddingHorizontal: 14,
    marginHorizontal: 8,
    marginBottom: 4,
    borderRadius: 8,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border
  },
  pluginTestButtonDisabled: {
    opacity: 0.5
  },
  pluginTestText: {
    fontSize: 12,
    color: C.textSecondary,
    fontWeight: '500',
    letterSpacing: 0.2
  },
  pluginTestResult: {
    marginHorizontal: 8,
    marginBottom: 6,
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    gap: 4
  },
  pluginTestResultPass: {
    backgroundColor: `${C.success}10`,
    borderColor: `${C.success}40`
  },
  pluginTestResultFail: {
    backgroundColor: `${C.error}10`,
    borderColor: `${C.error}40`
  },
  pluginTestResultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  pluginTestResultStatus: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4
  },
  pluginTestResultStatusPass: {
    color: C.success
  },
  pluginTestResultStatusFail: {
    color: C.error
  },
  pluginTestResultOutput: {
    fontSize: 11,
    color: C.textSecondary,
    fontFamily: MonoFont,
    lineHeight: 16,
    marginTop: 2
  },
  pluginRetryButtonTimedOut: {
    borderColor: `${C.warning}55`,
    backgroundColor: `${C.warning}0D`
  },
  pluginRetryText: {
    fontSize: 13,
    color: C.textSecondary,
    letterSpacing: 0.2
  },
  pluginRetryTextTimedOut: {
    color: C.warning
  },
  debugSection: {
    borderColor: `${C.warning}40`,
    backgroundColor: `${C.warning}08`,
    marginTop: 24,
    marginBottom: 8
  },
  debugHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: `${C.warning}30`
  },
  debugHeaderTitle: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.2
  },
  debugTitle: {
    color: C.warning
  },
  debugBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: C.warning,
    backgroundColor: `${C.warning}22`,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    letterSpacing: 0.5,
    marginLeft: 'auto'
  },
  debugButton: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 8,
    marginLeft: 8,
    marginRight: 8
  },
  debugButtonDestructive: {
    borderColor: `${C.error}40`,
    backgroundColor: `${C.error}0D`
  },
  debugButtonText: {
    fontSize: 13,
    color: C.textSecondary,
    letterSpacing: 0.2
  },
  debugButtonDestructiveText: {
    color: C.error
  },
  debugStatus: {
    fontSize: 11,
    color: C.warning,
    marginTop: 8,
    letterSpacing: 0.2,
    textAlign: 'center'
  }
})
