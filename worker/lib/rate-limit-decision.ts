type Counter = { attempt: number; limit: number }
type Binding = { limit(options: { key: string }): Promise<{ success: boolean }> }

/** The attempt number includes the current request, even before a counter is persisted. */
export const rateLimitAllows = ({ attempt, limit }: Counter) => attempt <= limit

/** Keep opaque keys and IPv6 addresses intact. Missing subjects share one bucket per scope. */
export function rateLimitKey(subject: string | null | undefined, scope?: string) {
  const identity = subject?.trim() || 'anonymous'

  return scope ? `${scope}:${identity}` : identity
}

/** Consume the native quota once and propagate binding errors to the caller. */
export const consumeBinding = async (binding: Binding, key: string) =>
  (await binding.limit({ key: rateLimitKey(key) })).success

type BindingDecision =
  { allowed: true } | { allowed: false; status: 429; retryAfterSeconds: number } | { allowed: false; status: 503 }

/** All native bindings use one-minute periods and report only success. */
export async function decideBinding(binding: Binding, key: string): Promise<BindingDecision> {
  const allowed = await consumeBinding(binding, key).catch(() => null)

  if (allowed === true) {
    return { allowed: true }
  }

  return allowed === false ? { allowed: false, status: 429, retryAfterSeconds: 60 } : { allowed: false, status: 503 }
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

  response.headers.set('Cache-Control', 'no-store')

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

type RateWindow = { count: number; expiresAt: number }

/** A request denied in the last fraction of a second must still wait. */
export function rateWindowRetryAfter(record: RateWindow, now: number) {
  return Math.max(1, Math.ceil((record.expiresAt - now) / 1000))
}

/** Only accepted requests advance a local counter. The caller chooses the next deadline. */
export function decideRateWindow(current: RateWindow | undefined, now: number, limit: number, nextExpiry: number) {
  if (!current || current.expiresAt <= now) {
    return { allowed: true, reset: true, record: { count: 1, expiresAt: nextExpiry } }
  }

  const attempt = current.count + 1
  const allowed = rateLimitAllows({ attempt, limit })

  return { allowed, reset: false, record: allowed ? { ...current, count: attempt } : current }
}
