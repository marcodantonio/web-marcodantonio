import { normalizeTurnstileToken } from '../../src/lib/turnstile-token'
import { siteverifyRequest } from './turnstile-request'

/** Public Cloudflare test secret: it accepts the tokens of the test site key. Development only. */
const TEST_SECRET = '1x0000000000000000000000000000000AA'

/**
 * Validates a Cloudflare Turnstile token server-side.
 * Returns true if valid, false otherwise.
 */
export async function verifyTurnstile(value: unknown, env: Env): Promise<boolean> {
  const token = normalizeTurnstileToken(value)

  if (!token) {
    return false
  }

  const secret = import.meta.env.DEV ? TEST_SECRET : env.TURNSTILE_SECRET_KEY

  if (!secret) {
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

    return typeof data === 'object' && data !== null && 'success' in data && data.success === true
  } catch {
    return false
  }
}
