import { expect, test } from 'vitest'
import { limitFailure } from '../worker/lib/rate-limit-http'
import { consumeRateLimit } from '../worker/lib/memory-rate-limit'

test('native and local quotas trim the same key and preserve the error contract', async () => {
  const key = crypto.randomUUID()
  const window = { limit: 1, windowMs: 120000 }
  expect(consumeRateLimit(' ' + key, window).allowed).toBe(true)
  expect(consumeRateLimit(key, window).allowed).toBe(false)
  const refusal = limitFailure(7)
  expect(refusal.status).toBe(429)
  expect(await refusal.json()).toMatchObject({ code: 'rate_limited' })
  expect(refusal.headers.get('Retry-After')).toBe('7')
  expect(refusal.headers.get('Cache-Control')).toBe('no-store')
  const compact = limitFailure(7)
  expect(compact.headers.get('Retry-After')).toBe('7')
  expect(await compact.json()).toEqual({ code: 'rate_limited', message: expect.stringMatching(/\S/u) })
})
