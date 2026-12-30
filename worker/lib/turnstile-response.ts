import { readBoundedJson } from './bounded-response.ts'
import { matchesLocalChallenge, matchesTurnstile } from './turnstile-verification.ts'

/** Distinguish invalid proofs from unavailable or malformed provider responses. */
export async function readChallengeResponse(response: Response, hostname: string, action: string, testing: boolean) {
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
  return testing ? matchesLocalChallenge(result) : matchesTurnstile(result, hostname, action)
}
