import { NativeModules, Platform } from 'react-native'

const { MiaService } = NativeModules

export function startForegroundService(): void {
  if (Platform.OS === 'android' && MiaService) {
    try {
      MiaService.startService()
    } catch (e) {
      console.warn('Failed to start foreground service:', e)
    }
  }
}

export function stopForegroundService(): void {
  if (Platform.OS === 'android' && MiaService) {
    try {
      MiaService.stopService()
    } catch (e) {
      console.warn('Failed to stop foreground service:', e)
    }
  }
}

export async function requestBatteryOptimization(): Promise<boolean> {
  if (Platform.OS === 'android' && MiaService) {
    return MiaService.requestBatteryOptimization()
  }
  return true
}

export async function isServiceRunning(): Promise<boolean> {
  if (Platform.OS === 'android' && MiaService) {
    return MiaService.isRunning()
  }
  return false
}
