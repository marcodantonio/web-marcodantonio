const roles = { success: 'status', info: 'status', error: 'alert' } as const

export type FeedbackKind = keyof typeof roles
export type Feedback = ReturnType<typeof feedback>

/** Keep localized text intact. Live region roles imply polite status or assertive alert. */
export const feedback = (kind: FeedbackKind, message: string) => ({ kind, message, role: roles[kind] })
