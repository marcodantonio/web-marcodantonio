/** Only a configured HTTPS origin can identify a published widget. */
export function turnstileHostname(origin: string | null | undefined): string | undefined {
  if (!origin) {
    return undefined
  }

  try {
    const url = new URL(origin)

    return url.protocol === 'https:' && (origin === url.origin || origin === url.origin + '/')
      ? url.hostname
      : undefined
  } catch {
    return undefined
  }
}

/** Real proofs must name both the exact site and the operation selected by the server. */
export function matchesTurnstile(result: unknown, hostname: string, action: string): boolean {
  return (
    typeof result === 'object' &&
    result !== null &&
    'success' in result &&
    result.success === true &&
    Boolean(hostname) &&
    'hostname' in result &&
    result.hostname === hostname &&
    Boolean(action) &&
    'action' in result &&
    result.action === action
  )
}

/** Accept synthetic metadata only after the caller has verified its local test configuration. */
export function matchesLocalChallenge(result: unknown): boolean {
  return (
    typeof result === 'object' &&
    result !== null &&
    'success' in result &&
    result.success === true &&
    (!('action' in result) || result.action === undefined || result.action === 'test')
  )
}
