type SecurityPolicy = {
  secure: boolean
  hsts?: string
  permissions?: string
  privateReferrer?: boolean
}

/** Set common response protections without replacing application-specific CSP or cookies. */
export function applyHttpSecurity(headers: Headers, policy: SecurityPolicy) {
  if (!headers.has('Content-Security-Policy')) {
    headers.set(
      'Content-Security-Policy',
      "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
    )
  }

  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('X-Frame-Options', 'DENY')
  headers.set('Cross-Origin-Opener-Policy', 'same-origin')
  headers.set('Cross-Origin-Resource-Policy', 'same-origin')
  headers.set('Referrer-Policy', policy.privateReferrer ? 'no-referrer' : 'strict-origin-when-cross-origin')
  headers.set('Permissions-Policy', policy.permissions ?? 'camera=(), microphone=(), geolocation=()')

  if (policy.secure) {
    headers.set('Strict-Transport-Security', policy.hsts ?? 'max-age=31536000; includeSubDomains; preload')
  }
}

function parseHttpUrl(value: string) {
  try {
    const url = new URL(value)

    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
      return null
    }

    return url
  } catch {
    return null
  }
}

/** Only an absent Origin can fall back to Referer. Keep an invalid Origin distinct from absence. */
export function requestOrigin(headers: Pick<Headers, 'get'>): string | null {
  const origin = headers.get('origin')

  if (origin !== null) {
    return origin || 'null'
  }

  const referer = headers.get('referer')

  return referer ? (parseHttpUrl(referer)?.origin ?? null) : null
}

/** Compare serialized browser origins exactly, including scheme and non-default ports. */
export function isAllowedOrigin(origin: string | null, allowed: readonly string[]): boolean {
  return origin !== null && allowed.includes(origin) && parseHttpUrl(origin)?.origin === origin
}
