function parseHttpUrl(value: string) {
  // The URL constructor repairs missing slashes and backslashes. Reject ambiguous browser evidence first.
  if (!/^https?:\/\/[^/?#@\s\\]+(?:[/?#]|$)/iu.test(value) || /[\s\\]/u.test(value)) {
    return null
  }

  try {
    return new URL(value)
  } catch {
    return null
  }
}

/** Only an absent Origin can fall back to Referer. Keep an invalid Origin distinct from absence. */
export function requestOrigin(
  headers: Pick<Headers, 'get'>,
  policy: 'origin-only' | 'origin-or-referer' = 'origin-or-referer'
): string | null {
  const origin = headers.get('origin')

  if (origin !== null) {
    return origin || 'null'
  }

  if (policy === 'origin-only') {
    return null
  }

  const referer = headers.get('referer')

  return referer ? (parseHttpUrl(referer)?.origin ?? null) : null
}

/** Compare serialized browser origins exactly, including scheme and non-default ports. */
export function isAllowedOrigin(origin: string | null, allowed: readonly string[]): boolean {
  return origin !== null && allowed.includes(origin) && parseHttpUrl(origin)?.origin === origin
}
