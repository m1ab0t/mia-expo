import {
  generateId,
  MAX_LOG_ENTRIES,
  hapticMedium,
  hapticSuccess,
  hapticWarning
} from '../Utils'
import type { LogEntry } from '../Types'
import type { HandlerContext, SchedulerTasksPayload, SchedulerLogPayload } from './types'

/** scheduler_tasks — scheduled task updates */
export function handleSchedulerTasks(parsed: SchedulerTasksPayload, ctx: HandlerContext): void {
  ctx.setSchedulerTasks?.(parsed.tasks || [])
}

/** scheduler_log — scheduler execution progress logs */
export function handleSchedulerLog(parsed: SchedulerLogPayload, ctx: HandlerContext): void {
  const level = parsed.level || 'info'
  const taskName = parsed.taskName || 'scheduler'
  const elapsedMs: number = parsed.elapsedMs ?? 0
  const elapsed = elapsedMs > 0 ? ` [${(elapsedMs / 1000).toFixed(1)}s]` : ''
  const message = parsed.message || ''

  // Fire haptics for meaningful lifecycle events so the user gets tactile
  // feedback when a background scheduled task starts, finishes, or errors —
  // without spamming on every intermediate tool-call log line.
  if (level === 'success') {
    hapticSuccess()
  } else if (level === 'error') {
    hapticWarning()
  } else if (message === 'Starting') {
    hapticMedium()
  }

  ctx.setWorkletLogs((prev) => {
    const entry: LogEntry = {
      id: generateId(),
      level: level as LogEntry['level'],
      message: `[scheduler: ${taskName}]${elapsed} ${message}`,
      timestamp: new Date()
    }
    const next = [...prev, entry]
    return next.length > MAX_LOG_ENTRIES
      ? next.slice(next.length - MAX_LOG_ENTRIES)
      : next
  })
}
