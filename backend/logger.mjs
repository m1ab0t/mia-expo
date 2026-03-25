import { RPC_MESSAGE, RPC_LOG } from '../rpc-commands.mjs'

export function createLogger(rpc) {
  function sendStatus(message) {
    const statusReq = rpc.request(RPC_MESSAGE)
    statusReq.send(JSON.stringify({ type: 'status', message }))
  }

  function log(level, message) {
    const logReq = rpc.request(RPC_LOG)
    logReq.send(JSON.stringify({ level, message, timestamp: Date.now() }))
  }

  function logSuccess(msg) {
    origConsole.log(msg)
    log('success', msg)
  }

  const origConsole = {
    log: console.log,
    error: console.error,
    warn: console.warn,
    debug: console.debug
  }

  const formatArgs = (...args) =>
    args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')

  console.log = (...args) => {
    const msg = formatArgs(...args)
    origConsole.log(msg)
    log('info', msg)
  }
  console.error = (...args) => {
    const msg = formatArgs(...args)
    origConsole.error(msg)
    log('error', msg)
  }
  console.warn = (...args) => {
    const msg = formatArgs(...args)
    origConsole.warn(msg)
    log('warn', msg)
  }
  console.debug = (...args) => {
    const msg = formatArgs(...args)
    origConsole.debug(msg)
    log('debug', msg)
  }

  return { sendStatus, log, logSuccess }
}
