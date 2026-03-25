import { useState, useEffect, useCallback, useRef } from 'react'
import * as SecureStore from 'expo-secure-store'

const SETTINGS_KEY = 'mia_settings'

export type FontSizeOption = 'small' | 'medium' | 'large'
export type LayoutDensityOption = 'compact' | 'comfortable' | 'spacious'
export type ConversationSortOrder = 'recent' | 'alphabetical' | 'oldest'

export type AppSettings = {
  fontSize: FontSizeOption
  layoutDensity: LayoutDensityOption
  notificationsEnabled: boolean
  biometricEnabled: boolean
  showToolTimelineInChat: boolean
  sendOnReturn: boolean
  hapticsEnabled: boolean
  reduceMotion: boolean
  pinnedConversationIds: string[]
  archivedConversationIds: string[]
  /** IDs of bookmarked timeline entries, persisted across sessions. */
  bookmarkedMessageIds: string[]
  /** Map of conversation ID → color label name for visual organization. */
  conversationColorLabels: Record<string, string>
  /** Sort order for unpinned conversations in the sidebar. */
  conversationSortOrder: ConversationSortOrder
}

const DEFAULT_SETTINGS: AppSettings = {
  fontSize: 'medium',
  layoutDensity: 'comfortable',
  notificationsEnabled: true,
  biometricEnabled: true,
  showToolTimelineInChat: true,
  sendOnReturn: false,
  hapticsEnabled: true,
  reduceMotion: false,
  pinnedConversationIds: [],
  archivedConversationIds: [],
  bookmarkedMessageIds: [],
  conversationColorLabels: {},
  conversationSortOrder: 'recent'
}

export interface UseSettingsOptions {
  /** Called with a user-facing message when a load or save operation fails. */
  onError?: (message: string) => void
}

export function useSettings(options?: UseSettingsOptions) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [loaded, setLoaded] = useState(false)
  const onErrorRef = useRef(options?.onError)
  onErrorRef.current = options?.onError

  useEffect(() => {
    SecureStore.getItemAsync(SETTINGS_KEY)
      .then((raw) => {
        if (raw) {
          try {
            setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(raw) })
          } catch (e) {
            console.warn('[useSettings] Failed to parse stored settings:', e)
            onErrorRef.current?.('Settings data was corrupted — using defaults')
          }
        }
        setLoaded(true)
      })
      .catch((e) => {
        console.warn('[useSettings] SecureStore read failed:', e)
        onErrorRef.current?.('Couldn\u2019t restore your settings')
        setLoaded(true)
      })
  }, [])

  const updateSetting = useCallback(
    <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
      setSettings((prev) => {
        const next = { ...prev, [key]: value }
        SecureStore.setItemAsync(SETTINGS_KEY, JSON.stringify(next)).catch(
          (e) => {
            console.warn('[useSettings] SecureStore write failed:', e)
            onErrorRef.current?.('Couldn\u2019t save that setting')
          }
        )
        return next
      })
    },
    []
  )

  return { settings, updateSetting, loaded }
}
