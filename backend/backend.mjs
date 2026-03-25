// /* global Bare, BareKit */

import RPC from 'bare-rpc'
import Hyperswarm from 'hyperswarm'
import b4a from 'b4a'
import goodbye from 'graceful-goodbye'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'bare-fs'
import { homedir, platform, hostname } from 'bare-os'
import { join } from 'bare-path'
import { RPC_MESSAGE, RPC_HEALTH_CHECK } from '../rpc-commands.mjs'
import { createLogger } from './logger.mjs'
import { createHeartbeat } from './heartbeat.mjs'
import { createReconnect } from './reconnect.mjs'
import { createMessageHandler } from './message-handler.mjs'
import { createRpcHandler } from './rpc-handler.mjs'

const { IPC } = BareKit

const topicKey = Bare.argv[1]

if (!topicKey) {
  console.error('Error: No P2P topic key provided')
  Bare.exit(1)
}

// Validate topic key before attempting any network operations.
// Must be exactly 64 hex chars (32 bytes), not degenerate.
if (!/^[0-9a-fA-F]{64}$/.test(topicKey)) {
  console.error(
    `Error: Invalid topic key format (expected 64 hex chars, got ${topicKey.length} chars)`
  )
  Bare.exit(1)
}
if (/^(.)\1+$/.test(topicKey)) {
  console.error(
    'Error: Rejected degenerate topic key (single repeated character)'
  )
  Bare.exit(1)
}

// Shared mutable state
let p2pConnection = null
let dataBuffer = ''
const MAX_CONN_BUFFER_BYTES = 1024 * 1024

const getConnection = () => p2pConnection

// Set up RPC with the mobile app
const rpcHandler = createRpcHandler({ getConnection })
const rpc = new RPC(IPC, (req) => rpcHandler(req))

// Initialise logger (overrides console methods as a side effect)
const { sendStatus, logSuccess } = createLogger(rpc)

// Stable device identifier for deduping stale connections on the daemon.
const DEVICE_ID_PATH = join(homedir(), '.mia')
const DEVICE_ID_FILE = join(DEVICE_ID_PATH, 'device-id')

