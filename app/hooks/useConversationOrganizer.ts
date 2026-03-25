import { useCallback } from 'react'
import type { AppSettings } from './useSettings'
import type { ToastRef } from '../components'
import type { ConversationLabelColor } from '../components/Colors'
import { hapticSuccess } from '../components/Utils'

export interface UseConversationOrganizerReturn {
  handleTogglePin: (id: string) => void
  handleToggleArchive: (id: string) => void
  handleSetColorLabel: (id: string, color: ConversationLabelColor | null) => void
}

export interface UseConversationOrganizerParams {
  settings: AppSettings
  updateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void
  toastRef: React.RefObject<ToastRef | null>
}

/**
 * Encapsulates pin, archive, and colour-label management for conversations.
 * All three operations share the same dependencies (settings + updateSetting +
 * toastRef) so they live together here instead of in AppContent.
 */
export function useConversationOrganizer({
  settings,
  updateSetting,
  toastRef
}: UseConversationOrganizerParams): UseConversationOrganizerReturn {
  const handleTogglePin = useCallback(
    (id: string): void => {
      const current = settings.pinnedConversationIds ?? []
      const isPinned = current.includes(id)
      const next = isPinned ? current.filter((p) => p !== id) : [...current, id]
      updateSetting('pinnedConversationIds', next)
      hapticSuccess()
      toastRef.current?.show(
        isPinned ? 'Conversation unpinned' : 'Conversation pinned',
        'success'
      )
    },
    [settings.pinnedConversationIds, updateSetting, toastRef]
  )

  const handleToggleArchive = useCallback(
    (id: string): void => {
      const current = settings.archivedConversationIds ?? []
      const isArchived = current.includes(id)
      const next = isArchived
        ? current.filter((a) => a !== id)
        : [...current, id]
      updateSetting('archivedConversationIds', next)
      // Unpin when archiving — pinned + archived is contradictory
      if (!isArchived) {
        const pinned = settings.pinnedConversationIds ?? []
        if (pinned.includes(id)) {
          updateSetting(
            'pinnedConversationIds',
            pinned.filter((p) => p !== id)
          )
        }
      }
      hapticSuccess()
      toastRef.current?.show(
        isArchived ? 'Conversation unarchived' : 'Conversation archived',
        'success'
      )
    },
    [
      settings.archivedConversationIds,
      settings.pinnedConversationIds,
      updateSetting,
      toastRef
    ]
  )

  const handleSetColorLabel = useCallback(
    (id: string, color: ConversationLabelColor | null): void => {
      const current = settings.conversationColorLabels ?? {}
      if (color === null) {
        const { [id]: _, ...rest } = current
        updateSetting('conversationColorLabels', rest)
      } else {
        updateSetting('conversationColorLabels', { ...current, [id]: color })
      }
    },
    [settings.conversationColorLabels, updateSetting]
  )

  return { handleTogglePin, handleToggleArchive, handleSetColorLabel }
}
