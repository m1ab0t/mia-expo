import { useState, useCallback, useRef } from 'react'
import { RPC_MESSAGE } from '../../rpc-commands.mjs'

export interface PersonaInfo {
  name: string
  isPreset: boolean
  isActive: boolean
  description: string
}

export interface WorkletRPC {
  request(command: number): { send(data?: string | null): void }
}

export interface UsePersonasReturn {
  personas: PersonaInfo[]
  activePersona: string | null
  isSwitching: boolean
  isLoading: boolean
  isTimedOut: boolean
  isSaving: boolean
  isContentLoading: boolean
  isGenerating: boolean
  setIsGenerating: (generating: boolean) => void
  editingPersona: { name: string; content: string } | null
  setPersonas: (personas: PersonaInfo[]) => void
  setActivePersona: (name: string) => void
  setIsSwitching: (switching: boolean) => void
  setIsSaving: (saving: boolean) => void
  setIsContentLoading: (loading: boolean) => void
  setEditingPersona: (persona: { name: string; content: string } | null) => void
  requestPersonas: (workletRPC: WorkletRPC) => void
  switchPersona: (
    name: string,
    workletRPC: WorkletRPC,
    onTimeout?: () => void
  ) => void
  createPersona: (
    name: string,
    content: string,
    workletRPC: WorkletRPC,
    onTimeout?: () => void
  ) => void
  updatePersona: (
    name: string,
    content: string,
    workletRPC: WorkletRPC,
    onTimeout?: () => void
  ) => void
  deletePersona: (
    name: string,
    workletRPC: WorkletRPC,
    onTimeout?: () => void
  ) => void
  getPersonaContent: (
    name: string,
    workletRPC: WorkletRPC,
    onTimeout?: () => void
  ) => void
  generatePersona: (
    description: string,
    workletRPC: WorkletRPC,
    onTimeout?: () => void
  ) => void
}

const PERSONAS_LOAD_TIMEOUT_MS = 5000
const PERSONA_SWITCH_TIMEOUT_MS = 5000
const PERSONA_SAVE_TIMEOUT_MS = 8000

export function usePersonas(): UsePersonasReturn {
  const [personas, setPersonasState] = useState<PersonaInfo[]>([])
  const [activePersona, setActivePersona] = useState<string | null>(null)
  const [isSwitching, setIsSwitching] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isTimedOut, setIsTimedOut] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isContentLoading, setIsContentLoading] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [editingPersona, setEditingPersona] = useState<{
    name: string
    content: string
  } | null>(null)

  const loadTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const switchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const setPersonas = useCallback((ps: PersonaInfo[]) => {
    if (loadTimeoutRef.current !== null) {
      clearTimeout(loadTimeoutRef.current)
      loadTimeoutRef.current = null
    }
    setPersonasState(ps)
    setIsLoading(false)
    setIsTimedOut(false)
  }, [])

  const requestPersonas = useCallback((workletRPC: WorkletRPC) => {
    if (!workletRPC) return
    if (loadTimeoutRef.current !== null) {
      clearTimeout(loadTimeoutRef.current)
    }
    setIsLoading(true)
    setIsTimedOut(false)
    const req = workletRPC.request(RPC_MESSAGE)
    req.send(JSON.stringify({ type: 'personas_request' }))

    loadTimeoutRef.current = setTimeout(() => {
      loadTimeoutRef.current = null
      setIsLoading(false)
      setIsTimedOut(true)
    }, PERSONAS_LOAD_TIMEOUT_MS)
  }, [])

  const switchPersona = useCallback(
    (name: string, workletRPC: WorkletRPC, onTimeout?: () => void) => {
      if (!workletRPC) return
      if (switchTimeoutRef.current !== null) {
        clearTimeout(switchTimeoutRef.current)
      }
      setIsSwitching(true)
      const req = workletRPC.request(RPC_MESSAGE)
      req.send(JSON.stringify({ type: 'persona_switch', name }))

      switchTimeoutRef.current = setTimeout(() => {
        switchTimeoutRef.current = null
        setIsSwitching(false)
        onTimeout?.()
      }, PERSONA_SWITCH_TIMEOUT_MS)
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

  const createPersona = useCallback(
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
      req.send(JSON.stringify({ type: 'persona_create', name, content }))
      saveTimeoutRef.current = setTimeout(() => {
        saveTimeoutRef.current = null
        setIsSaving(false)
        onTimeout?.()
      }, PERSONA_SAVE_TIMEOUT_MS)
    },
    []
  )

  const updatePersona = useCallback(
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
      req.send(JSON.stringify({ type: 'persona_update', name, content }))
      saveTimeoutRef.current = setTimeout(() => {
        saveTimeoutRef.current = null
        setIsSaving(false)
        onTimeout?.()
      }, PERSONA_SAVE_TIMEOUT_MS)
    },
    []
  )

  const deletePersona = useCallback(
    (name: string, workletRPC: WorkletRPC, _onTimeout?: () => void) => {
      if (!workletRPC) return
      const req = workletRPC.request(RPC_MESSAGE)
      req.send(JSON.stringify({ type: 'persona_delete', name }))
    },
    []
  )

  const getPersonaContent = useCallback(
    (name: string, workletRPC: WorkletRPC, _onTimeout?: () => void) => {
      if (!workletRPC) return
      setIsContentLoading(true)
      const req = workletRPC.request(RPC_MESSAGE)
      req.send(JSON.stringify({ type: 'persona_get', name }))
    },
    []
  )

  const generatePersona = useCallback(
    (description: string, workletRPC: WorkletRPC, onTimeout?: () => void) => {
      if (!workletRPC) return
      setIsGenerating(true)
      const req = workletRPC.request(RPC_MESSAGE)
      req.send(JSON.stringify({ type: 'persona_generate', description }))
      // Use a longer timeout for AI generation (2 minutes)
      const timer = setTimeout(() => {
        setIsGenerating(false)
        onTimeout?.()
      }, 120_000)
      // Store timer ref for cleanup
      if (saveTimeoutRef.current !== null) clearTimeout(saveTimeoutRef.current)
      saveTimeoutRef.current = timer
    },
    []
  )

  return {
    personas,
    activePersona,
    isSwitching,
    isLoading,
    isTimedOut,
    isSaving,
    isContentLoading,
    isGenerating,
    editingPersona,
    setPersonas,
    setActivePersona,
    setIsSwitching: setIsSwitchingWrapped,
    setIsSaving: setIsSavingWrapped,
    setIsContentLoading,
    setIsGenerating,
    setEditingPersona,
    requestPersonas,
    switchPersona,
    createPersona,
    updatePersona,
    deletePersona,
    getPersonaContent,
    generatePersona
  }
}
