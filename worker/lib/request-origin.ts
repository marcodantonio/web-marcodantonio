import { isAllowedOrigin, requestOrigin } from './http-security'
import { hosts } from './hosts'

type HeadersLike = Pick<Headers, 'get'>

const isProductionBuild = import.meta.env.PROD

const allowedOrigins = hosts.map((host) => `https://${host}`)

function isLoopbackHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1'
}

/** Use the referring page only when the browser omitted Origin. */
export const getRequestOrigin = requestOrigin

/** Match the request scheme, host and port, including local previews. */
export function isSameOrigin(headers: HeadersLike, requestUrl?: string): boolean {
  const host = headers.get('host')
  const expected = requestUrl ? new URL(requestUrl).origin : host && 'https://' + host

  return !!expected && isAllowedOrigin(getRequestOrigin(headers), [expected])
}

/** Allow configured origins and local previews. */
export function isTrustedOrigin(origin: string | null, requestHost?: string | null): boolean {
  if (!origin) {
    return false
  }

  try {
    const url = new URL(origin)

    if (isAllowedOrigin(origin, allowedOrigins)) {
      return true
    }

    if (url.origin === origin && url.protocol === 'http:' && isLoopbackHost(url.hostname)) {
      // Loopback origins are legitimate only when the server itself runs on
      // loopback: `npm run dev` (non-production build) or a local preview
      // (production build, but the request's Host header is loopback). A real
      // production deployment is never addressed via a loopback host.
      //
      // Threat model: this check defends against browser CSRF only. Browsers
      // cannot forge Host, so the loopback gate is not attacker-controllable
      // there; non-browser clients can forge Origin itself, and were never
      // stopped by this check. Turnstile is the gate for them.

      if (!isProductionBuild) {
        return true
      }

      return requestHost ? isLoopbackHost(requestHost.split(':')[0]!) : false
    }

    return false
  } catch {
    return false
  }
}
