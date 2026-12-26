import { apiError } from './api-error'

/** Public code only, with retry and cache policy left to the transport. */
export function compactError(status: number, code: string) {
  const failure = apiError(status, { code })

  return { status: failure.status, body: { error: failure.error.code } }
}

/** Preserve explicit details, including null, on envelope endpoints. */
export function envelopeError(status: number, code: string, message: string, details?: unknown) {
  const failure = apiError(status, { code, message }, details)

  return { status: failure.status, body: { success: false, error: failure.error } }
}

/** Keep the framework status type and omit empty validation maps. */
export function flatError<S extends number, D extends object>(
  status: S,
  code: string,
  message: string,
  requestId?: string,
  details?: D
) {
  const publicDetails = details && Object.keys(details).length > 0 ? details : undefined
  const failure = apiError(status, { code, message, requestId }, publicDetails)
  const { message: error, ...fields } = failure.error

  return { status: failure.status, body: { error, ...fields } }
}
