import { failure } from './http-response'
import { bindingLimitResponse, rateLimitResponse } from './rate-limit-decision'

/** Contact and chat use the same compact error for native and per-isolate limits. */
export function limitFailure(retryAfterSeconds: number) {
  return rateLimitResponse({ status: 429, retryAfterSeconds }, (status) => failure('limit', status))
}

/** Scores, visits and the WebSocket handshake keep their empty error bodies. */
export function emptyLimitFailure(retryAfterSeconds: number) {
  return rateLimitResponse({ status: 429, retryAfterSeconds }, (status) => new Response(null, { status }))
}

/** Stop before the local counter and provider calls if the native quota cannot allow this request. */
export function bindingFailure(binding: RateLimit, key: string) {
  return bindingLimitResponse(binding, key, (status) => failure(status === 503 ? 'failed' : 'limit', status))
}
