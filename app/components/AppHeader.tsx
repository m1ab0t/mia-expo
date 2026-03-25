import React, { useEffect, useRef, useState } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Easing,
  Modal,
  ActivityIndicator
} from 'react-native'
import Reanimated, { ZoomIn, ZoomOut } from 'react-native-reanimated'
import { Menu, SquarePen, ChevronDown, Bookmark } from 'lucide-react-native'
import { C } from './Colors'
import { hapticLight } from './Utils'
import { PulseRing } from './PulseRing'
import { useUIState } from '../hooks/useUIState'
import type { PluginInfo } from '../hooks/usePlugins'
import type { InteractionMode } from '../hooks/useMode'

interface AppHeaderProps {
  headerSlide: Animated.Value
  paddingTop: number
  onOpenSidebar: () => void
  onNewConversation: () => void
  /** Title of the currently active conversation; falls back to 'Mia' when absent. */
  conversationTitle?: string
  /** Name of the currently active plugin (e.g. "claude-code"). */
  activePlugin?: string | null
  /** Number of conversations with unseen activity. */
  unreadCount?: number
  /** Called when the user taps the conversation title to view info. */
  onTitlePress?: () => void
  /** Number of bookmarks in the current conversation. */
  bookmarkCount?: number
  /** Called when the user taps the bookmark icon to open the bookmarks browser. */
  onOpenBookmarks?: () => void
  /** Optional action bar to render in place of header content (e.g. MessageActionBar). */
  actionBar?: React.ReactNode
  /** Available plugins from the daemon. */
  plugins?: PluginInfo[]
  /** Called when the user selects a plugin from the picker. */
  onSwitchPlugin?: (name: string) => void
  /** Whether a plugin switch is in progress. */
  isSwitching?: boolean
  /** Whether the plugin list is loading from the daemon. */
  isPluginsLoading?: boolean
  /** Called when the plugin picker opens to request fresh plugin data. */
  onRequestPlugins?: () => void
  /** Current interaction mode (coding or general). */
  activeMode?: InteractionMode
  /** Whether a mode switch is in progress. */
  isModeSwitching?: boolean
  /** Called when the user toggles the interaction mode. */
  onSwitchMode?: (mode: InteractionMode) => void
  /** Whether the app is in offline cache mode. */
  isOffline?: boolean
}

