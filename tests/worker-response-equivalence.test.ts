import { expect, test } from 'vitest'
import { isAllowedOrigin, requestOrigin } from '../worker/lib/csrf-origin.ts'
import { failure, json } from '../worker/lib/http-response.ts'
import { rateLimitResponse } from '../worker/lib/rate-limit-decision.ts'

const edgeHeaders = {
  Age: '120',
  'Cache-Tag': 'old',
  'CDN-Cache-Control': 'public',
  'Cloudflare-CDN-Cache-Control': 'max-age=300',
  'Surrogate-Control': 'max-age=300',
  'Surrogate-Key': 'old',
  Expires: 'Wed, 01 Jan 2031 00:00:00 GMT',
}

test.each([200, 405, 429, 503])('private replies remove shared cache metadata for %i', (status) => {
  const headers = { ...edgeHeaders, Allow: 'POST, DELETE', 'Set-Cookie': 'example=; Max-Age=0' }
  const render = (code: number) => new Response(null, { status: code, headers })
  const response =
    status === 429 || status === 503
      ? rateLimitResponse({ status, retryAfterSeconds: 30 }, render)
      : status === 405
        ? failure('method_not_allowed', status, headers)
        : json({ ok: true }, status, headers)
  expect(response.status).toBe(status)
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  expect(response.headers.get('Allow')).toBe(headers.Allow)
  expect(response.headers.get('Set-Cookie')).toBe(headers['Set-Cookie'])
  expect(response.headers.get('Retry-After')).toBe(status === 429 ? '30' : null)

  for (const name of Object.keys(edgeHeaders)) {
    expect(response.headers.has(name), name).toBe(false)
  }
})

test.each(['null', '', 'https://site.test/path', 'https://site.test:444'])(
  'an invalid or untrusted Origin never inherits the trusted Referer (%s)',
  (origin) => {
    const headers = new Headers({ Origin: origin, Referer: 'https://site.test/page' })
    expect(isAllowedOrigin(requestOrigin(headers), ['https://site.test'])).toBe(false)
  }
)
