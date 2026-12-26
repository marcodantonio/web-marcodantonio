const url = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

type SiteverifyFormat = 'form' | 'json' | { remoteip: string; idempotency_key: string }

/** Build the wire request without taking ownership of the caller's deadline or response policy. */
export function siteverifyRequest(
  secret: string,
  response: string,
  format: SiteverifyFormat
): { url: string; init: RequestInit } {
  if (format === 'form') {
    const body = new FormData()
    body.append('secret', secret)
    body.append('response', response)

    return { url, init: { method: 'POST', body } }
  }

  const fields =
    format === 'json'
      ? { secret, response }
      : { secret, response, remoteip: format.remoteip, idempotency_key: format.idempotency_key }

  return {
    url,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    },
  }
}
