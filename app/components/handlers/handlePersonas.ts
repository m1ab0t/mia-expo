import type {
  HandlerContext,
  PersonasPayload,
  PersonaSwitchedPayload,
  PersonaMutatedPayload,
  PersonaContentPayload,
  PersonaGeneratedPayload
} from './types'

/** personas — persona list and active persona info */
export function handlePersonas(parsed: PersonasPayload, ctx: HandlerContext): void {
  ctx.setPersonas?.(parsed.personas || [])
  if (parsed.activePersona) {
    ctx.setActivePersona?.(parsed.activePersona)
  }
}

/** persona_switched — persona switch completion with error handling */
export function handlePersonaSwitched(parsed: PersonaSwitchedPayload, ctx: HandlerContext): void {
  ctx.setIsPersonaSwitching?.(false)
  if (parsed.error) {
    const errorMsg =
      typeof parsed.error === 'string'
        ? parsed.error
        : 'Persona switch failed — please try again'
    ctx.onPersonaSwitchError?.(errorMsg)
  } else if (parsed.activePersona) {
    ctx.setActivePersona?.(parsed.activePersona)
    ctx.onPersonaSwitched?.(parsed.activePersona)
  }
}

/** persona_created — new persona created, refresh list */
export function handlePersonaCreated(parsed: PersonaMutatedPayload, ctx: HandlerContext): void {
  ctx.setIsPersonaSaving?.(false)
  if (parsed.error) {
    const errorMsg = typeof parsed.error === 'string' ? parsed.error : 'Persona create failed — please try again'
    ctx.onPersonaSaveError?.(errorMsg)
  } else {
    if (parsed.personas) ctx.setPersonas?.(parsed.personas)
    if (parsed.activePersona) ctx.setActivePersona?.(parsed.activePersona)
    ctx.onPersonaSaved?.()
  }
}

/** persona_updated — persona content updated, refresh list */
export function handlePersonaUpdated(parsed: PersonaMutatedPayload, ctx: HandlerContext): void {
  ctx.setIsPersonaSaving?.(false)
  if (parsed.error) {
    const errorMsg = typeof parsed.error === 'string' ? parsed.error : 'Persona update failed — please try again'
    ctx.onPersonaSaveError?.(errorMsg)
  } else {
    if (parsed.personas) ctx.setPersonas?.(parsed.personas)
    if (parsed.activePersona) ctx.setActivePersona?.(parsed.activePersona)
    ctx.onPersonaSaved?.()
  }
}

/** persona_deleted — persona removed, refresh list */
export function handlePersonaDeleted(parsed: PersonaMutatedPayload, ctx: HandlerContext): void {
  if (parsed.error) {
    const errorMsg = typeof parsed.error === 'string' ? parsed.error : 'Persona delete failed — please try again'
    ctx.onPersonaSaveError?.(errorMsg)
  } else {
    if (parsed.personas) ctx.setPersonas?.(parsed.personas)
    if (parsed.activePersona) ctx.setActivePersona?.(parsed.activePersona)
  }
}

/** persona_content — full persona content for editing */
export function handlePersonaContent(parsed: PersonaContentPayload, ctx: HandlerContext): void {
  ctx.setIsPersonaContentLoading?.(false)
  if (parsed.error) {
    const errorMsg = typeof parsed.error === 'string' ? parsed.error : 'Failed to load persona content'
    ctx.onPersonaSaveError?.(errorMsg)
  } else {
    ctx.onPersonaContentLoaded?.(parsed.name, parsed.content)
  }
}

/** persona_generated — AI-generated persona content */
export function handlePersonaGenerated(parsed: PersonaGeneratedPayload, ctx: HandlerContext): void {
  ctx.setIsPersonaGenerating?.(false)
  if (parsed.error) {
    const errorMsg = typeof parsed.error === 'string' ? parsed.error : 'Persona generation failed — please try again'
    ctx.onPersonaSaveError?.(errorMsg)
  } else if (parsed.content) {
    ctx.onPersonaGenerated?.(parsed.content)
  }
}
