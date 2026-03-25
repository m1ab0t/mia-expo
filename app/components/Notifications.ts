import { AppState, AppStateStatus } from 'react-native'
import * as Notifications from 'expo-notifications'

let isAppForeground = true
let lastNotifyTime = 0
let lastNotifyHash = ''

const DEBOUNCE_MS = 2000
const MAX_BODY_LEN = 256

function hashContent(s: string): string {
  let h = 0
  for (let i = 0; i < s.length; i++) {
    h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  }
  return String(h)
}

export async function initializeNotifications(): Promise<void> {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: !isAppForeground,
      shouldShowBanner: !isAppForeground,
      shouldShowList: !isAppForeground,
      shouldPlaySound: !isAppForeground,
      shouldSetBadge: false
    })
  })

  await Notifications.setNotificationChannelAsync('mia-messages', {
    name: 'Mia Messages',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    sound: 'default'
  })

  await Notifications.requestPermissionsAsync()
}

export function startAppStateTracking(): { remove: () => void } {
  const handler = (state: AppStateStatus) => {
    const wasForeground = isAppForeground
    isAppForeground = state === 'active'
    if (!wasForeground && isAppForeground) {
      Notifications.dismissAllNotificationsAsync()
      Notifications.setBadgeCountAsync(0)
    }
  }
  const sub = AppState.addEventListener('change', handler)
  return sub
}

export function maybeNotify(msgType: string, content: string): void {
  if (isAppForeground) return
  if (msgType !== 'response' && msgType !== 'chat_message') return

  const now = Date.now()
  if (now - lastNotifyTime < DEBOUNCE_MS) return

  const hash = hashContent(content)
  if (hash === lastNotifyHash) return

  lastNotifyTime = now
  lastNotifyHash = hash

  const title = 'Mia'
  const body =
    content.length > MAX_BODY_LEN
      ? content.slice(0, MAX_BODY_LEN) + '...'
      : content

  Notifications.scheduleNotificationAsync({
    content: { title, body },
    trigger: { channelId: 'mia-messages' }
  })
}

export function addNotificationResponseListener(
  callback: () => void
): Notifications.EventSubscription {
  return Notifications.addNotificationResponseReceivedListener(() => {
    callback()
  })
}
