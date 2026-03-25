import { useState, useEffect, useCallback, useRef } from 'react'
import * as FileSystem from 'expo-file-system/legacy'

const QUEUE_PATH = FileSystem.documentDirectory + 'message_queue.json'

export type QueuedMessage = {
  id: string
  text: string
  image?: { data: string; mimeType: string }
  timestamp: number
}

export function useMessageQueue() {
  const [queue, setQueue] = useState<QueuedMessage[]>([])
  const queueRef = useRef<QueuedMessage[]>([])

  // Keep ref in sync
  useEffect(() => {
    queueRef.current = queue
  }, [queue])

  // Load persisted queue on mount
  useEffect(() => {
    FileSystem.readAsStringAsync(QUEUE_PATH)
      .then((raw) => {
        try {
          const parsed = JSON.parse(raw) as QueuedMessage[]
          setQueue(parsed)
        } catch {}
      })
      .catch(() => {})
  }, [])

  const persist = useCallback((items: QueuedMessage[]) => {
    FileSystem.writeAsStringAsync(QUEUE_PATH, JSON.stringify(items)).catch(
      () => {}
    )
  }, [])

  const enqueue = useCallback(
    (msg: QueuedMessage) => {
      setQueue((prev) => {
        const next = [...prev, msg]
        persist(next)
        return next
      })
    },
    [persist]
  )

  const dequeue = useCallback(
    (id: string) => {
      setQueue((prev) => {
        const next = prev.filter((m) => m.id !== id)
        persist(next)
        return next
      })
    },
    [persist]
  )

  const clearQueue = useCallback(() => {
    setQueue([])
    persist([])
  }, [persist])

  return { queue, queueRef, enqueue, dequeue, clearQueue }
}
