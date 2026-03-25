// ─── Slash Command Registry ───────────────────────────────────────────────
// Commands available in the mobile chat input.  Each entry defines the UX
// metadata shown in the picker and a `buildPrompt` factory that turns the
// user's (possibly empty) argument string into the text that gets sent to
// the AI agent.  The AI has full tool access (bash, file-read, etc.) so we
// just write a clear natural-language instruction and let it do the work.

export interface SlashCommand {
  /** e.g. "standup" — matched after the leading "/" */
  name: string
  /** One-liner shown in the picker */
  description: string
  /** Display form with optional arg hint, e.g. "/usage [today|week|all]" */
  usage: string
  /** Emoji icon shown in the picker row */
  icon: string
  /** If true, tapping the command fills the prefix and keeps the input open */
  requiresArg: boolean
  /** Hint text shown on the right side of the picker row */
  argPlaceholder?: string
  /**
   * When true, the daemon handles this command natively — send the raw
   * `/command args` string instead of expanding via buildPrompt().
   * This avoids multi-line prompt expansion being split by P2P framing.
   */
  daemonHandled?: boolean
  /** Builds the full prompt sent to the AI */
  buildPrompt: (args: string) => string
}

export const SLASH_COMMANDS: SlashCommand[] = [
  // ── Daily standup ─────────────────────────────────────────────────────
  {
    name: 'standup',
    description: 'Daily standup from recent commits',
    usage: '/standup',
    icon: '☀️',
    requiresArg: false,
    daemonHandled: true,
    buildPrompt: () =>
      'Generate my daily standup report.\n\n' +
      'Steps:\n' +
      '1. Run `git log --oneline --since="24 hours ago" --all` to get recent commits\n' +
      '2. Run `git status` to see current state\n' +
      '3. Check for any open PRs with `gh pr list` if available\n\n' +
      'Format the response as markdown with exactly three sections:\n' +
      '**Yesterday** — what was completed\n' +
      '**Today** — what is planned\n' +
      '**Blockers** — any issues or blockers (write "None" if clear)\n\n' +
      'Be concise and professional.'
  },

  // ── Daily recap ───────────────────────────────────────────────────────
  {
    name: 'recap',
    description: "Today's activity digest",
    usage: '/recap',
    icon: '📊',
    requiresArg: false,
    daemonHandled: true,
    buildPrompt: () => {
      const today = new Date().toISOString().slice(0, 10)
      return (
        `Give me a markdown digest of today's (${today}) development activity.\n\n` +
        'Steps:\n' +
        `1. Read ~/.mia/traces/${today}.ndjson if it exists — each line is a JSON trace entry\n` +
        '2. Run `git log --oneline --since="today"` for commits\n' +
        '3. Count tool calls, dispatches, and sessions from the trace file\n\n' +
        'Format as markdown with sections:\n' +
        '**Summary** — dispatch count, active time span\n' +
        '**Code Changes** — commits and files changed\n' +
        '**Tools Used** — top tools from traces\n' +
        '**Sessions** — session IDs or count\n\n' +
        'Keep it concise. If the trace file is missing, just report git activity.'
      )
    }
  },

  // ── Usage stats ───────────────────────────────────────────────────────
  {
    name: 'usage',
    description: 'Token and activity stats',
    usage: '/usage [today|week|all]',
    icon: '📈',
    requiresArg: false,
    daemonHandled: true,
    argPlaceholder: 'today · week · all',
    buildPrompt: (args: string) => {
      const period = args.trim() || 'today'
      const today = new Date().toISOString().slice(0, 10)
      let fileInstructions: string
      if (period === 'today') {
        fileInstructions = `Read ~/.mia/traces/${today}.ndjson`
      } else if (period === 'week') {
        fileInstructions =
          'Read all trace files from the last 7 days in ~/.mia/traces/ (files named YYYY-MM-DD.ndjson)'
      } else {
        fileInstructions = 'Read all trace files in ~/.mia/traces/'
      }
      return (
        `Show me Mia usage statistics for "${period}".\n\n` +
        `Steps:\n` +
        `1. ${fileInstructions}\n` +
        '2. Each NDJSON line is a trace entry with fields: duration_ms, tool_calls, success, plugin, timestamp, etc.\n' +
        '3. Aggregate: total dispatches, total duration, success rate, tool call frequency, per-plugin breakdown\n\n' +
        'Format as a clean markdown report with:\n' +
        '- A summary table (dispatches, avg duration, success rate)\n' +
        '- Top 5 tools used\n' +
        '- Plugin breakdown\n\n' +
        'Keep numbers human-readable (e.g. "2.3 min" not "138000ms").'
      )
    }
  },

  // ── Memory browser ────────────────────────────────────────────────────
  {
    name: 'memory',
    description: 'Browse stored memory facts',
    usage: '/memory [query]',
    icon: '🧠',
    requiresArg: false,
    daemonHandled: true,
    argPlaceholder: 'search query',
    buildPrompt: (args: string) => {
      if (args.trim()) {
        return (
          `Search my Mia memory for facts related to: "${args.trim()}"\n\n` +
          'Run `mia memory search "' +
          args.trim() +
          '"` to search. If that fails, try listing all memories with `mia memory list` and filter manually.\n\n' +
          'Return matching facts as a markdown list. Include the memory type label (fact/preference/project) for each item.'
        )
      }
      return (
        'List my most recent Mia memory facts.\n\n' +
        'Run `mia memory list` to get the list. If unavailable, read from ~/.mia/memory/ directly.\n\n' +
        'Format as a markdown list. Group by type if there are clear categories:\n' +
        '**Facts** — specific things remembered\n' +
        '**Preferences** — coding style, tool preferences\n' +
        '**Project Context** — project-specific notes\n\n' +
        'Show up to 20 most recent items.'
      )
    }
  },

  // ── Changelog ─────────────────────────────────────────────────────────
  {
    name: 'changelog',
    description: 'Generate changelog from git history',
    usage: '/changelog',
    icon: '📋',
    requiresArg: false,
    daemonHandled: true,
    buildPrompt: () =>
      'Generate a changelog from recent git history.\n\n' +
      'Steps:\n' +
      '1. Run `git log --oneline -30` to see the last 30 commits\n' +
      '2. Group commits by type (feat, fix, refactor, chore, etc.)\n' +
      '3. Format as markdown changelog:\n\n' +
      '## Unreleased\n\n' +
      '### Features\n- ...\n\n' +
      '### Bug Fixes\n- ...\n\n' +
      '### Refactors\n- ...\n\n' +
      'Use conventional commit format where possible. Skip chore/ci commits unless notable.'
  }
]

/**
 * Find a command by its exact name (case-insensitive).
 */
export function findSlashCommand(name: string): SlashCommand | undefined {
  return SLASH_COMMANDS.find((c) => c.name === name.toLowerCase())
}

/**
 * Filter commands by a prefix string (what the user has typed after "/").
 */
export function filterSlashCommands(prefix: string): SlashCommand[] {
  const q = prefix.toLowerCase()
  return SLASH_COMMANDS.filter((c) => c.name.startsWith(q))
}
