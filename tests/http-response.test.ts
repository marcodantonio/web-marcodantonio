import { expect, test } from 'vitest'
import { httpFailure } from '../worker/lib/http-adapters'
import { apiNotFound, failure, json, respondError, secureResponse } from '../worker/lib/http-response'

test('keeps transport metadata out of the public error', async () => {
  const response = failure('limit', 429, { 'Retry-After': '12' })

  expect(response.status).toBe(429)
  expect(response.headers.get('Retry-After')).toBe('12')
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  expect(await response.json()).toStrictEqual({ code: 'limit', message: 'Too many requests.' })
})

test('keeps response headers and defaults to no-store', async () => {
  const response = json({}, 201, new Headers({ 'Set-Cookie': 'a=b' }))

  expect(response.headers.get('Set-Cookie')).toBe('a=b')
  expect(response.status).toBe(201)
  expect(json({}).headers.get('Cache-Control')).toBe('no-store')
  expect(failure('bad', 400).status).toBe(400)
})

test('writes the public envelope through Fetch without leaking transport metadata or mutating input headers', async () => {
  const headers = new Headers({ 'Cache-Control': 'public', 'Retry-After': '8' })
  headers.append('Set-Cookie', 'first=a; Path=/')
  headers.append('Set-Cookie', 'second=b; Path=/')
  const result = respondError(httpFailure(429, 'limit', 'Wait', undefined, null), { headers })

  expect(result.status).toBe(429)
  expect(result.headers.get('Cache-Control')).toBe('no-store')
  expect(result.headers.get('Retry-After')).toBe('8')
  expect(result.headers.getSetCookie()).toEqual(headers.getSetCookie())
  expect(headers.get('Cache-Control')).toBe('public')
  expect(await result.json()).toStrictEqual({
    code: 'limit',
    message: 'Wait',
    details: null,
  })
})

test('keeps router-owned headers and status on a flat error with explicit details', async () => {
  const headers = new Headers({ 'Cache-Control': 'public', 'X-Route': 'items' })
  const result = respondError(httpFailure(403, 'denied', 'Denied', 'req', {}), {
    header: (name, value) => headers.set(name, value),
    json: (body, status) => Response.json(body, { status, headers }),
  })

  expect(result.status).toBe(403)
  expect(result.headers.get('Cache-Control')).toBe('no-store')
  expect(result.headers.get('X-Route')).toBe('items')
  expect(await result.json()).toStrictEqual({ code: 'denied', message: 'Denied', requestId: 'req', details: {} })
})

test('keeps the redirect metadata when applying the transport policy', () => {
  const request = new Request('https://example.test/items', { method: 'HEAD' })
  const original = Response.redirect('https://example.test/next', 307)
  const response = secureResponse(request, original, { hsts: 'max-age=60' })

  expect(response.status).toBe(307)
  expect(response.headers.get('Location')).toBe('https://example.test/next')
  expect(response.headers.get('Strict-Transport-Security')).toBe('max-age=60')
  expect(original.headers.has('Strict-Transport-Security')).toBe(false)
})

test('removes shared cache overrides from private Fetch and router errors', async () => {
  const overrides = ['CDN-Cache-Control', 'Cloudflare-CDN-Cache-Control', 'Surrogate-Control']
  const headers = new Headers({ 'Retry-After': '8' })

  for (const name of overrides) {
    headers.set(name, 'public, max-age=600')
  }

  const pending = new Headers(headers)
  const error = httpFailure(503, 'service_unavailable', 'Wait')
  const direct = respondError(error, { headers })
  const routed = respondError(error, {
    header: (name, value) => pending.set(name, value),
    json: (body, status) => Response.json(body, { status, headers: pending }),
  })

  for (const response of [direct, routed]) {
    expect(response.status).toBe(503)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(response.headers.get('Retry-After')).toBe('8')
    expect(await response.json()).toStrictEqual({ code: 'service_unavailable', message: 'Wait' })

    for (const name of overrides) {
      expect(response.headers.has(name)).toBe(false)
      expect(headers.get(name)).toBe('public, max-age=600')
    }
  }
})

test('API misses keep a private JSON contract without exposing the request URL', async () => {
  const response = apiNotFound('trace')
  expect(response.status).toBe(404)
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  expect(await response.json()).toStrictEqual({ code: 'not_found', message: 'Not found.', requestId: 'trace' })
  expect(await apiNotFound().json()).toStrictEqual({ code: 'not_found', message: 'Not found.' })
})
