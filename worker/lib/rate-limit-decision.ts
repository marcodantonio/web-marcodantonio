import { preventStorage } from './cache-storage.ts'
import { nativeRateLimitPeriod } from './rate-limit-policy.ts'

type Counter = { attempt: number; limit: number }
type Binding = { limit(options: { key: string }): Promise<{ success: boolean }> }

/** The attempt number includes the current request, even before a counter is persisted. */
export function rateLimitAllows({ attempt, limit }: Counter) {
  if (!Number.isSafeInteger(attempt) || attempt < 1 || !Number.isSafeInteger(limit) || limit < 1) {
    throw new RangeError('Invalid rate limit counter')
  }

  return attempt <= limit
}

/** Keep opaque keys and IPv6 addresses intact. Missing subjects share one bucket per scope. */
export function rateLimitKey(subject: string | null | undefined, scope?: string) {
  const identity = subject?.trim() || 'anonymous'

  return scope ? `${scope}:${identity}` : identity
}

/** Consume the native quota once and propagate binding errors to the caller. */
export async function consumeBinding(binding: Binding, key: string) {
  const result = await binding.limit({ key: rateLimitKey(key) })

  if (!Object.hasOwn(result, 'success') || typeof result.success !== 'boolean') {
    throw new TypeError('Invalid rate limit result')
  }

  return result.success
}

export type RateLimitDecision =
  { allowed: true } | { allowed: false; status: 429; retryAfterSeconds: number } | { allowed: false; status: 503 }

/** Only an explicit refusal with a usable window establishes quota exhaustion. */
export function decideRateLimit(allowed: unknown, retryAfterSeconds: number): RateLimitDecision {
  if (allowed === true) {
    return { allowed: true }
  }

  if (allowed === false && readRateLimitRetry({ retryAfterSeconds }) !== undefined) {
    return { allowed: false, status: 429, retryAfterSeconds }
  }

  return { allowed: false, status: 503 }
}

/** All native bindings use one-minute periods and report only success. */
export async function decideBinding(binding: Binding, key: string): Promise<RateLimitDecision> {
  const allowed = await consumeBinding(binding, key).catch(() => null)

  return decideRateLimit(allowed, nativeRateLimitPeriod)
}

/** Only a positive whole number of seconds can become a Retry-After header. */
export function readRateLimitRetry(details: unknown) {
  if (typeof details !== 'object' || details === null || !('retryAfterSeconds' in details)) {
    return undefined
  }

  const seconds = details.retryAfterSeconds

  return typeof seconds === 'number' && Number.isSafeInteger(seconds) && seconds > 0 ? seconds : undefined
}

type LimitFailure = { status: 429 | 503; retryAfterSeconds?: number }
type RenderFailure = (status: LimitFailure['status']) => Response

/** The site owns the error body. Never cache a refusal or advertise retries for an unavailable limiter. */
export function rateLimitResponse(failure: LimitFailure, render: RenderFailure) {
  const response = render(failure.status)
  const seconds = failure.status === 429 ? readRateLimitRetry(failure) : undefined

  preventStorage(response.headers)

  if (seconds === undefined) {
    response.headers.delete('Retry-After')
  } else {
    response.headers.set('Retry-After', String(seconds))
  }

  return response
}

/** Call the native limiter exactly once before any site-specific counters or side effects. */
export async function bindingLimitResponse(binding: Binding, key: string, render: RenderFailure) {
  const decision = await decideBinding(binding, key)

  return decision.allowed ? undefined : rateLimitResponse(decision, render)
}

/** Each request supplies its own context. Stateless renderers only need the status. */
export function createBindingFailure<Context = void>(
  render: (status: LimitFailure['status'], context: Context) => Response
) {
  return (binding: Binding, key: string, context: Context) =>
    bindingLimitResponse(binding, key, (status) => render(status, context))
}

type RateWindow = { count: number; expiresAt: number }

/** A request denied in the last fraction of a second must still wait. */
export function rateWindowRetryAfter(record: RateWindow, now: number) {
  return Math.max(1, Math.ceil((record.expiresAt - now) / 1000))
}

/** Only accepted requests advance a local counter. The caller chooses the next deadline. */
export function decideRateWindow(current: RateWindow | undefined, now: number, limit: number, nextExpiry: number) {
  if (!current || current.expiresAt <= now) {
    const allowed = rateLimitAllows({ attempt: 1, limit })

    return { allowed, reset: true, record: { count: 1, expiresAt: nextExpiry } }
  }

  const attempt = current.count + 1
  const allowed = rateLimitAllows({ attempt, limit })

  return { allowed, reset: false, record: allowed ? { ...current, count: attempt } : current }
}
