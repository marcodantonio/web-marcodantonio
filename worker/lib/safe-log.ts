const REDACTED = '[REDACTED]'

/** Bound diagnostic text and mask common credential, URL and email formats. */
export function sanitizeLogMessage(message: string): string {
  return (
    message
      .slice(0, 2000)
      .replaceAll(/[\r\n]+/g, ' ')
      .replaceAll(/\b(?:set-cookie|cookie|authorization)\s*[:=].*/gi, REDACTED)
      .replaceAll(/\bBearer\s+[^\s,;]+/gi, `Bearer ${REDACTED}`)
      .replaceAll(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, REDACTED)
      .replaceAll(
        /((?:token|challenge|signature|secret|password|credential|api[-_ ]?key|csrf)\s*[:=]\s*)([^\s,;]+)/gi,
        `$1${REDACTED}`
      )
      .replaceAll(
        /\/(guestbook|checkin|booking-documents|team-invite|invitation|oauth|mcp)\/([^/\s?#]+)/gi,
        '/$1/[REDACTED]'
      )
      .replaceAll(/(https?:\/\/[^\s?#]+)(?:[?#][^\s]*)/gi, '$1')
      .replaceAll(/[^\s@]+@[^\s@]+/g, REDACTED) || REDACTED
  )
}

/** Sanitize the message before formatting. Adapters supply only allowlisted or sanitized fields. */
export function applicationLog(
  level: 'info' | 'warn' | 'error',
  message: string,
  format: (safeMessage: string) => [string] | [string, unknown]
) {
  const output = console
  output[level === 'info' ? 'log' : level](...format(sanitizeLogMessage(message)))
}

/** Emit fixed labels only. Never pass a caught exception or a response body. */
export function logFailure(operation: string, ...category: [] | [string]) {
  applicationLog('error', operation, (message) =>
    category.length ? [message, sanitizeLogMessage(category[0])] : [message]
  )
}
