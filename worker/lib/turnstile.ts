import { normalizeTurnstileToken } from '../../src/lib/turnstile-token'
import { hosts } from './hosts'
import { siteverifyRequest } from './turnstile-request'
import { matchesTurnstile, turnstileHostname } from './turnstile-verification'

/** Public Cloudflare test secret: it accepts the tokens of the test site key. Development only. */
const TEST_SECRET = '1x0000000000000000000000000000000AA'

/** Bind the proof to the deployed alias serving this request and to the selected form. */
export async function verifyTurnstile(
  value: unknown,
  env: Env,
  request: Request,
  action: 'contact' | 'personai'
): Promise<boolean> {
  const token = normalizeTurnstileToken(value)

  if (!token) {
    return false
  }

  const testing = import.meta.env.DEV
  const secret = testing ? TEST_SECRET : env.TURNSTILE_SECRET_KEY?.trim()
  const site = new URL(request.url)
  const hostname = testing ? site.hostname : turnstileHostname(site.origin)

  if (!secret || !hostname || (!testing && (secret === TEST_SECRET || !hosts.includes(hostname)))) {
    return false
  }

  try {
    const { url, init } = siteverifyRequest(secret, token, 'json')
    const res = await fetch(url, {
      ...init,
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    })

    if (!res.ok) {
      return false
    }

    const data: unknown = await res.json()

    if (testing && typeof data === 'object' && data && (!('action' in data) || data.action === 'test')) {
      return 'success' in data && data.success === true
    }

    return matchesTurnstile(data, hostname, action)
  } catch {
    return false
  }
}