function getOrCreateDeviceId() {
  try {
    if (existsSync(DEVICE_ID_FILE)) {
      const id = readFileSync(DEVICE_ID_FILE, 'utf8').trim()
      if (id) return id
    }
  } catch {}

  const id = `mia-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  try {
    if (!existsSync(DEVICE_ID_PATH)) {
      mkdirSync(DEVICE_ID_PATH, { recursive: true })
    }
    writeFileSync(DEVICE_ID_FILE, id, 'utf8')
  } catch {}
  return id
}

const deviceId = getOrCreateDeviceId()

// Stable Hyperswarm seed so this device always presents the same public key.
// Without a seed, every worklet restart generates a fresh ephemeral keypair,
// causing the daemon to accumulate duplicate connections (one per restart)
// until the old ones are killed by keepalive ~30 s later.
const SWARM_SEED_FILE = join(DEVICE_ID_PATH, 'swarm-seed')

function getOrCreateSwarmSeed() {
  try {
    if (existsSync(SWARM_SEED_FILE)) {
      const hex = readFileSync(SWARM_SEED_FILE, 'utf8').trim()
      if (/^[0-9a-f]{64}$/.test(hex)) return b4a.from(hex, 'hex')
    }
  } catch {}

  const bytes = new Uint8Array(32)
  for (let i = 0; i < 32; i++) bytes[i] = Math.floor(Math.random() * 256)
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
  try {
    if (!existsSync(DEVICE_ID_PATH))
      mkdirSync(DEVICE_ID_PATH, { recursive: true })
    writeFileSync(SWARM_SEED_FILE, hex, 'utf8')
  } catch {}
  return b4a.from(hex, 'hex')
}

const swarmSeed = getOrCreateSwarmSeed()

// Initialise reconnection logic
let discovery // assigned after swarm.join
const reconnect = createReconnect({
  getDiscovery: () => discovery,
  getConnection,
  sendStatus
})

// Initialise heartbeat
const heartbeat = createHeartbeat({
  getConnection,
  onTimeout() {
    try {
      p2pConnection.destroy()
    } catch {}
    p2pConnection = null
    sendStatus('❌ Connection lost (heartbeat timeout)')
    reconnect.schedule()
  }
})

// Initialise message handler
const processMessage = createMessageHandler(rpc)

// ---------------------------------------------------------------------------
// Bare suspend / resume lifecycle
// ---------------------------------------------------------------------------
// When the mobile app goes to background, the OS may suspend this worklet.
// Bare emits 'suspend' before freezing and 'resume' when waking up.
// Without this, the heartbeat fires during suspension, gets no pong, and
// destroys the connection — making every background trip a disconnect.
// ---------------------------------------------------------------------------
Bare.on('suspend', () => {
  console.log('[Backend] Worklet suspending — pausing heartbeat')
  heartbeat.pause()
})

Bare.on('resume', () => {
  console.log('[Backend] Worklet resumed — checking connection health')
  heartbeat.resume()

  // If the connection survived suspension, send an immediate ping to verify.
  // If it died, trigger an instant DHT refresh instead of waiting for backoff.
  const conn = getConnection()
  if (conn && !conn.destroyed) {
    try {
      conn.write(b4a.from(JSON.stringify({ type: 'ping' }) + '\n'))
      console.log('[Backend] Post-resume ping sent')
    } catch {
      console.log('[Backend] Post-resume ping failed — connection dead')
      heartbeat.stop()
      try {
        conn.destroy()
      } catch {}
      p2pConnection = null
      reconnect.refreshNow()
    }
  } else {
    console.log('[Backend] No connection after resume — refreshing discovery')
    reconnect.refreshNow()
  }
})

// Create hyperswarm instance and connect to the p2p gateway
const swarm = new Hyperswarm({ seed: swarmSeed })
const topic = b4a.from(topicKey, 'hex')

console.log(`[Backend] Connecting to P2P swarm...`)
console.log(`[Backend] Topic: ${topicKey}`)
sendStatus(`🔍 Joining swarm...`)

swarm.on('error', (err) => {
  console.error('[Backend] Swarm error:', err.message)
  sendStatus(`❌ Swarm error: ${err.message}`)
})

swarm.on('connection', (conn, info) => {
  if (p2pConnection) {
    console.log('[Backend] Replacing existing connection with new one')
    try {
      p2pConnection.destroy()
    } catch {}
    p2pConnection = null
  }

  logSuccess('[Backend] Connected to CLI agent!')
  p2pConnection = conn
  dataBuffer = ''
  reconnect.reset()
  heartbeat.start()

  // Identify this device so the daemon can dedupe stale connections.
  try {
    conn.write(
      b4a.from(
        JSON.stringify({
          type: 'client_hello',
          deviceId,
          deviceName: hostname(),
          platform: platform(),
          appVersion: 'mia-expo'
        }) + '\n'
      )
    )
  } catch {}

  const statusReq = rpc.request(RPC_MESSAGE)
  statusReq.send(
    JSON.stringify({
      type: 'status',
      message: '✅ Connected to agent'
    })
  )

  conn.on('data', (data) => {
    dataBuffer += b4a.toString(data)
    if (b4a.byteLength(dataBuffer, 'utf8') > MAX_CONN_BUFFER_BYTES) {
      console.warn(
        '[Backend] Inbound buffer exceeded limit — resetting connection'
      )
      dataBuffer = ''
      try {
        conn.destroy()
      } catch {}
      p2pConnection = null
      heartbeat.stop()
      reconnect.schedule()
      return
    }
    const lines = dataBuffer.split('\n')
    dataBuffer = lines.pop() || ''

    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue

      const result = processMessage(trimmed)
      if (result && result.type === 'pong') {
        heartbeat.receivedPong()
      }
      // Reply to server-initiated keepalive pings over the P2P stream.
      // Without this the daemon's missed-pings counter hits the limit
      // after ~45s and kills the connection as a zombie.
      if (result && result.type === 'ping_received') {
        try {
          conn.write(b4a.from(JSON.stringify({ type: 'pong' }) + '\n'))
        } catch {}
      }
    }
  })

  conn.on('close', () => {
    console.log('[Backend] Disconnected from CLI agent')
    heartbeat.stop()
    p2pConnection = null
    sendStatus('❌ Disconnected from agent')
    reconnect.schedule()
  })

  conn.on('error', (err) => {
    console.error('[Backend] P2P connection error:', err.message)
    heartbeat.stop()
    p2pConnection = null

    const errorReq = rpc.request(RPC_MESSAGE)
    errorReq.send(
      JSON.stringify({
        type: 'error',
        message: `Error: ${err.message}`
      })
    )

    sendStatus('❌ Disconnected from agent')
    reconnect.schedule()
  })
})

// Join the swarm as a client
sendStatus(`🌐 Looking for peers...`)
discovery = swarm.join(topic, { server: false, client: true })

logSuccess('[Backend] Swarm joined!')
await discovery.flushed()

logSuccess('[Backend] Swarm flushed!')

console.log('[Backend] Waiting for connection...')

goodbye(() => {
  console.log('[Backend] Shutting down...')
  reconnect.cancel()
  heartbeat.stop()
  if (p2pConnection) {
    p2pConnection.destroy()
  }
  swarm.destroy()
})
