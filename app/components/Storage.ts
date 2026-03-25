import * as SecureStore from 'expo-secure-store'
import * as LocalAuthentication from 'expo-local-authentication'
import type { SavedKeyProfile } from './Types'

const SAVED_KEYS_KEY = 'saved_topic_keys'
const MAX_SAVED_KEYS = 5

// ── Saved Key Profiles ──────────────────────────────────────────────

export async function getSavedKeyProfiles(): Promise<SavedKeyProfile[]> {
  try {
    const raw = await SecureStore.getItemAsync(SAVED_KEYS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    // Backward-compatible migration: old format was string[]
    if (
      Array.isArray(parsed) &&
      parsed.length > 0 &&
      typeof parsed[0] === 'string'
    ) {
      const migrated: SavedKeyProfile[] = (parsed as string[]).map((k) => ({
        key: k,
        label: `Key ${k.slice(0, 6)}`
      }))
      await SecureStore.setItemAsync(SAVED_KEYS_KEY, JSON.stringify(migrated))
      return migrated
    }
    return parsed as SavedKeyProfile[]
  } catch {
    return []
  }
}

export async function addSavedKeyProfile(
  key: string,
  label?: string
): Promise<void> {
  const profiles = await getSavedKeyProfiles()
  const filtered = profiles.filter((p) => p.key !== key)
  const newProfile: SavedKeyProfile = {
    key,
    label: label || `Key ${key.slice(0, 6)}`
  }
  const updated = [newProfile, ...filtered].slice(0, MAX_SAVED_KEYS)
  await SecureStore.setItemAsync(SAVED_KEYS_KEY, JSON.stringify(updated))
}

export async function removeSavedKeyProfile(key: string): Promise<void> {
  const profiles = await getSavedKeyProfiles()
  const updated = profiles.filter((p) => p.key !== key)
  await SecureStore.setItemAsync(SAVED_KEYS_KEY, JSON.stringify(updated))
}

export async function updateSavedKeyLabel(
  key: string,
  label: string
): Promise<void> {
  const profiles = await getSavedKeyProfiles()
  const updated = profiles.map((p) => (p.key === key ? { ...p, label } : p))
  await SecureStore.setItemAsync(SAVED_KEYS_KEY, JSON.stringify(updated))
}

// ── Legacy Wrappers ─────────────────────────────────────────────────

export async function getSavedKeys(): Promise<string[]> {
  const profiles = await getSavedKeyProfiles()
  return profiles.map((p) => p.key)
}

export async function addSavedKey(key: string): Promise<void> {
  return addSavedKeyProfile(key)
}

export async function removeSavedKey(key: string): Promise<void> {
  return removeSavedKeyProfile(key)
}

// ── Biometric ───────────────────────────────────────────────────────

export async function checkBiometricAvailable(): Promise<boolean> {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync()
    if (!hasHardware) return false
    const isEnrolled = await LocalAuthentication.isEnrolledAsync()
    return isEnrolled
  } catch {
    return false
  }
}

export async function authenticateBiometric(): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock Mia',
      fallbackLabel: 'Use passcode',
      disableDeviceFallback: false
    })
    return result.success
  } catch {
    return false
  }
}
