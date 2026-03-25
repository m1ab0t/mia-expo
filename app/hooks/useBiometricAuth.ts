import { useState, useEffect, useCallback } from 'react'
import * as SecureStore from 'expo-secure-store'
import {
  checkBiometricAvailable,
  authenticateBiometric
} from '../components/Storage'
import { hapticWarning } from '../components/Utils'

const SETTINGS_KEY = 'mia_settings'

/**
 * Custom hook for handling biometric authentication on app mount.
 * Returns [isUnlocked, retryAuthentication, authFailed].
 *
 * `authFailed` is true after an unsuccessful biometric attempt so the
 * UI can show contextual feedback (e.g. "Tap to try again").
 */
export function useBiometricAuth(): [boolean, () => Promise<void>, boolean] {
  const [unlocked, setUnlocked] = useState(false)
  const [authFailed, setAuthFailed] = useState(false)

  const authenticate = useCallback(async () => {
    // Clear previous failure state on each new attempt
    setAuthFailed(false)

    // Respect the biometric lock setting — skip auth if disabled
    try {
      const raw = await SecureStore.getItemAsync(SETTINGS_KEY)
      if (raw) {
        const stored = JSON.parse(raw) as { biometricEnabled?: boolean }
        if (stored.biometricEnabled === false) {
          setUnlocked(true)
          return
        }
      }
    } catch {}

    const available = await checkBiometricAvailable()
    if (!available) {
      setUnlocked(true)
      return
    }
    const success = await authenticateBiometric()
    if (success) {
      setUnlocked(true)
    } else {
      setAuthFailed(true)
      hapticWarning()
    }
  }, [])

  useEffect(() => {
    authenticate()
  }, [authenticate])

  return [unlocked, authenticate, authFailed]
}
