import { useState, useCallback, useRef } from 'react'
import { RPC_MESSAGE } from '../../rpc-commands.mjs'

export interface SystemMessageInfo {
  name: string
  isActive: boolean
  description: string
}

export interface WorkletRPC {
  request(command: number): { send(data?: string | null): void }
}

export interface UseSystemMessagesReturn {
  systemMessages: SystemMessageInfo[]
  activeSystemMessage: string | null
  isSwitching: boolean
  isLoading: boolean
  isTimedOut: boolean
  isSaving: boolean
  isContentLoading: boolean
  editingSystemMessage: { name: string; content: string } | null
  setSystemMessages: (messages: SystemMessageInfo[]) => void
  setActiveSystemMessage: (name: string | null) => void
  setIsSwitching: (switching: boolean) => void
  setIsSaving: (saving: boolean) => void
  setIsContentLoading: (loading: boolean) => void
  setIsSystemMessageContentLoading: (loading: boolean) => void
  setEditingSystemMessage: (
    msg: { name: string; content: string } | null
  ) => void
  requestSystemMessages: (workletRPC: WorkletRPC) => void
  switchSystemMessage: (
    name: string,
    workletRPC: WorkletRPC,
    onTimeout?: () => void
  ) => void
  createSystemMessage: (
    name: string,
    content: string,
    workletRPC: WorkletRPC,
    onTimeout?: () => void
  ) => void
  updateSystemMessage: (
    name: string,
    content: string,
    workletRPC: WorkletRPC,
    onTimeout?: () => void
  ) => void
  deleteSystemMessage: (name: string, workletRPC: WorkletRPC) => void
  getSystemMessageContent: (name: string, workletRPC: WorkletRPC) => void
}

const SYSTEM_MESSAGES_LOAD_TIMEOUT_MS = 5000
const SYSTEM_MESSAGE_SWITCH_TIMEOUT_MS = 5000
const SYSTEM_MESSAGE_SAVE_TIMEOUT_MS = 8000

export function useSystemMessages(): UseSystemMessagesReturn {
  const [systemMessages, setSystemMessagesState] = useState<
    SystemMessageInfo[]
  >([])
  const [activeSystemMessage, setActiveSystemMessageState] = useState<
    string | null
  >(null)
  const [isSwitching, setIsSwitching] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isTimedOut, setIsTimedOut] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isContentLoading, setIsContentLoading] = useState(false)
  const [editingSystemMessage, setEditingSystemMessage] = useState<{
    name: string
    content: string
  } | null>(null)

  const loadTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const switchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const setSystemMessages = useCallback((msgs: SystemMessageInfo[]) => {
    if (loadTimeoutRef.current !== null) {
      clearTimeout(loadTimeoutRef.current)
      loadTimeoutRef.current = null
    }
    setSystemMessagesState(msgs)
    setIsLoading(false)
    setIsTimedOut(false)
  }, [])

  const setActiveSystemMessage = useCallback((name: string | null) => {
    setActiveSystemMessageState(name)
  }, [])

  const requestSystemMessages = useCallback((workletRPC: WorkletRPC) => {
    if (!workletRPC) return
    if (loadTimeoutRef.current !== null) {
      clearTimeout(loadTimeoutRef.current)
    }
    setIsLoading(true)
    setIsTimedOut(false)
    const req = workletRPC.request(RPC_MESSAGE)
    req.send(JSON.stringify({ type: 'system_messages_request' }))

    loadTimeoutRef.current = setTimeout(() => {
      loadTimeoutRef.current = null
      setIsLoading(false)
      setIsTimedOut(true)
    }, SYSTEM_MESSAGES_LOAD_TIMEOUT_MS)
  }, [])

  const switchSystemMessage = useCallback(
    (name: string, workletRPC: WorkletRPC, onTimeout?: () => void) => {
      if (!workletRPC) return
      if (switchTimeoutRef.current !== null) {
        clearTimeout(switchTimeoutRef.current)
      }
      setIsSwitching(true)
      const req = workletRPC.request(RPC_MESSAGE)
      req.send(JSON.stringify({ type: 'system_message_switch', name }))

      switchTimeoutRef.current = setTimeout(() => {
        switchTimeoutRef.current = null
        setIsSwitching(false)
        onTimeout?.()
      }, SYSTEM_MESSAGE_SWITCH_TIMEOUT_MS)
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

  const setIsSavingWrapped = useCallback((saving: boolean) => {
    if (!saving && saveTimeoutRef.current !== null) {
      clearTimeout(saveTimeoutRef.current)
      saveTimeoutRef.current = null
    }
    setIsSaving(saving)
  }, [])

  const createSystemMessage = useCallback(
    (
      name: string,
      content: string,
      workletRPC: WorkletRPC,
      onTimeout?: () => void
    ) => {
      if (!workletRPC) return
      if (saveTimeoutRef.current !== null) clearTimeout(saveTimeoutRef.current)
      setIsSaving(true)
      const req = workletRPC.request(RPC_MESSAGE)
      req.send(JSON.stringify({ type: 'system_message_create', name, content }))
      saveTimeoutRef.current = setTimeout(() => {
        saveTimeoutRef.current = null
        setIsSaving(false)
        onTimeout?.()
      }, SYSTEM_MESSAGE_SAVE_TIMEOUT_MS)
    },
    []
  )

  const updateSystemMessage = useCallback(
    (
      name: string,
      content: string,
      workletRPC: WorkletRPC,
      onTimeout?: () => void
    ) => {
      if (!workletRPC) return
      if (saveTimeoutRef.current !== null) clearTimeout(saveTimeoutRef.current)
      setIsSaving(true)
      const req = workletRPC.request(RPC_MESSAGE)
      req.send(JSON.stringify({ type: 'system_message_update', name, content }))
      saveTimeoutRef.current = setTimeout(() => {
        saveTimeoutRef.current = null
        setIsSaving(false)
        onTimeout?.()
      }, SYSTEM_MESSAGE_SAVE_TIMEOUT_MS)
    },
    []
  )

  const deleteSystemMessage = useCallback(
    (name: string, workletRPC: WorkletRPC) => {
      if (!workletRPC) return
      const req = workletRPC.request(RPC_MESSAGE)
      req.send(JSON.stringify({ type: 'system_message_delete', name }))
    },
    []
  )

  const getSystemMessageContent = useCallback(
    (name: string, workletRPC: WorkletRPC) => {
      if (!workletRPC) return
      setIsContentLoading(true)
      const req = workletRPC.request(RPC_MESSAGE)
      req.send(JSON.stringify({ type: 'system_message_get', name }))
    },
    []
  )

  return {
    systemMessages,
    activeSystemMessage,
    isSwitching,
    isLoading,
    isTimedOut,
    isSaving,
    isContentLoading,
    editingSystemMessage,
    setSystemMessages,
    setActiveSystemMessage,
    setIsSwitching: setIsSwitchingWrapped,
    setIsSaving: setIsSavingWrapped,
    setIsContentLoading,
    setIsSystemMessageContentLoading: setIsContentLoading,
    setEditingSystemMessage,
    requestSystemMessages,
    switchSystemMessage,
    createSystemMessage,
    updateSystemMessage,
    deleteSystemMessage,
    getSystemMessageContent
  }
}
