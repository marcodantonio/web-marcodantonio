import { expect, test, vi } from 'vitest'
import { answer } from '../worker/api'
import { secureResponse } from '../worker/lib/http-response'

vi.mock('../worker/modules/crowd', () => ({ Crowd: class {}, joinCrowd: vi.fn() }))
vi.mock('../worker/modules/scores', () => ({
  readScores: async () => {
    throw new Error('private storage diagnostic')
  },
  saveScore: () => new Response(null, { status: 503 }),
}))

const limits: RateLimit = { limit: async () => ({ success: true }) }
const env = { PUBLIC_RATE_LIMIT: limits } as Env
const call = (path: string, method: string) => answer(new Request('https://site.example' + path, { method }), env)

test('security headers are applied to a copy of an immutable redirect', () => {
  const request = new Request('https://site.example/start')
  const original = Response.redirect('https://site.example/next', 307)
  const result = secureResponse(request, original)
  expect(result.status).toBe(307)
  expect(result.headers.get('Location')).toBe('https://site.example/next')
  expect(result.headers.get('Strict-Transport-Security')).toBe('max-age=63072000; includeSubDomains; preload')
  expect(original.headers.has('Strict-Transport-Security')).toBe(false)
})

test('implicit HEAD drops the body and keeps health and method negotiation metadata', async () => {
  const head = await call('/api/health?probe=1', 'HEAD')
  expect(head?.status).toBe(200)
  expect(head?.body).toBeNull()
  expect(head?.headers.get('Content-Type')).toContain('application/json')
  expect(head?.headers.get('Cache-Control')).toBe('no-store')
  const denied = await call('/api/contact', 'HEAD')
  expect(denied?.status).toBe(405)
  expect(denied?.headers.get('Allow')).toBe('POST')
  expect(denied?.body).toBeNull()
  const missing = await call('/api/health/', 'HEAD')
  expect(missing?.status).toBe(404)
  expect(missing?.body).toBeNull()
})

test('a bodyless service error returned by a handler stays bodyless', async () => {
  const response = await call('/api/scores', 'POST')
  expect(response?.status).toBe(503)
  expect(response?.body).toBeNull()
  expect(response?.headers.has('Content-Type')).toBe(false)
})

test('an unexpected API error returns the compact server error even on HEAD', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  try {
    const failed = await call('/api/scores', 'GET')
    expect(failed?.status).toBe(500)
    expect(failed?.headers.get('Cache-Control')).toBe('no-store')
    expect(failed?.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(await failed?.json()).toStrictEqual({
      code: 'internal_error',
      message: expect.stringMatching(/\S/u),
    })
    const head = await call('/api/scores', 'HEAD')
    expect(head?.status).toBe(500)
    expect(head?.body).toBeNull()
    expect(JSON.parse(String(log.mock.calls[0]?.[0]))).toMatchObject({
      level: 'error',
      message: 'API request',
      category: 'internal_error',
    })
  } finally {
    log.mockRestore()
  }
})

test('only registered methods consume their original budgets and quota errors keep transport metadata', async () => {
  const limit = vi.fn<RateLimit['limit']>().mockResolvedValue({ success: false })
  const quota: Env = { ...env, PUBLIC_RATE_LIMIT: { limit } }
  const send = (path: string, method: string) =>
    answer(
      new Request('https://site.example' + path, {
        method,
        headers: { 'CF-Connecting-IP': '192.0.2.31' },
      }),
      quota
    )

  expect((await send('/api/visits/', 'DELETE'))?.status).toBe(404)
  const denied = await send('/api/visits', 'OPTIONS')
  expect(denied?.status).toBe(405)
  expect(denied?.headers.get('Allow')).toBe('POST, DELETE')
  expect((await send('/api/health', 'HEAD'))?.status).toBe(200)
  expect(limit).not.toHaveBeenCalled()

  const head = await send('/api/scores?game=any', 'HEAD')
  expect(head?.status).toBe(429)
  expect(head?.headers.get('Retry-After')).toBe('60')
  expect(head?.body).toBeNull()
  expect((await send('/api/visits', 'POST'))?.status).toBe(429)
  expect((await send('/api/visits', 'DELETE'))?.status).toBe(429)
  expect(limit.mock.calls).toEqual([
    [{ key: 'GET:/api/scores:192.0.2.31' }],
    [{ key: 'POST:/api/visits:192.0.2.31' }],
    [{ key: 'DELETE:/api/visits:192.0.2.31' }],
  ])
})
