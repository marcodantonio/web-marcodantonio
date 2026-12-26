const roles = { success: 'status', info: 'status', error: 'alert' } as const

/** Severity shared by inline messages and notifications. */
export type FeedbackKind = keyof typeof roles
/** Localized message and announcement semantics. */
export type Feedback = ReturnType<typeof feedback>

/** Preserve localized text. Blank updates clear a region without announcing an error. */
export const feedback = (kind: FeedbackKind, message: string) => {
  const text = message.trim() ? message : ''

  return { kind, message: text, role: text ? roles[kind] : roles.info }
}
