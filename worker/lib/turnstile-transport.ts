import { siteverifyRequest } from './turnstile-request'
import { readChallengeResponse } from './turnstile-response'

/** One proof, one fixed endpoint and one deadline including the bounded response body. */
export async function verifyTurnstile(
  secret: string,
  token: string,
  hostname: string,
  action: string,
  testing: boolean,
  remoteIp?: string
): Promise<boolean> {
  const { url, init } = siteverifyRequest(secret, token, {
    remoteip: remoteIp,
    idempotency_key: crypto.randomUUID(),
  })
  const response = await fetch(url, {
    ...init,
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  })

  return readChallengeResponse(response, hostname, action, testing)
}
