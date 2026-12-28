import { isAllowedOrigin, requestOrigin } from './http-security'
import { hosts } from './hosts'
import { decideRateWindow, rateLimitKey, rateWindowRetryAfter } from './rate-limit-decision'

type HeadersLike = Pick<Headers, 'get'>

const isProductionBuild = import.meta.env.PROD

const allowedOrigins = hosts.map((host) => `https://${host}`)

function isLoopbackHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1'
}

type RateLimitState = {
  count: number
  resetAt: number
}

const globalState = globalThis as typeof globalThis & {
  __portfolioRateLimitStore?: Map<string, RateLimitState>
}

// NOTE: in-memory state is per-isolate on Cloudflare Workers, so the effective
// global limit is (limit times isolates). Accepted: Turnstile is the primary abuse
// gate; this limiter only blunts per-isolate bursts.
const rateLimitStore = globalState.__portfolioRateLimitStore ?? new Map<string, RateLimitState>()
globalState.__portfolioRateLimitStore = rateLimitStore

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

/** Prefer a client address when available. */
export function getClientFingerprint(headersLike: HeadersLike): string {
  const ip =
    headersLike.get('cf-connecting-ip')?.trim() ||
    headersLike.get('x-real-ip')?.trim() ||
    headersLike.get('x-forwarded-for')?.split(',')[0]?.trim()

  if (ip) {
    return ip
  }

  const ua = headersLike.get('user-agent')?.trim() || 'unknown-agent'
  const origin = getRequestOrigin(headersLike) || 'unknown-origin'

  return `${origin}|${ua}`
}

/** Count attempts within this isolate and report the time until reset. */
export function consumeRateLimit(
  key: string,
  options: { limit: number; windowMs: number }
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now()
  const bucket = rateLimitKey(key)
  const state = rateLimitStore.get(bucket)

  const current = state && { count: state.count, expiresAt: state.resetAt }
  const { allowed, record } = decideRateWindow(current, now, options.limit, now + options.windowMs)

  if (allowed) {
    rateLimitStore.set(bucket, { count: record.count, resetAt: record.expiresAt })
  }

  return { allowed, retryAfterSeconds: rateWindowRetryAfter(record, now) }
}