export function AppHeader({
  headerSlide,
  paddingTop,
  onOpenSidebar,
  onNewConversation,
  conversationTitle,
  activePlugin,
  unreadCount = 0,
  onTitlePress,
  bookmarkCount = 0,
  onOpenBookmarks,
  actionBar,
  plugins = [],
  onSwitchPlugin,
  isSwitching = false,
  isPluginsLoading = false,
  onRequestPlugins,
  activeMode = 'coding',
  isModeSwitching = false,
  onSwitchMode,
  isOffline = false
}: AppHeaderProps): React.JSX.Element {
  const { isConnected, workletRPC, selectedMessage, connectionStatusText } =
    useUIState()
  const hasRPC = workletRPC !== null || isOffline
  const hasSelectedMessage = selectedMessage !== null
  const isReconnecting = connectionStatusText === 'reconnecting…'

  const [showPluginPicker, setShowPluginPicker] = useState(false)

  // Pulsing animation for the reconnecting dot
  const reconnectPulse = useRef(new Animated.Value(1)).current
  const reconnectPulseLoop = useRef<Animated.CompositeAnimation | null>(null)

  useEffect(() => {
    if (isReconnecting) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(reconnectPulse, {
            toValue: 0.3,
            duration: 600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true
          }),
          Animated.timing(reconnectPulse, {
            toValue: 1,
            duration: 600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true
          })
        ])
      )
      reconnectPulseLoop.current = loop
      loop.start()
    } else {
      reconnectPulseLoop.current?.stop()
      reconnectPulseLoop.current = null
      reconnectPulse.setValue(1)
    }
    return () => {
      reconnectPulseLoop.current?.stop()
    }
  }, [isReconnecting])

  // Show conversation title when one is active; fall back to app name
  const displayTitle =
    conversationTitle && conversationTitle.trim().length > 0
      ? conversationTitle
      : 'Mia'
  const hasConvTitle = Boolean(
    conversationTitle && conversationTitle.trim().length > 0
  )
  const isTitleTappable = hasConvTitle && !!onTitlePress

  const availablePlugins = plugins.filter((p) => p.available)

  return (
    <Animated.View
      style={[
        styles.header,
        {
          paddingTop,
          transform: [{ translateY: headerSlide }]
        }
      ]}
    >
      {hasSelectedMessage && actionBar ? (
        actionBar
      ) : (
        <View style={styles.headerInner}>
          {hasRPC && (
            <View>
              <TouchableOpacity
                style={styles.menuButton}
                onPress={() => {
                  hapticLight()
                  onOpenSidebar()
                }}
                activeOpacity={0.7}
                accessibilityLabel={
                  unreadCount > 0
                    ? `Open sidebar, ${unreadCount} unread`
                    : 'Open sidebar'
                }
                accessibilityRole='button'
              >
                <Menu size={20} color={C.textSecondary} strokeWidth={2} />
              </TouchableOpacity>
              {unreadCount > 0 && (
                <Reanimated.View
                  entering={ZoomIn.duration(200)}
                  exiting={ZoomOut.duration(150)}
                  style={styles.unreadBadge}
                  pointerEvents='none'
                >
                  <Text style={styles.unreadBadgeText}>
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </Text>
                </Reanimated.View>
              )}
            </View>
          )}
          <TouchableOpacity
            style={styles.headerLeft}
            activeOpacity={isTitleTappable ? 0.6 : 1}
            onPress={
              isTitleTappable
                ? () => {
                    hapticLight()
                    onTitlePress()
                  }
                : undefined
            }
            disabled={!isTitleTappable}
            accessibilityLabel={
              isTitleTappable ? `View info for ${displayTitle}` : undefined
            }
            accessibilityRole={isTitleTappable ? 'button' : undefined}
          >
            <View style={styles.headerTitleWrap}>
              <View style={styles.headerTitleRow}>
                <Text
                  style={[
                    styles.headerTitle,
                    hasConvTitle && styles.headerTitleConv
                  ]}
                  numberOfLines={1}
                  accessibilityRole='header'
                >
                  {displayTitle}
                </Text>
                {isTitleTappable && (
                  <ChevronDown
                    size={14}
                    color={C.textMuted}
                    strokeWidth={2}
                    style={styles.titleChevron}
                  />
                )}
              </View>
              {hasRPC && (
                <View style={styles.headerStatus}>
                  {isOffline ? (
                    <>
                      <View style={styles.statusDotWrap}>
                        <View
                          style={[styles.statusDot, styles.statusDotOffline]}
                        />
                      </View>
                      <Text style={styles.offlineBadge}>Offline</Text>
                    </>
                  ) : (
                    <>
                      <View style={styles.statusDotWrap}>
                        {isReconnecting ? (
                          <Animated.View
                            style={[
                              styles.statusDot,
                              styles.statusDotReconnecting,
                              { opacity: reconnectPulse }
                            ]}
                          />
                        ) : (
                          <>
                            <View
                              style={[
                                styles.statusDot,
                                isConnected
                                  ? styles.statusDotOnline
                                  : styles.statusDotOffline
                              ]}
                            />
                            <PulseRing active={isConnected} />
                          </>
                        )}
                      </View>
                      <Text style={styles.headerSubtitle} numberOfLines={1}>
                        {connectionStatusText ||
                          (isConnected ? 'online' : 'disconnected')}
                      </Text>
                      {isConnected && activePlugin && (
                        <TouchableOpacity
                          style={styles.pluginChip}
                          onPress={() => {
                            hapticLight()
                            onRequestPlugins?.()
                            setShowPluginPicker(true)
                          }}
                          activeOpacity={0.6}
                          accessibilityLabel={`Active plugin: ${activePlugin}. Tap to switch.`}
                          accessibilityRole='button'
                        >
                          <Text style={styles.pluginChipText} numberOfLines={1}>
                            {activePlugin}
                          </Text>
                          <ChevronDown
                            size={10}
                            color={C.textMuted}
                            strokeWidth={2.5}
                          />
                        </TouchableOpacity>
                      )}
                      {isConnected && onSwitchMode && (
                        <TouchableOpacity
                          style={[
                            styles.modeChip,
                            activeMode === 'general' && styles.modeChipGeneral
                          ]}
                          onPress={() => {
                            hapticLight()
                            const next =
                              activeMode === 'coding' ? 'general' : 'coding'
                            onSwitchMode(next)
                          }}
                          disabled={isModeSwitching}
                          activeOpacity={0.6}
                          accessibilityLabel={`Mode: ${activeMode}. Tap to switch.`}
                          accessibilityRole='button'
                        >
                          {isModeSwitching ? (
                            <ActivityIndicator
                              size={8}
                              color={C.textMuted}
                            />
                          ) : (
                            <Text
                              style={[
                                styles.modeChipText,
                                activeMode === 'general' &&
                                  styles.modeChipTextGeneral
                              ]}
                              numberOfLines={1}
                            >
                              {activeMode}
                            </Text>
                          )}
                        </TouchableOpacity>
                      )}
                    </>
                  )}
                </View>
              )}
            </View>
          </TouchableOpacity>
          {hasRPC && bookmarkCount > 0 && onOpenBookmarks && (
            <View>
              <TouchableOpacity
                style={styles.newChatButton}
                onPress={() => {
                  hapticLight()
                  onOpenBookmarks()
                }}
                activeOpacity={0.7}
                accessibilityLabel={`View ${bookmarkCount} bookmark${bookmarkCount === 1 ? '' : 's'}`}
                accessibilityRole='button'
              >
                <Bookmark
                  size={18}
                  color={C.warning}
                  strokeWidth={2}
                  fill={C.warning}
                />
              </TouchableOpacity>
              <Reanimated.View
                entering={ZoomIn.duration(200)}
                exiting={ZoomOut.duration(150)}
                style={styles.bookmarkBadge}
                pointerEvents='none'
              >
                <Text style={styles.bookmarkBadgeText}>
                  {bookmarkCount > 9 ? '9+' : bookmarkCount}
                </Text>
              </Reanimated.View>
            </View>
          )}
          {hasRPC && (
            <TouchableOpacity
              style={styles.newChatButton}
              onPress={() => {
                hapticLight()
                onNewConversation()
              }}
              activeOpacity={0.7}
              accessibilityLabel='New chat'
              accessibilityRole='button'
            >
              <SquarePen size={20} color={C.textSecondary} strokeWidth={2} />
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Plugin picker dropdown */}
      <Modal
        visible={showPluginPicker}
        transparent
        animationType='fade'
        onRequestClose={() => {
          hapticLight()
          setShowPluginPicker(false)
        }}
      >
        <TouchableOpacity
          style={styles.pluginPickerOverlay}
          activeOpacity={1}
          onPress={() => {
            hapticLight()
            setShowPluginPicker(false)
          }}
        >
          <View
            style={[styles.pluginPickerCard, { top: paddingTop + 52 }]}
            onStartShouldSetResponder={() => true}
          >
            {isSwitching && (
              <View style={styles.pluginPickerLoading}>
                <ActivityIndicator size='small' color={C.accent} />
                <Text style={styles.pluginPickerLoadingText}>Switching…</Text>
              </View>
            )}
            {!isSwitching &&
              isPluginsLoading &&
              availablePlugins.length === 0 && (
                <View style={styles.pluginPickerLoading}>
                  <ActivityIndicator size='small' color={C.textMuted} />
                </View>
              )}
            {!isSwitching &&
              availablePlugins.map((plugin) => (
                <TouchableOpacity
                  key={plugin.name}
                  style={[
                    styles.pluginPickerRow,
                    plugin.name === activePlugin && styles.pluginPickerRowActive
                  ]}
                  onPress={() => {
                    hapticLight()
                    if (plugin.name === activePlugin) {
                      setShowPluginPicker(false)
                      return
                    }
                    onSwitchPlugin?.(plugin.name)
                    setShowPluginPicker(false)
                  }}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.pluginPickerDot,
                      plugin.name === activePlugin
                        ? styles.pluginPickerDotActive
                        : styles.pluginPickerDotAvailable
                    ]}
                  />
                  <View style={styles.pluginPickerInfo}>
                    <Text
                      style={[
                        styles.pluginPickerName,
                        plugin.name === activePlugin &&
                          styles.pluginPickerNameActive
                      ]}
                      numberOfLines={1}
                    >
                      {plugin.name}
                    </Text>
                    {plugin.model && (
                      <Text style={styles.pluginPickerModel} numberOfLines={1}>
                        {plugin.model}
                      </Text>
                    )}
                  </View>
                  {plugin.name === activePlugin && (
                    <Text style={styles.pluginPickerActiveTag}>active</Text>
                  )}
                </TouchableOpacity>
              ))}
            {!isSwitching &&
              !isPluginsLoading &&
              availablePlugins.length === 0 && (
                <Text style={styles.pluginPickerEmpty}>
                  No plugins available
                </Text>
              )}
          </View>
        </TouchableOpacity>
      </Modal>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  header: {
    paddingTop: 44,
    paddingBottom: 14,
    paddingHorizontal: 20,
    backgroundColor: C.surface,
    borderBottomWidth: 1,
    borderBottomColor: C.border
  },
  headerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1
  },
  headerTitleWrap: {
    flex: 1,
    minWidth: 0,
    paddingRight: 20
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0
  },
  titleChevron: {
    marginLeft: 3,
    marginTop: 1
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: C.textPrimary,
    letterSpacing: 0.5,
    flexShrink: 1
  },
  /** Slightly smaller weight when showing a real conversation title so it doesn't overpower. */
  headerTitleConv: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0.2
  },
  headerStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 1,
    gap: 6
  },
  statusDotWrap: {
    width: 8,
    height: 8,
    alignItems: 'center',
    justifyContent: 'center'
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5
  },
  statusDotOnline: {
    backgroundColor: C.accent,
    shadowColor: C.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 4
  },
  statusDotOffline: {
    backgroundColor: C.error,
    shadowColor: C.error,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 3
  },
  statusDotReconnecting: {
    backgroundColor: C.warning,
    shadowColor: C.warning,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 4
  },
  headerSubtitle: {
    fontSize: 12,
    color: C.textSecondary,
    letterSpacing: 0.3,
    flexShrink: 1
  },
  offlineBadge: {
    fontSize: 12,
    color: C.textMuted,
    letterSpacing: 0.3,
    fontWeight: '500'
  },
  menuButton: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  unreadBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: C.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: C.surface
  },
  unreadBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#fff',
    letterSpacing: 0.2
  },
  newChatButton: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  bookmarkBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: C.warning,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: C.surface
  },
  bookmarkBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#fff',
    letterSpacing: 0.2
  },
  // Plugin chip in subtitle line
  pluginChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 6,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    marginLeft: 2
  },
  pluginChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: C.textSecondary,
    letterSpacing: 0.2
  },
  // Mode chip (coding/general toggle)
  modeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 6,
    backgroundColor: C.surfaceLight,
    borderWidth: 1,
    borderColor: C.border,
    marginLeft: 2,
    minWidth: 42
  },
  modeChipGeneral: {
    backgroundColor: C.generalModeDim,
    borderColor: C.generalModeBorder
  },
  modeChipText: {
    fontSize: 10,
    fontWeight: '600',
    color: C.textMuted,
    letterSpacing: 0.3,
    textTransform: 'uppercase'
  },
  modeChipTextGeneral: {
    color: C.generalMode
  },
  // Plugin picker modal
  pluginPickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)'
  },
  pluginPickerCard: {
    position: 'absolute',
    left: 20,
    right: 20,
    backgroundColor: C.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    paddingVertical: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8
  },
  pluginPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 10
  },
  pluginPickerRowActive: {
    backgroundColor: C.surfaceLight
  },
  pluginPickerDot: {
    width: 8,
    height: 8,
    borderRadius: 4
  },
  pluginPickerDotActive: {
    backgroundColor: C.accent
  },
  pluginPickerDotAvailable: {
    backgroundColor: C.textMuted
  },
  pluginPickerInfo: {
    flex: 1,
    minWidth: 0
  },
  pluginPickerName: {
    fontSize: 14,
    fontWeight: '600',
    color: C.textPrimary
  },
  pluginPickerNameActive: {
    color: C.accent
  },
  pluginPickerModel: {
    fontSize: 11,
    color: C.textMuted,
    marginTop: 1
  },
  pluginPickerActiveTag: {
    fontSize: 11,
    fontWeight: '600',
    color: C.accent,
    letterSpacing: 0.2
  },
  pluginPickerLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14
  },
  pluginPickerLoadingText: {
    fontSize: 13,
    color: C.textMuted
  },
  pluginPickerEmpty: {
    fontSize: 13,
    color: C.textMuted,
    textAlign: 'center',
    paddingVertical: 14
  }
})
