import { useState, useCallback, useRef } from 'react'
import { RPC_MESSAGE } from '../../rpc-commands.mjs'
import type { WorkletRPC } from './usePlugins'

export type InteractionMode = 'coding' | 'general'

export interface UseModeReturn {
  activeMode: InteractionMode
  isSwitching: boolean
  setActiveMode: (mode: InteractionMode) => void
  setIsSwitching: (switching: boolean) => void
  switchMode: (
    mode: InteractionMode,
    workletRPC: WorkletRPC,
    onTimeout?: () => void
  ) => void
}

/** ms before we give up waiting for a mode_switched response */
const MODE_SWITCH_TIMEOUT_MS = 5000

export function useMode(): UseModeReturn {
  const [activeMode, setActiveMode] = useState<InteractionMode>('coding')
  const [isSwitching, setIsSwitching] = useState(false)

  const switchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const switchMode = useCallback(
    (mode: InteractionMode, workletRPC: WorkletRPC, onTimeout?: () => void) => {
      if (!workletRPC) return

      if (switchTimeoutRef.current !== null) {
        clearTimeout(switchTimeoutRef.current)
      }

      setIsSwitching(true)
      const req = workletRPC.request(RPC_MESSAGE)
      req.send(JSON.stringify({ type: 'mode_switch', mode }))

      // Optimistically update — the daemon always accepts valid modes.
      setActiveMode(mode)

      switchTimeoutRef.current = setTimeout(() => {
        switchTimeoutRef.current = null
        setIsSwitching(false)
        onTimeout?.()
      }, MODE_SWITCH_TIMEOUT_MS)
    },
    []
  )

  const setIsSwitchingWrapped = useCallback((switching: boolean) => {
    if (!switching && switchTimeoutRef.current !== null) {
      clearTimeout(switchTimeoutRef.current)
      switchTimeoutRef.current = null
    }
    setIsSwitching(switching)
  }, [])

  return {
    activeMode,
    isSwitching,
    setActiveMode,
    setIsSwitching: setIsSwitchingWrapped,
    switchMode
  }
}
