import cronstrue from 'cronstrue'

// ── Cron preset types & data ──────────────────────────────────────────

export interface CronPreset {
  label: string
  value: string
  description: string
}

export const CRON_PRESETS: CronPreset[] = [
  {
    label: 'Every minute',
    value: '* * * * *',
    description: 'Runs every minute'
  },
  {
    label: 'Every 5 min',
    value: '*/5 * * * *',
    description: 'Runs every 5 minutes'
  },
  {
    label: 'Every 15 min',
    value: '*/15 * * * *',
    description: 'Runs every 15 minutes'
  },
  {
    label: 'Every 30 min',
    value: '*/30 * * * *',
    description: 'Runs every 30 minutes'
  },
  {
    label: 'Every hour',
    value: '0 * * * *',
    description: 'Runs at the top of every hour'
  },
  {
    label: 'Every 2h',
    value: '0 */2 * * *',
    description: 'Runs every 2 hours'
  },
  {
    label: 'Every 6h',
    value: '0 */6 * * *',
    description: 'Runs every 6 hours'
  },
  {
    label: 'Daily 9am',
    value: '0 9 * * *',
    description: 'Runs daily at 9:00 AM'
  },
  {
    label: 'Daily midnight',
    value: '0 0 * * *',
    description: 'Runs at midnight every day'
  },
  {
    label: 'Mon 9am',
    value: '0 9 * * 1',
    description: 'Runs every Monday at 9:00 AM'
  },
  {
    label: 'Weekdays 9am',
    value: '0 9 * * 1-5',
    description: 'Runs Mon\u2013Fri at 9:00 AM'
  },
  {
    label: '1st of month',
    value: '0 9 1 * *',
    description: 'Runs on 1st of each month'
  }
]

/** Timeout presets in minutes */
export const TIMEOUT_PRESETS = [
  { label: '5 min', value: 5 },
  { label: '10 min', value: 10 },
  { label: '30 min', value: 30 },
  { label: '1 hour', value: 60 }
] as const

// ── Cron helpers ──────────────────────────────────────────────────────

export function describeCron(expr: string): string {
  try {
    return cronstrue.toString(expr, {
      use24HourTimeFormat: false,
      verbose: false
    })
  } catch {
    return expr
  }
}

export function isCronValid(expr: string): boolean {
  try {
    cronstrue.toString(expr)
    return true
  } catch {
    return false
  }
}

// ── Time formatting helpers ───────────────────────────────────────────

export function formatRelativeTime(ts?: number): string {
  if (!ts) return 'Never'
  const diff = Date.now() - ts
  if (diff < 60_000) return 'Just now'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`
  return `${Math.floor(diff / 86_400_000)}d ago`
}

/**
 * Format the next scheduled run as a human-readable local time string.
 * Uses the device's own timezone — no UTC confusion.
 * Falls back to the description string when no timestamp is available.
 */
export function formatNextRunTime(
  nextRunMs?: number,
  nextRun?: string
): string {
  if (nextRunMs) {
    const date = new Date(nextRunMs)
    const now = new Date()

    const todayStr = now.toDateString()
    const tomorrow = new Date(now)
    tomorrow.setDate(tomorrow.getDate() + 1)
    const tomorrowStr = tomorrow.toDateString()

    const time = date.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit'
    })

    if (date.toDateString() === todayStr) return `Today ${time}`
    if (date.toDateString() === tomorrowStr) return `Tomorrow ${time}`
    return `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${time}`
  }
  return nextRun ?? '\u2014'
}

/** Convert ms to minutes (rounded), returns undefined if undefined */
export function msToMinutes(ms?: number): number | undefined {
  return ms !== undefined ? Math.round(ms / 60000) : undefined
}

/** Convert minutes to ms */
export function minutesToMs(min: number): number {
  return min * 60000
}
