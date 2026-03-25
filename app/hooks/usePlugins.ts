import { useState, useCallback, useRef } from 'react'
import { RPC_MESSAGE } from '../../rpc-commands.mjs'

export interface PluginTestResult {
  success: boolean
  output: string
  elapsed: number
  pluginName: string
  error?: string | null
}

export interface WorkletRPC {
  request(command: number): { send(data?: string | null): void }
}

export interface PluginInfo {
  name: string
  enabled: boolean
  binary?: string
  model?: string
  isActive: boolean
  available: boolean
  installHint?: string
}

export interface UsePluginsReturn {
  plugins: PluginInfo[]
  activePlugin: string | null
  isSwitching: boolean
  isTesting: boolean
  testResult: PluginTestResult | null
  /** True while an in-flight plugins_request hasn't received a response yet. */
  isLoading: boolean
  /** True when a plugins_request timed out without a daemon response. */
  isTimedOut: boolean
  setPlugins: (plugins: PluginInfo[]) => void
  setActivePlugin: (name: string) => void
  setIsSwitching: (switching: boolean) => void
  setTestResult: (result: PluginTestResult | null) => void
  requestPlugins: (workletRPC: WorkletRPC) => void
  switchPlugin: (
    name: string,
    workletRPC: WorkletRPC,
    onTimeout?: () => void
  ) => void
  testPlugin: (workletRPC: WorkletRPC) => void
}

/** ms before we give up waiting for a plugins_request response */
const PLUGINS_LOAD_TIMEOUT_MS = 5000
/** ms before we give up waiting for a plugin_switch response */
const PLUGIN_SWITCH_TIMEOUT_MS = 8000

export function usePlugins(): UsePluginsReturn {
  const [plugins, setPluginsState] = useState<PluginInfo[]>([])
  const [activePlugin, setActivePlugin] = useState<string | null>(null)
  const [isSwitching, setIsSwitching] = useState(false)
  const [isTesting, setIsTesting] = useState(false)
  const [testResult, setTestResult] = useState<PluginTestResult | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isTimedOut, setIsTimedOut] = useState(false)

  const loadTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const switchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  /** Receives the plugin list from the daemon and clears the loading flag. */
  const setPlugins = useCallback((ps: PluginInfo[]) => {
    // Cancel any pending load timeout — we got a real response.
    if (loadTimeoutRef.current !== null) {
      clearTimeout(loadTimeoutRef.current)
      loadTimeoutRef.current = null
    }
    setPluginsState(ps)
    setIsLoading(false)
    setIsTimedOut(false)
  }, [])

  const requestPlugins = useCallback((workletRPC: WorkletRPC) => {
    if (!workletRPC) return

    // Clear any previous timeout before starting a new request.
    if (loadTimeoutRef.current !== null) {
      clearTimeout(loadTimeoutRef.current)
    }

    setIsLoading(true)
    setIsTimedOut(false)
    const req = workletRPC.request(RPC_MESSAGE)
    req.send(JSON.stringify({ type: 'plugins_request' }))

    // If the daemon doesn't respond in time, drop the skeleton and flag
    // the timeout so the UI can show a connection-failure message instead
    // of the misleading "No plugins found".
    loadTimeoutRef.current = setTimeout(() => {
      loadTimeoutRef.current = null
      setIsLoading(false)
      setIsTimedOut(true)
    }, PLUGINS_LOAD_TIMEOUT_MS)
  }, [])

  const switchPlugin = useCallback(
    (name: string, workletRPC: WorkletRPC, onTimeout?: () => void) => {
      if (!workletRPC) return

      // Clear any previous switch timeout.
      if (switchTimeoutRef.current !== null) {
        clearTimeout(switchTimeoutRef.current)
      }

      setIsSwitching(true)
      const req = workletRPC.request(RPC_MESSAGE)
      req.send(JSON.stringify({ type: 'plugin_switch', name }))

      // If plugin_switched never arrives (daemon crash / network drop) we must
      // reset isSwitching so the UI doesn't stay locked in the switching state.
      // Call onTimeout so callers can surface the failure to the user.
      switchTimeoutRef.current = setTimeout(() => {
        switchTimeoutRef.current = null
        setIsSwitching(false)
        onTimeout?.()
      }, PLUGIN_SWITCH_TIMEOUT_MS)
    },
    []
  )

  // Wrap setIsSwitching so external callers (useRPCMessageHandler) that call
  // setIsSwitching(false) on plugin_switched also clear any pending timeout.
  const setIsSwitchingWrapped = useCallback((switching: boolean) => {
    if (!switching && switchTimeoutRef.current !== null) {
      clearTimeout(switchTimeoutRef.current)
      switchTimeoutRef.current = null
    }
    setIsSwitching(switching)
  }, [])

  const testPlugin = useCallback((workletRPC: WorkletRPC) => {
    if (!workletRPC) return
    setIsTesting(true)
    setTestResult(null)
    const req = workletRPC.request(RPC_MESSAGE)
    req.send(JSON.stringify({ type: 'plugin_test' }))
  }, [])

  return {
    plugins,
    activePlugin,
    isSwitching,
    isTesting,
    testResult,
    isLoading,
    isTimedOut,
    setPlugins,
    setActivePlugin,
    setIsSwitching: setIsSwitchingWrapped,
    setTestResult: (result) => {
      setIsTesting(false)
      setTestResult(result)
    },
    requestPlugins,
    switchPlugin,
    testPlugin
  }
}
