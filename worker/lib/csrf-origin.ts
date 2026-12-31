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

/** Compare serialized browser origins exactly, including scheme and non-default ports. */
export function isAllowedOrigin(origin: string | null, allowed: readonly string[]): boolean {
  return origin !== null && allowed.includes(origin) && parseHttpUrl(origin)?.origin === origin
}

/** A browser names its site in each write. Nothing else is evidence of the origin. */
export const matchesOrigin = (request: Request, url: URL) =>
  isAllowedOrigin(request.headers.get('Origin'), [url.origin])

/** A client that is not a browser sends no origin, so only a browser can be another site. */
export const isOtherSite = (request: Request, url: URL) => request.headers.has('Origin') && !matchesOrigin(request, url)
