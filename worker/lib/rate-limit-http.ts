import { httpFailure } from './http-adapters.ts'
import { respondError } from './http-response.ts'
import { createBindingFailure, rateLimitResponse } from './rate-limit-decision.ts'

type Context = {
  header(name: string, value: string): void
  json(body: unknown, status: 429 | 503): Response
}

/** Binding failures have no retry hint. An exhausted quota keeps its actual deadline. */
function refusal(status: 429 | 503, context?: Context, requestId?: string) {
  const code = status === 503 ? 'service_unavailable' : 'rate_limited'
  return respondError(httpFailure(status, code, undefined, requestId), context ?? {})
}

export const bindingFailure = createBindingFailure((status) => refusal(status))

export function contextualLimit<T extends Context>(requestId?: (context: T) => string | undefined) {
  return createBindingFailure<T>((status, context) => refusal(status, context, requestId?.(context)))
}

export function limitFailure(retryAfterSeconds: number) {
  return rateLimitResponse({ status: 429, retryAfterSeconds }, (status) => refusal(status))
}
