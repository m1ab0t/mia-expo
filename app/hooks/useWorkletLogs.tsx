/**
 * WorkletLogsContext
 *
 * Isolated context for worklet log entries. Split into two contexts
 * (value + setter) so components that only need the setter (AppContent)
 * do not re-render when log entries are appended.
 *
 * Usage:
 *   // Wrap around AppContent (inside UIStateProvider):
 *   <WorkletLogsProvider>
 *     <AppContent />
 *   </WorkletLogsProvider>
 *
 *   // Read logs (LogsView, Sidebar):
 *   const logs = useWorkletLogs()
 *
 *   // Write logs without subscribing to value (AppContent, RPC handler):
 *   const setWorkletLogs = useSetWorkletLogs()
 */

import React, {
  useState,
  useContext,
  createContext,
  JSX
} from 'react'
import type { LogEntry } from '../components/Types'

const WorkletLogsContext = createContext<LogEntry[]>([])
const WorkletLogsSetterContext = createContext<
  React.Dispatch<React.SetStateAction<LogEntry[]>>
>(() => {})

export function WorkletLogsProvider({
  children
}: {
  children: React.ReactNode
}): JSX.Element {
  const [workletLogs, setWorkletLogs] = useState<LogEntry[]>([])
  return (
    <WorkletLogsSetterContext.Provider value={setWorkletLogs}>
      <WorkletLogsContext.Provider value={workletLogs}>
        {children}
      </WorkletLogsContext.Provider>
    </WorkletLogsSetterContext.Provider>
  )
}

/** Returns the current log entries. Re-renders on every log update. */
export function useWorkletLogs(): LogEntry[] {
  return useContext(WorkletLogsContext)
}

/** Returns the stable setter. Never causes re-renders from log updates. */
export function useSetWorkletLogs(): React.Dispatch<
  React.SetStateAction<LogEntry[]>
> {
  return useContext(WorkletLogsSetterContext)
}
