const url = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

type ProofContext = { remoteip?: string | undefined; idempotency_key: string }

/** Siteverify always receives a bounded JSON POST to the fixed provider origin. */
export function siteverifyRequest(
  secret: string,
  response: string,
  context: ProofContext
): { url: string; init: RequestInit } {
  const fields = { secret, response, remoteip: context.remoteip, idempotency_key: context.idempotency_key }
  return {
    url,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    },
  }
}
