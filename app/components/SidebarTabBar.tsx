/**
 * SidebarTabBar — the three-tab navigation bar (Chats / Logs / Config)
 * rendered at the top of the sidebar panel.
 *
 * Extracted from Sidebar.tsx to keep tab-switching UI isolated from the
 * heavier conversation-list and config logic.
 */
import React, { type FC } from 'react'
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native'
import {
  MessageCircle,
  FileText,
  Settings as SettingsIcon
} from 'lucide-react-native'
import { C } from './Colors'
import { hapticLight } from './Utils'

export type SidebarTab = 'chats' | 'logs' | 'config'

type SidebarTabBarProps = {
  activeTab: SidebarTab
  onTabChange: (tab: SidebarTab) => void
  /** Total error + warn log count shown as a badge on the Logs tab. */
  logAlertCount: number
  /** Number of error-level logs — drives badge colour (red vs amber). */
  logErrorCount: number
}

export const SidebarTabBar: FC<SidebarTabBarProps> = ({
  activeTab,
  onTabChange,
  logAlertCount,
  logErrorCount
}) => (
  <View style={styles.tabBar}>
    <TouchableOpacity
      style={[styles.tab, activeTab === 'chats' && styles.tabActive]}
      onPress={() => {
        hapticLight()
        onTabChange('chats')
      }}
      activeOpacity={0.7}
      accessibilityLabel='Chats'
      accessibilityRole='tab'
      accessibilityState={{ selected: activeTab === 'chats' }}
    >
      <MessageCircle
        size={14}
        color={activeTab === 'chats' ? C.textPrimary : C.textMuted}
        strokeWidth={2}
      />
      <Text
        style={[
          styles.tabText,
          activeTab === 'chats' && styles.tabTextActive
        ]}
      >
        Chats
      </Text>
    </TouchableOpacity>

    <TouchableOpacity
      style={[styles.tab, activeTab === 'logs' && styles.tabActive]}
      onPress={() => {
        hapticLight()
        onTabChange('logs')
      }}
      activeOpacity={0.7}
      accessibilityLabel={
        logAlertCount > 0
          ? `Logs, ${logAlertCount} alert${logAlertCount !== 1 ? 's' : ''}`
          : 'Logs'
      }
      accessibilityRole='tab'
      accessibilityState={{ selected: activeTab === 'logs' }}
    >
      <FileText
        size={14}
        color={activeTab === 'logs' ? C.textPrimary : C.textMuted}
        strokeWidth={2}
      />
      <Text
        style={[
          styles.tabText,
          activeTab === 'logs' && styles.tabTextActive
        ]}
      >
        Logs
      </Text>
      {logAlertCount > 0 && (
        <View
          style={[
            styles.tabBadge,
            logErrorCount > 0 ? styles.tabBadgeError : styles.tabBadgeWarn
          ]}
        >
          <Text
            style={[
              styles.tabBadgeText,
              logErrorCount > 0
                ? styles.tabBadgeTextError
                : styles.tabBadgeTextWarn
            ]}
          >
            {logAlertCount > 99 ? '99+' : logAlertCount}
          </Text>
        </View>
      )}
    </TouchableOpacity>

    <TouchableOpacity
      style={[styles.tab, activeTab === 'config' && styles.tabActive]}
      onPress={() => {
        hapticLight()
        onTabChange('config')
      }}
      activeOpacity={0.7}
      accessibilityLabel='Config'
      accessibilityRole='tab'
      accessibilityState={{ selected: activeTab === 'config' }}
    >
      <SettingsIcon
        size={14}
        color={activeTab === 'config' ? C.textPrimary : C.textMuted}
        strokeWidth={2}
      />
      <Text
        style={[
          styles.tabText,
          activeTab === 'config' && styles.tabTextActive
        ]}
      >
        Config
      </Text>
    </TouchableOpacity>
  </View>
)

const styles = StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 4,
    borderBottomWidth: 1,
    borderBottomColor: C.border
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 8
  },
  tabActive: {
    backgroundColor: C.surfaceLight
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: C.textMuted,
    letterSpacing: 0.2
  },
  tabTextActive: {
    color: C.textPrimary
  },
  tabBadge: {
    backgroundColor: C.surfaceLight,
    borderRadius: 8,
    minWidth: 18,
    height: 16,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: C.border
  },
  tabBadgeError: {
    backgroundColor: `${C.error}22`,
    borderColor: `${C.error}55`
  },
  tabBadgeWarn: {
    backgroundColor: `${C.warning}22`,
    borderColor: `${C.warning}55`
  },
  tabBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: C.textMuted
  },
  tabBadgeTextError: {
    color: C.error
  },
  tabBadgeTextWarn: {
    color: C.warning
  }
})
