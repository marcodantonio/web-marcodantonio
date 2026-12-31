import { normalizeTurnstileToken } from '../../src/lib/turnstile-token'
import { isLocalUrl } from './local-url'
import type { ChallengeOutcome } from './turnstile-response'
import { verifyTurnstile as verifyProof } from './turnstile-transport'
import { turnstileHostname } from './turnstile-verification'

/** Public Cloudflare test pair. The secret accepts every proof, so only a local address can use it. */
export const testSiteKey = '1x00000000000000000000BB'
const testSecret = '1x0000000000000000000000000000000AA'

/**
 * Bind the proof to the host that serves this request and to the selected form.
 * A local address always uses the test secret, and skips the check when no secret is set.
 */
export async function verifyTurnstile(
  env: { TURNSTILE_SECRET_KEY?: string },
  request: Request,
  value: unknown,
  action: string
): Promise<ChallengeOutcome> {
  const url = new URL(request.url)
  const local = isLocalUrl(url)
  const secret = env.TURNSTILE_SECRET_KEY?.trim()

  if (!secret) {
    return local ? 'verified' : 'misconfigured'
  }

  if (!local && secret === testSecret) {
    return 'misconfigured'
  }

  const token = normalizeTurnstileToken(value)
  const hostname = local ? url.hostname : turnstileHostname(url.origin)

  return token && hostname ? verifyProof(local ? testSecret : secret, token, hostname, action, local) : 'invalid'
}
