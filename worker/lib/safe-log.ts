import { currentRequestId } from './request-id.ts'

export type LogLevel = 'info' | 'warn' | 'error'

const MAX_MESSAGE_LENGTH = 2000
const REDACTED = '[REDACTED]'

/** Bound diagnostic text and mask common credential, URL and email formats. */
export function sanitizeLogMessage(message: string): string {
  return (
    message
      .slice(0, MAX_MESSAGE_LENGTH)
      .replaceAll(/[\r\n\u2028\u2029]+/g, ' ')
      .replaceAll(/\b(?:set-cookie|cookie|authorization)["']?\s*[:=].*/gi, REDACTED)
      .replaceAll(/\b(?:(?:sk|rk)_(?:test|live)|whsec)_[A-Za-z0-9_-]+/gu, REDACTED)
      .replaceAll(/\bBearer\s+[^\s,;]+/gi, `Bearer ${REDACTED}`)
      .replaceAll(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, REDACTED)
      .replaceAll(
        /((?:token|challenge|(?:verification|recovery|backup)[-_ ]?code|totp|otp|passcode|signature|secret|password|credential|api[-_ ]?key|csrf)["']?\s*[:=]\s*)(?:["'{[].*|[^\s,;]+)/gi,
        `$1${REDACTED}`
      )
      .replaceAll(
        /\/(guestbook|checkin|booking-documents|team-invite|invitation|oauth|mcp)\/([^/\s?#]+)/gi,
        '/$1/[REDACTED]'
      )
      .replaceAll(/(https?:\/\/[^\s?#]+)(?:[?#][^\s]*)/gi, '$1')
      .replaceAll(/[^\s@]+@[^\s@]+/g, REDACTED)
      .slice(0, MAX_MESSAGE_LENGTH) || REDACTED
  )
}

/** Sanitize the message before formatting. Adapters supply only allowlisted or sanitized fields. */
export function applicationLog(
  level: LogLevel,
  message: string,
  format: (safeMessage: string) => [string] | [string, unknown]
) {
  const output = console
  output[level === 'info' ? 'log' : level](...format(sanitizeLogMessage(message)))
}

// Never let diagnostic metadata impersonate an event or its exception.
export function diagnosticFields<T extends Record<string, unknown>>(context: T) {
  const fields = { ...context }
  for (const key of ['level', 'message', 'timestamp', 'error']) delete fields[key]
  return fields
}

export function structuredLog(level: LogLevel, message: string, fields: Record<string, unknown>, error?: unknown) {
  const requestId = currentRequestId()
  applicationLog(level, message, (label) => [
    JSON.stringify({
      ...(requestId && { requestId }),
      ...diagnosticFields(fields),
      ...(error === undefined ? {} : { error }),
      level,
      message: label,
      timestamp: new Date().toISOString(),
    }),
  ])
}

/** Emit fixed labels only. Never pass a caught exception or a response body. */
export function logFailure(operation: string, ...category: [] | [string]) {
  structuredLog('error', operation, category.length ? { category: sanitizeLogMessage(category[0]) } : {})
}
