import b4a from 'b4a'

const PING_INTERVAL_MS = 15000
const PONG_TIMEOUT_MS = 45000

export function createHeartbeat({ getConnection, onTimeout }) {
  let heartbeatInterval = null
  let lastPongReceived = 0
  let paused = false

  function start() {
    stop()
    paused = false
    lastPongReceived = Date.now()
    heartbeatInterval = setInterval(() => {
      if (paused) return // Skip heartbeat checks while suspended
      const conn = getConnection()
      if (!conn) {
        stop()
        return
      }
      if (Date.now() - lastPongReceived > PONG_TIMEOUT_MS) {
        console.warn(
          `[Backend] Heartbeat timeout — no pong in ${PONG_TIMEOUT_MS / 1000}s, connection dead`
        )
        stop()
        onTimeout()
        return
      }
      try {
        conn.write(b4a.from(JSON.stringify({ type: 'ping' }) + '\n'))
      } catch (err) {
        console.error('[Backend] Failed to send ping:', err.message)
        stop()
        onTimeout()
      }
    }, PING_INTERVAL_MS)
  }

  function stop() {
    paused = false
    if (heartbeatInterval) {
      clearInterval(heartbeatInterval)
      heartbeatInterval = null
    }
  }

  /**
   * Pause heartbeat checks during worklet suspension.
   * The interval keeps ticking but checks are skipped, preventing
   * false timeout kills while the app is backgrounded.
   */
  function pause() {
    paused = true
    console.log('[Backend] Heartbeat paused (worklet suspending)')
  }

  /**
   * Resume heartbeat after worklet wakes up.
   * Resets the pong timestamp so we don't immediately timeout
   * from time elapsed during suspension.
   */
  function resume() {
    if (!heartbeatInterval) return // Not running, nothing to resume
    paused = false
    lastPongReceived = Date.now() // Reset — time spent suspended doesn't count
    console.log('[Backend] Heartbeat resumed')
  }

  function receivedPong() {
    lastPongReceived = Date.now()
  }

  return { start, stop, pause, resume, receivedPong }
}
