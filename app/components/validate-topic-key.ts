/**
 * Validates a Hyperswarm topic key before P2P connection.
 *
 * A valid key is exactly 64 lowercase/uppercase hex characters (32 bytes).
 * Rejects degenerate keys (all zeros, all same char) that would collide
 * on the DHT or indicate a malformed/malicious QR payload.
 */

export interface TopicKeyValidation {
  valid: boolean
  /** Normalised 64-char lowercase hex string (only set when valid) */
  hex?: string
  error?: string
}

const HEX_64_RE = /^[0-9a-fA-F]{64}$/
const BASE64_32B_RE = /^[A-Za-z0-9+/]{43}=$|^[A-Za-z0-9+/]{44}$/
const ALL_SAME_CHAR_RE = /^(.)\1+$/

/**
 * Parse a raw scanned/pasted string into a validated 64-char hex topic key.
 *
 * Accepts:
 *  - 64-character hex string
 *  - Base64-encoded 32-byte key (44 chars, with or without `=` padding)
 *
 * Rejects:
 *  - Wrong length / non-hex after normalisation
 *  - All-zero key (degenerate DHT topic)
 *  - Repeated single-character key (trivially guessable)
 *  - Any input that doesn't decode to exactly 32 bytes
 */
export function validateTopicKey(raw: string): TopicKeyValidation {
  const trimmed = raw.trim()

  if (!trimmed) {
    return { valid: false, error: 'Empty key' }
  }

  let hex: string | null = null

  // Try raw hex first
  if (HEX_64_RE.test(trimmed)) {
    hex = trimmed.toLowerCase()
  }

  // Try base64-encoded 32-byte key
  if (!hex && BASE64_32B_RE.test(trimmed)) {
    try {
      const decoded =
        typeof atob === 'function'
          ? Uint8Array.from(atob(trimmed), (c) => c.charCodeAt(0))
          : Buffer.from(trimmed, 'base64')

      if (decoded.length === 32) {
        hex = Array.from(decoded, (b) => b.toString(16).padStart(2, '0')).join(
          ''
        )
      }
    } catch {
      // base64 decode failed — fall through
    }
  }

  if (!hex) {
    return {
      valid: false,
      error:
        'Invalid format — expected 64-char hex or base64-encoded 32-byte key'
    }
  }

  // Reject degenerate keys
  if (/^0+$/.test(hex)) {
    return { valid: false, error: 'Rejected — all-zero key is not allowed' }
  }

  if (ALL_SAME_CHAR_RE.test(hex)) {
    return {
      valid: false,
      error: 'Rejected — trivial key (single repeated character)'
    }
  }

  return { valid: true, hex }
}
