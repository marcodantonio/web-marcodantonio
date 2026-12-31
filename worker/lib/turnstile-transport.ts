import { siteverifyRequest } from './turnstile-request'
import { readChallengeResponse, type ChallengeOutcome } from './turnstile-response'

/** One proof, one fixed endpoint and one deadline including the bounded response body. */
export async function verifyTurnstile(
  secret: string,
  token: string,
  hostname: string,
  action: string,
  testing: boolean,
  remoteIp?: string
): Promise<ChallengeOutcome> {
  const { url, init } = siteverifyRequest(secret, token, {
    remoteip: remoteIp,
    idempotency_key: crypto.randomUUID(),
  })

  try {
    const response = await fetch(url, {
      ...init,
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    })

    return await readChallengeResponse(response, hostname, action, testing)
  } catch {
    return 'unavailable'
  }
}
