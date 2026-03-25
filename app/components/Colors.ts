import { Platform } from 'react-native'

// ─── Color Palette ───────────────────────────────────────────────────
export const Colors = {
  // Backgrounds
  bg: '#0A0A0A',
  surface: '#121212',
  surfaceLight: '#1A1A1A',

  // Borders
  border: '#252525',
  borderLight: '#323232',

  // Accent
  accent: '#888888',
  accentDim: '#666666',
  accentGlow: 'rgba(136, 136, 136, 0.12)',
  accentGlow2: 'rgba(136, 136, 136, 0.06)',

  // Bubbles
  userBubble: '#555555',
  userBubbleHi: '#777777',
  agentBubble: '#1A1A1A',
  agentBorder: '#252525',

  // Text
  textPrimary: '#F0F0F0',
  textSecondary: '#909090',
  textMuted: '#606060',

  // Status — keep semantic colours for legibility
  error: '#EF4444',
  errorDim: 'rgba(239, 68, 68, 0.12)',
  warning: '#F59E0B',
  statusRunning: '#888888',
  statusSuccess: '#4ADE80',

  // Misc
  success: '#4ADE80',
  userBlue: '#A0A0A0',
  thinking: '#909090',

  // Mode (coding/general)
  generalMode: '#8B5CF6',
  generalModeDim: 'rgba(139, 92, 246, 0.12)',
  generalModeBorder: 'rgba(139, 92, 246, 0.3)',

  // Diff — semantic tokens for DiffBlock
  diffAddedBg: 'rgba(74, 222, 128, 0.07)',
  diffRemovedBg: 'rgba(239, 68, 68, 0.07)',
  diffAddedText: '#86efac',
  diffRemovedText: '#fca5a5',
  diffAddedHighlightBg: 'rgba(74, 222, 128, 0.22)',
  diffAddedHighlightText: '#bbf7d0',
  diffRemovedHighlightBg: 'rgba(239, 68, 68, 0.22)',
  diffRemovedHighlightText: '#fecaca'
} as const

export const C = Colors

// ─── Common Style Values ─────────────────────────────────────────────
export const BorderRadius = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 100
} as const

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24
} as const

// ─── Typography ──────────────────────────────────────────────────────

/** Platform-aware monospace font. Use this instead of hardcoding font names. */
export const MonoFont = Platform.OS === 'ios' ? 'Menlo' : 'monospace'

export const FontSize = {
  xs: 9,
  sm: 10,
  base: 11,
  md: 12,
  lg: 13,
  xl: 15
} as const

export const FontWeight = {
  regular: '400' as const,
  medium: '500' as const,
  semibold: '600' as const,
  bold: '700' as const
}

// ─── Common Dimensions ───────────────────────────────────────────────
export const Dim = {
  avatarSize: 26,
  badgeSize: 6,
  dotSize: 7,
  minTouchTarget: 44
} as const

// ─── Conversation Color Labels ──────────────────────────────────────
export type ConversationLabelColor =
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'blue'
  | 'purple'

export const LABEL_COLORS: Record<ConversationLabelColor, string> = {
  red: '#EF4444',
  orange: '#F97316',
  yellow: '#EAB308',
  green: '#22C55E',
  blue: '#3B82F6',
  purple: '#A855F7'
} as const

export const LABEL_COLOR_NAMES: ConversationLabelColor[] = [
  'red',
  'orange',
  'yellow',
  'green',
  'blue',
  'purple'
]

// ─── Layout Density ─────────────────────────────────────────────────
export type LayoutDensityOption = 'compact' | 'comfortable' | 'spacious'

/**
 * Spacing multipliers and absolute overrides per density level.
 * Components multiply their base marginVertical / padding by the
 * relevant factor, keeping all proportions in lockstep.
 */
export interface DensityConfig {
  /** Multiplier for vertical margins between timeline entries. */
  entryGap: number
  /** Vertical padding inside message bubbles. */
  bubblePaddingV: number
  /** Horizontal padding inside message bubbles. */
  bubblePaddingH: number
  /** Vertical margin around tool segment containers. */
  toolSegmentGap: number
  /** Vertical margin for status/separator entries. */
  separatorGap: number
}

export const DENSITY_CONFIGS: Record<LayoutDensityOption, DensityConfig> = {
  compact: {
    entryGap: 1,
    bubblePaddingV: 6,
    bubblePaddingH: 12,
    toolSegmentGap: 1,
    separatorGap: 6
  },
  comfortable: {
    entryGap: 3,
    bubblePaddingV: 10,
    bubblePaddingH: 16,
    toolSegmentGap: 2,
    separatorGap: 8
  },
  spacious: {
    entryGap: 6,
    bubblePaddingV: 14,
    bubblePaddingH: 20,
    toolSegmentGap: 4,
    separatorGap: 12
  }
} as const

/** Convenience: resolve a density option to its config. */
export function getDensity(opt: LayoutDensityOption): DensityConfig {
  return DENSITY_CONFIGS[opt]
}
