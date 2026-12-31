import { edgeAddress } from './edge-address'
import { decideRateWindow, rateLimitKey, rateWindowRetryAfter } from './rate-limit-decision'

type HeadersLike = Pick<Headers, 'get'>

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

// Requests without edge metadata share one bounded bucket.
export function getClientFingerprint(headersLike: HeadersLike): string {
  return edgeAddress((name) => headersLike.get(name)) ?? 'anonymous'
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
