import { preventStorage } from './cache-storage.ts'

type SecurityPolicy = {
  secure: boolean
  hsts?: string
  permissions?: string
  privateReferrer?: boolean
}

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

  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('X-Frame-Options', 'DENY')
  headers.set('Cross-Origin-Opener-Policy', 'same-origin')
  headers.set('Cross-Origin-Resource-Policy', 'same-origin')
  const privateReferrer = policy.privateReferrer || headers.get('Referrer-Policy')?.toLowerCase() === 'no-referrer'
  headers.set('Referrer-Policy', privateReferrer ? 'no-referrer' : 'strict-origin-when-cross-origin')
  headers.set('Permissions-Policy', policy.permissions ?? 'camera=(), microphone=(), geolocation=()')

  if (policy.secure) {
    headers.set('Strict-Transport-Security', policy.hsts ?? 'max-age=31536000; includeSubDomains; preload')
  }
}

export { isAllowedOrigin, requestOrigin } from './csrf-origin.ts'
