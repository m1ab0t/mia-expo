import b4a from 'b4a'
import { RPC_MESSAGE, RPC_HEALTH_CHECK } from '../rpc-commands.mjs'

export function createRpcHandler({ getConnection }) {
  return function handleRpcRequest(req) {
    if (req.command === RPC_HEALTH_CHECK) {
      const connected = !!getConnection()
      req.reply(JSON.stringify({ connected }))
      return
    }

    if (req.command === RPC_MESSAGE) {
      const message = b4a.toString(req.data)
      console.debug(`[Backend] Sending to P2P: ${message}`)

      try {
        const parsed = JSON.parse(message)
        if (parsed.image && parsed.image.data) {
          console.log(`[Backend] Forwarding message with image attachment`)
          const conn = getConnection()
          if (conn) {
            conn.write(
              b4a.from(
                JSON.stringify({
                  text: parsed.text || '',
                  image: {
                    data: parsed.image.data,
                    mimeType: parsed.image.mimeType || 'image/jpeg'
                  }
                }) + '\n'
              )
            )
          }
          return
        }
        // Any JSON with a `type` field is a control message — forward
        // directly to the daemon without wrapping. This covers all typed
        // requests (history, conversations, plugins, scheduler,
        // suggestions, etc.) and avoids a brittle whitelist.
        if (typeof parsed.type === 'string') {
          const conn = getConnection()
          if (conn) {
            conn.write(b4a.from(message + '\n'))
          }
          return
        }
      } catch {
        // Not JSON - plain user message, fall through
      }

      const conn = getConnection()
      if (conn) {
        // Wrap plain-text user messages in a JSON envelope so embedded
        // newlines don't break NDJSON framing (the daemon splits on \n).
        // Without this, multi-line prompts (e.g. slash command buildPrompt)
        // get split into separate messages, each dispatched independently
        // to the AI plugin — causing a dispatch loop.
        conn.write(b4a.from(JSON.stringify({ text: message }) + '\n'))
      } else {
        console.error('[Backend] No P2P connection available')
      }
    }
  }
}
