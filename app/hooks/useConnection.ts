/**
 * Connection management hook
 * Handles worklet RPC connection, topic key management, and connection state
 */

import { useState, useRef, useEffect, useCallback } from 'react'
import { Worklet } from 'react-native-bare-kit'
import RPC from 'bare-rpc'
// @ts-ignore - bundle is generated
import bundle from '../app.bundle.mjs'
import { RPC_MESSAGE } from '../../rpc-commands.mjs'
import type { ConnectionStage } from '../components/ConnectionOverlay'

export interface UseConnectionReturn {
  isConnected: boolean
  setIsConnected: (connected: boolean) => void
  topicKey: string
  setTopicKey: (key: string) => void
  workletRPC: RPC | null
  setWorkletRPC: (rpc: RPC | null) => void
  workletInstance: Worklet | null
  setWorkletInstance: (instance: Worklet | null) => void
  workletInstanceRef: React.MutableRefObject<Worklet | null>
  showConnectionOverlay: boolean
  setShowConnectionOverlay: (show: boolean) => void
  connectionStage: ConnectionStage
  setConnectionStage: (stage: ConnectionStage) => void
  keepAliveRef: React.MutableRefObject<{ remove: () => void } | null>
  keepAliveIntervalRef: React.MutableRefObject<ReturnType<
    typeof setInterval
  > | null>
  initializeWorklet: () => Promise<void>
  sendMessage: (type: string, payload?: Record<string, unknown>) => void
}

export function useConnection(): UseConnectionReturn {
  const [isConnected, setIsConnected] = useState(false)
  const [topicKey, setTopicKey] = useState('')
  const [workletRPC, setWorkletRPC] = useState<RPC | null>(null)
  const [workletInstance, setWorkletInstance] = useState<Worklet | null>(null)
  const workletInstanceRef = useRef<Worklet | null>(null)
  const [showConnectionOverlay, setShowConnectionOverlay] = useState(false)
  const [connectionStage, setConnectionStage] =
    useState<ConnectionStage>('connecting')
  const keepAliveRef = useRef<{ remove: () => void } | null>(null)
  const keepAliveIntervalRef = useRef<ReturnType<typeof setInterval> | null>(
    null
  )

  const initializeWorklet = useCallback(async () => {
    try {
      setConnectionStage('connecting')
      const worklet = new Worklet()
      worklet.start('/app.bundle', bundle, [])

      workletInstanceRef.current = worklet
      setWorkletInstance(worklet)

      const { IPC } = worklet
      const rpc = new RPC(IPC as any, () => {})
      setWorkletRPC(rpc)

      setConnectionStage('connecting')
    } catch (error) {
      console.error('Failed to initialize worklet:', error)
      setConnectionStage('connecting') // Reset to connecting on error
    }
  }, [])

  const sendMessage = useCallback(
    (type: string, payload?: Record<string, unknown>) => {
      if (!workletRPC) {
        console.warn('Cannot send message: RPC not initialized')
        return
      }

      try {
        const req = workletRPC.request(RPC_MESSAGE)
        const message = JSON.stringify({ type, ...payload })
        req.send(message)
      } catch (error) {
        console.error(`Failed to send ${type}:`, error)
      }
    },
    [workletRPC]
  )

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (keepAliveIntervalRef.current) {
        clearInterval(keepAliveIntervalRef.current)
      }
      if (keepAliveRef.current) {
        keepAliveRef.current.remove()
      }
    }
  }, [])

  return {
    isConnected,
    setIsConnected,
    topicKey,
    setTopicKey,
    workletRPC,
    setWorkletRPC,
    workletInstance,
    setWorkletInstance,
    workletInstanceRef,
    showConnectionOverlay,
    setShowConnectionOverlay,
    connectionStage,
    setConnectionStage,
    keepAliveRef,
    keepAliveIntervalRef,
    initializeWorklet,
    sendMessage
  }
}
