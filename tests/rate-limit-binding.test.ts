import { expect, test, vi } from 'vitest'
import { bindingFailure, emptyLimitFailure, limitFailure } from '../worker/lib/rate-limit'
import { consumeRateLimit } from '../worker/lib/security'

test('the native quota keeps route keys separate and returns only the public failure fields', async () => {
  const limit = vi
    .fn<RateLimit['limit']>()
    .mockResolvedValueOnce({ success: true })
    .mockResolvedValueOnce({ success: false })
    .mockRejectedValueOnce(new Error('private'))
  const binding = { limit }
  expect(await bindingFailure(binding, '  ')).toBeUndefined()
  const denial = await bindingFailure(binding, 'POST:visits:2001:db8::1')
  expect(denial?.status).toBe(429)
  expect(denial?.headers.get('Retry-After')).toBe('60')
  expect(await denial?.json()).toEqual({ error: 'limit', code: 'limit', message: expect.stringMatching(/\S/u) })
  const failure = await bindingFailure(binding, 'DELETE:visits:2001:db8::1')
  expect(failure?.status).toBe(503)
  expect(failure?.headers.has('Retry-After')).toBe(false)
  expect(await failure?.json()).toEqual({ error: 'failed', code: 'failed', message: expect.stringMatching(/\S/u) })
  expect(limit.mock.calls.map(([options]) => options.key)).toEqual([
    'anonymous',
    'POST:visits:2001:db8::1',
    'DELETE:visits:2001:db8::1',
  ])
})

test('native and local quotas trim the same key and preserve compact and empty refusals', async () => {
  const key = crypto.randomUUID()
  const window = { limit: 1, windowMs: 120000 }
  expect(consumeRateLimit(' ' + key, window).allowed).toBe(true)
  expect(consumeRateLimit(key, window).allowed).toBe(false)
  const empty = emptyLimitFailure(7)
  expect(empty.status).toBe(429)
  expect(empty.body).toBeNull()
  expect(empty.headers.get('Retry-After')).toBe('7')
  expect(empty.headers.get('Cache-Control')).toBe('no-store')
  const compact = limitFailure(7)
  expect(compact.headers.get('Retry-After')).toBe('7')
  expect(await compact.json()).toEqual({ error: 'limit', code: 'limit', message: expect.stringMatching(/\S/u) })
})
