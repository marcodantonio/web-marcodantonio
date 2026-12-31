import { preventStorage } from './cache-storage.ts'
import { currentRequestId } from './request-id.ts'

/** A year is the minimum for the preload list of browsers. The static header files hold the same two values. */
export const transportPolicy = 'max-age=63072000; includeSubDomains; preload'
export const permissionsPolicy =
  'accelerometer=(), bluetooth=(), camera=(), display-capture=(), geolocation=(), microphone=(), payment=(), usb=()'

type SecurityPolicy = {
  secure: boolean
  privateReferrer?: boolean
}

/** Every answer names its request. */
export const requestIdHeader = 'X-Request-Id'

/** Set common response protections without replacing application-specific CSP or cookies. */
export function applyHttpSecurity(headers: Headers, policy: SecurityPolicy) {
  if (headers.has('Set-Cookie')) {
    preventStorage(headers)
  }

  if (!headers.get('Content-Security-Policy')?.trim()) {
    headers.set(
      'Content-Security-Policy',
      "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
    )
  }

  if (!headers.has(requestIdHeader)) {
    headers.set(requestIdHeader, currentRequestId() ?? crypto.randomUUID())
  }

  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('X-Frame-Options', 'DENY')
  headers.set('Cross-Origin-Opener-Policy', 'same-origin')
  headers.set('Cross-Origin-Resource-Policy', 'same-origin')
  const privateReferrer = policy.privateReferrer || headers.get('Referrer-Policy')?.toLowerCase() === 'no-referrer'
  headers.set('Referrer-Policy', privateReferrer ? 'no-referrer' : 'strict-origin-when-cross-origin')
  headers.set('Permissions-Policy', permissionsPolicy)

  if (policy.secure) {
    headers.set('Strict-Transport-Security', transportPolicy)
  }
}
