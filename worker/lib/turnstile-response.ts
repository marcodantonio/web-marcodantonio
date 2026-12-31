import { readBoundedJson } from './bounded-response.ts'
import { failure } from './http-response.ts'
import { logFailure } from './safe-log.ts'
import { matchesLocalChallenge, matchesTurnstile } from './turnstile-verification.ts'

/** Only a verified proof lets a request through. */
export type ChallengeOutcome = 'verified' | 'invalid' | 'unavailable' | 'misconfigured'

/** Siteverify also answers 200 when the secret is wrong or the provider has a fault. */
const providerFaults = new Map<unknown, ChallengeOutcome>([
  ['missing-input-secret', 'misconfigured'],
  ['invalid-input-secret', 'misconfigured'],
  ['internal-error', 'unavailable'],
])

/** Distinguish invalid proofs from unavailable or malformed provider responses. */
export async function readChallengeResponse(
  response: Response,
  hostname: string,
  action: string,
  testing: boolean
): Promise<ChallengeOutcome> {
  if (!response.ok) {
    await response.body?.cancel()
    throw new Error('Siteverify unavailable')
  }
  const result = await readBoundedJson(response, { maxBytes: 65536, errorCode: 'invalid_siteverify_response' })
  if (
    !result ||
    typeof result !== 'object' ||
    !('success' in result) ||
    typeof result.success !== 'boolean' ||
    ('hostname' in result && typeof result.hostname !== 'string') ||
    ('action' in result && typeof result.action !== 'string') ||
    ('error-codes' in result &&
      (!Array.isArray(result['error-codes']) ||
        !result['error-codes'].every((code: unknown) => typeof code === 'string')))
  ) {
    throw new Error('Malformed Siteverify reply')
  }
  if (testing ? matchesLocalChallenge(result) : matchesTurnstile(result, hostname, action)) {
    return 'verified'
  }

  const codes: unknown[] = 'error-codes' in result && Array.isArray(result['error-codes']) ? result['error-codes'] : []

  return codes.map((code) => providerFaults.get(code)).find(Boolean) ?? 'invalid'
}

/** Keep the site's own code for a refused proof. A fault on this side is never the visitor's error. */
export function challengeError(outcome: ChallengeOutcome, code: string) {
  if (outcome === 'verified') {
    return undefined
  }

  if (outcome === 'invalid') {
    return { status: 403, code } as const
  }

  if (outcome === 'misconfigured') {
    logFailure('Turnstile', 'misconfigured')
  }

  return { status: 503, code: 'service_unavailable' } as const
}

/** Answer directly on sites that do not add their own message or request identifier. */
export function challengeFailure(outcome: ChallengeOutcome, code: string) {
  const error = challengeError(outcome, code)

  return error && failure(error.code, error.status)
}
