import type { HandlerContext, ModeSwitchedPayload } from './types'

/** mode_switched — daemon confirms mode change */
export function handleModeSwitched(parsed: ModeSwitchedPayload, ctx: HandlerContext): void {
  ctx.setIsModeSwitching?.(false)
  if (parsed.activeMode) {
    ctx.setActiveMode?.(parsed.activeMode)
    ctx.onModeSwitched?.(parsed.activeMode)
  }
}
