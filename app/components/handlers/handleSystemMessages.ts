import type {
  HandlerContext,
  SystemMessagesPayload,
  SystemMessageSwitchedPayload,
  SystemMessageMutatedPayload,
  SystemMessageContentPayload
} from './types'

/** system_messages — system message list and active system message info */
export function handleSystemMessages(parsed: SystemMessagesPayload, ctx: HandlerContext): void {
  ctx.setSystemMessages?.(parsed.messages || [])
  ctx.setActiveSystemMessage?.(parsed.activeSystemMessage || null)
}

/** system_message_switched — system message switch completion with error handling */
export function handleSystemMessageSwitched(
  parsed: SystemMessageSwitchedPayload,
  ctx: HandlerContext
): void {
  ctx.setIsSystemMessageSwitching?.(false)
  if (parsed.error) {
    const errorMsg =
      typeof parsed.error === 'string'
        ? parsed.error
        : 'System message switch failed — please try again'
    ctx.onSystemMessageSwitchError?.(errorMsg)
  } else {
    ctx.setActiveSystemMessage?.(parsed.activeSystemMessage || null)
    ctx.onSystemMessageSwitched?.(parsed.activeSystemMessage || null)
  }
}

/** system_message_created — new system message created, refresh list */
export function handleSystemMessageCreated(
  parsed: SystemMessageMutatedPayload,
  ctx: HandlerContext
): void {
  ctx.setIsSystemMessageSaving?.(false)
  if (parsed.error) {
    const errorMsg = typeof parsed.error === 'string' ? parsed.error : 'System message create failed — please try again'
    ctx.onSystemMessageSaveError?.(errorMsg)
  } else {
    if (parsed.messages) ctx.setSystemMessages?.(parsed.messages)
    ctx.setActiveSystemMessage?.(parsed.activeSystemMessage || null)
    ctx.onSystemMessageSaved?.()
  }
}

/** system_message_updated — system message content updated, refresh list */
export function handleSystemMessageUpdated(
  parsed: SystemMessageMutatedPayload,
  ctx: HandlerContext
): void {
  ctx.setIsSystemMessageSaving?.(false)
  if (parsed.error) {
    const errorMsg = typeof parsed.error === 'string' ? parsed.error : 'System message update failed — please try again'
    ctx.onSystemMessageSaveError?.(errorMsg)
  } else {
    if (parsed.messages) ctx.setSystemMessages?.(parsed.messages)
    ctx.setActiveSystemMessage?.(parsed.activeSystemMessage || null)
    ctx.onSystemMessageSaved?.()
  }
}

/** system_message_deleted — system message removed, refresh list */
export function handleSystemMessageDeleted(
  parsed: SystemMessageMutatedPayload,
  ctx: HandlerContext
): void {
  if (parsed.error) {
    const errorMsg = typeof parsed.error === 'string' ? parsed.error : 'System message delete failed — please try again'
    ctx.onSystemMessageSaveError?.(errorMsg)
  } else {
    if (parsed.messages) ctx.setSystemMessages?.(parsed.messages)
    ctx.setActiveSystemMessage?.(parsed.activeSystemMessage || null)
  }
}

/** system_message_content — full system message content for editing */
export function handleSystemMessageContent(
  parsed: SystemMessageContentPayload,
  ctx: HandlerContext
): void {
  ctx.setIsSystemMessageContentLoading?.(false)
  if (parsed.error) {
    const errorMsg = typeof parsed.error === 'string' ? parsed.error : 'Failed to load system message content'
    ctx.onSystemMessageSaveError?.(errorMsg)
  } else {
    ctx.onSystemMessageContentLoaded?.(parsed.name, parsed.content)
  }
}
