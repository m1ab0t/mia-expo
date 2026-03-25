const RECONNECT_BASE_MS = 1000
const RECONNECT_MAX_MS = 30000
/** How long to wait after a refresh before scheduling the next retry. */
const RETRY_AFTER_REFRESH_MS = 5000

export function createReconnect({ getDiscovery, getConnection, sendStatus }) {
  let reconnectDelay = RECONNECT_BASE_MS
  let reconnectTimer = null
  let retryTimer = null

  function schedule() {
    cancel()
    const jitter = reconnectDelay * (0.8 + Math.random() * 0.4)
    const delay = Math.min(jitter, RECONNECT_MAX_MS)
    const delaySec = Math.round(delay / 1000)
    sendStatus(`🔄 Reconnecting in ${delaySec}s...`)
    console.log(
      `[Backend] Scheduling reconnect in ${delaySec}s (base ${reconnectDelay}ms)`
    )
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      attemptRefresh()
      reconnectDelay = Math.min(reconnectDelay * 2, RECONNECT_MAX_MS)
    }, delay)
  }

  /**
   * Perform a discovery.refresh() and schedule a follow-up retry if the
   * connection hasn't been established after RETRY_AFTER_REFRESH_MS.
   */
  function attemptRefresh() {
    console.log('[Backend] Attempting reconnect via discovery.refresh()')
    try {
      getDiscovery()?.refresh()
    } catch (err) {
      console.error('[Backend] discovery.refresh() failed:', err.message)
    }

    // If we're still not connected after the refresh window, try again.
    if (retryTimer) clearTimeout(retryTimer)
    retryTimer = setTimeout(() => {
      retryTimer = null
      if (!getConnection()) {
        console.log('[Backend] Still disconnected after refresh, retrying...')
        schedule()
      }
    }, RETRY_AFTER_REFRESH_MS)
  }

  /**
   * Immediately refresh DHT discovery without backoff delay.
   * Called on worklet resume to re-announce on the DHT ASAP.
   * If already connected, this is a no-op.
   */
  function refreshNow() {
    if (getConnection()) return // Already connected, skip
    console.log('[Backend] Immediate discovery refresh (worklet resumed)')
    cancel() // Cancel any pending scheduled reconnect
    reconnectDelay = RECONNECT_BASE_MS // Reset backoff
    attemptRefresh()
  }

  function cancel() {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
    if (retryTimer) {
      clearTimeout(retryTimer)
      retryTimer = null
    }
  }

  function reset() {
    cancel()
    reconnectDelay = RECONNECT_BASE_MS
  }

  return { schedule, cancel, reset, refreshNow }
}
