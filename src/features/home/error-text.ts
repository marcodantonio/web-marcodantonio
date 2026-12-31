import type { ErrorCode } from '@/i18n/resources'

const texts = new Map<string, ErrorCode>([
  ['wrong_origin', 'security'],
  ['invalid_turnstile', 'security'],
  ['rate_limited', 'limit'],
  ['validation_error', 'invalid'],
  ['internal_error', 'failed'],
  ['service_unavailable', 'failed'],
  ['delivery_unconfirmed', 'uncertain'],
])

/** Choose the catalog text for a server error code. An unknown code gets the fallback. */
export function errorText(code: string | undefined, fallback: ErrorCode) {
  return texts.get(code ?? '') ?? fallback
}
