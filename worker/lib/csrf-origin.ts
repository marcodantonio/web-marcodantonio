/** Compare serialized browser origins exactly, including scheme and non-default ports. */
export function isAllowedOrigin(origin: string | null, allowed: readonly string[]): boolean {
  return origin !== null && allowed.includes(origin) && URL.parse(origin)?.origin === origin
}

/** A browser names its site in each write. Nothing else is evidence of the origin. */
export const matchesOrigin = (request: Request, url: URL) =>
  isAllowedOrigin(request.headers.get('Origin'), [url.origin])

/** A client that is not a browser sends no origin, so only a browser can be another site. */
export const isOtherSite = (request: Request, url: URL) => request.headers.has('Origin') && !matchesOrigin(request, url)
