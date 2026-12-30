import { normalizeTurnstileToken } from '../../src/lib/turnstile-token'
import { hosts } from './hosts'
import { verifyTurnstile as verifyProof } from './turnstile-transport'
import type { ChallengeOutcome } from './turnstile-response'
import { turnstileHostname } from './turnstile-verification'

/** Public Cloudflare test secret: it accepts the tokens of the test site key. Development only. */
const TEST_SECRET = '1x0000000000000000000000000000000AA'

/** Bind the proof to the deployed alias serving this request and to the selected form. */
export async function verifyTurnstile(
  value: unknown,
  env: Env,
  request: Request,
  action: 'contact' | 'personai'
): Promise<ChallengeOutcome> {
  const token = normalizeTurnstileToken(value)

  if (!token) {
    return 'invalid'
  }

  const testing = import.meta.env.DEV
  const secret = testing ? TEST_SECRET : env.TURNSTILE_SECRET_KEY?.trim()
  const site = new URL(request.url)
  const hostname = testing ? site.hostname : turnstileHostname(site.origin)

  if (!secret || (!testing && secret === TEST_SECRET)) {
    return 'misconfigured'
  }

  if (!hostname || (!testing && !hosts.includes(hostname))) {
    return 'invalid'
  }

  return verifyProof(secret, token, hostname, action, testing)
}
