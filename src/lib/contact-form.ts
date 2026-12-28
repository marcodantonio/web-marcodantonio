/** Maximum address length in the form and Worker. */
export const contactEmailLimit = 500

/** Maximum message length in the form and Worker. */
export const contactMessageLimit = 5000

/** A single contact value must never depend on multipart field order. */
export function contactValue(form: FormData, name: string) {
  const values = form.getAll(name)

  return values.length === 1 ? (values[0] ?? null) : null
}

/** Require a dotted domain even when the browser accepts a local address. */
export function validContactEmail(value: unknown): value is string {
  return typeof value === 'string' && value.length <= contactEmailLimit && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

/** Check the trimmed length while preserving the original message for delivery. */
export function validContactMessage(value: unknown): value is string {
  const length = typeof value === 'string' ? value.trim().length : 0

  return length > 0 && length <= contactMessageLimit
}

/** Multipart serialization normalizes line endings between the browser and the Worker. */
export async function contactFingerprint(sender: string, message: string, salt = '') {
  const draft = JSON.stringify([salt, sender, message.replaceAll(/\r\n?/g, '\n')])
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(draft))

  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
