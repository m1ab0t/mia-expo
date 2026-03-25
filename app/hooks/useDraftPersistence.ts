/**
 * useDraftPersistence
 *
 * Persists per-conversation draft messages to the filesystem.
 * Loads on mount, restores when conversation changes, auto-saves with debounce.
 *
 * Returns `draftIds` — a read-only set of conversation IDs that currently have
 * a non-empty saved draft.  Consumers can use this to show draft indicators in
 * the conversation list without the risk of stale reads.
 */

import { useState, useRef, useEffect } from 'react'
import * as FileSystem from 'expo-file-system/legacy'
import { DOCUMENT_DIR } from '../components/Utils'

const DRAFT_PATH =
  (FileSystem.documentDirectory ?? DOCUMENT_DIR) + 'drafts.json'

interface UseDraftPersistenceOptions {
  currentConversationId: string | null
  inputMessage: string
  setInputMessage: (msg: string) => void
}

export interface UseDraftPersistenceReturn {
  /** IDs of conversations that have a non-empty saved draft. */
  draftIds: ReadonlySet<string>
}

function buildDraftIds(drafts: Record<string, string>): ReadonlySet<string> {
  return new Set(
    Object.keys(drafts).filter((k) => drafts[k]?.trim().length > 0)
  )
}

export function useDraftPersistence({
  currentConversationId,
  inputMessage,
  setInputMessage
}: UseDraftPersistenceOptions): UseDraftPersistenceReturn {
  const draftsRef = useRef<Record<string, string>>({})
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [draftIds, setDraftIds] = useState<ReadonlySet<string>>(new Set())

  // Load drafts from disk on mount
  useEffect(() => {
    FileSystem.readAsStringAsync(DRAFT_PATH)
      .then((data) => {
        try {
          const parsed = JSON.parse(data) as Record<string, string>
          draftsRef.current = parsed
          setDraftIds(buildDraftIds(parsed))
        } catch (e) {
          console.warn('[useDraftPersistence] Failed to parse drafts file:', e)
        }
      })
      .catch((e) =>
        console.warn('[useDraftPersistence] Failed to read drafts file:', e)
      )
  }, [])

  // Restore draft when conversation changes
  useEffect(() => {
    if (currentConversationId) {
      setInputMessage(draftsRef.current[currentConversationId] || '')
    }
  }, [currentConversationId, setInputMessage])

  // Auto-save draft with 500ms debounce
  useEffect(() => {
    if (!currentConversationId) return
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current)
    draftTimerRef.current = setTimeout(() => {
      const convId = currentConversationId
      if (inputMessage) {
        draftsRef.current[convId] = inputMessage
      } else {
        delete draftsRef.current[convId]
      }
      // Keep the exposed set in sync with the in-memory drafts map
      setDraftIds(buildDraftIds(draftsRef.current))
      FileSystem.writeAsStringAsync(
        DRAFT_PATH,
        JSON.stringify(draftsRef.current)
      ).catch((e) =>
        console.warn('[useDraftPersistence] Failed to write drafts file:', e)
      )
    }, 500)
    return () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current)
    }
  }, [inputMessage, currentConversationId])

  return { draftIds }
}
