import { createContext } from 'astro/middleware'
import { expect, it, vi } from 'vitest'
import { onRequest } from '../src/middleware'
import { envelopeError, flatError } from '../worker/lib/http-adapters'
import { failure, json, respondError, secureResponse } from '../worker/lib/http-response'

async function render(request: Request, next: () => Promise<Response>) {
  const context = createContext({ request, defaultLocale: 'it' })
  const response = await onRequest(context, next)

  if (!response) {
    throw new Error('Missing middleware response')
  }

  return response
}

it.each(['GET', 'HEAD'])('preserves the same failure metadata through Worker and Astro for %s', async (method) => {
  const request = new Request('https://example.test/api/items', { method })
  const headers = new Headers({ 'Cache-Control': 'public', 'Retry-After': '7' })
  headers.append('Set-Cookie', 'a=1; Path=/')
  headers.append('Set-Cookie', 'b=2; Path=/')
  const reply = () => failure('limited', 429, headers)
  const next = vi.fn(() => Promise.resolve(reply()))
  const page = await render(request, next)
  const worker = secureResponse(request, reply(), {})

  expect(next).toHaveBeenCalledTimes(1)
  expect(headers.get('Cache-Control')).toBe('public')

  for (const response of [page, worker]) {
    expect(response.status).toBe(429)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(response.headers.get('Retry-After')).toBe('7')
    expect(response.headers.get('Content-Type')).toContain('application/json')
    expect(response.headers.getSetCookie()).toEqual(['a=1; Path=/', 'b=2; Path=/'])

    if (method === 'HEAD') {
      expect(response.body).toBeNull()
    } else {
      expect(await response.json()).toEqual({ error: 'limited', code: 'limited', message: 'Too many requests.' })
    }
  }
})

it.each(['GET', 'HEAD'])('keeps public cache directives and validators for %s', async (method) => {
  const request = new Request('https://example.test/sitemap.xml', { method })
  const headers = {
    'Content-Type': 'application/xml',
    'Cache-Control': 'public, max-age=60',
    ETag: '"v1"',
  }

  const response = await render(request, () => Promise.resolve(new Response('<urlset/>', { headers })))

  expect(response.status).toBe(200)
  expect(response.headers.get('Cache-Control')).toBe(headers['Cache-Control'])
  expect(response.headers.get('ETag')).toBe(headers.ETag)
  expect(await response.text()).toBe(method === 'HEAD' ? '' : '<urlset/>')
})

it('keeps private JSON and both public error formats uncacheable', async () => {
  const request = new Request('https://example.test/api/items')
  const created = await render(request, () => Promise.resolve(json({ id: 1 }, 201)))
  const invalid = respondError(flatError(422, 'invalid', 'Invalid', 'r1', {}), {})
  const failed = respondError(envelopeError(500, 'failed', 'Failed', null), {})

  for (const response of [created, invalid, failed]) {
    expect(response.headers.get('Cache-Control')).toBe('no-store')
  }

  expect(created.status).toBe(201)
  expect(await created.json()).toEqual({ id: 1 })
  expect(invalid.status).toBe(422)
  expect(await invalid.json()).toEqual({ code: 'invalid', error: 'Invalid', message: 'Invalid', requestId: 'r1' })
  expect(failed.status).toBe(500)
  expect(await failed.json()).toEqual({
    code: 'failed',
    message: 'Failed',
    success: false,
    error: { code: 'failed', message: 'Failed', details: null },
  })
})

it('propagates the original render failure without retrying', async () => {
  const cause = new Error('render failed')
  const next = vi.fn(() => Promise.reject(cause))

  await expect(render(new Request('https://example.test/api/items'), next)).rejects.toBe(cause)
  expect(next).toHaveBeenCalledTimes(1)
})
