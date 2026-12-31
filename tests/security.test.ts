import { afterEach, expect, test, vi } from 'vitest'
import { consumeRateLimit, getClientFingerprint } from '../worker/lib/memory-rate-limit'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('only the edge address can separate rate limit buckets', () => {
  const headers = new Headers({
    'cf-connecting-ip': '192.0.2.1',
    'x-real-ip': '192.0.2.2',
    'x-forwarded-for': '192.0.2.3, 192.0.2.4',
  })
  expect(getClientFingerprint(headers)).toBe('192.0.2.1')
  headers.delete('cf-connecting-ip')
  expect(getClientFingerprint(headers)).toBe('anonymous')
  headers.delete('x-real-ip')
  expect(getClientFingerprint(headers)).toBe('anonymous')
  expect(getClientFingerprint(new Headers())).toBe('anonymous')
  expect(getClientFingerprint(new Headers({ origin: 'https://example.test', 'user-agent': 'browser' }))).toBe(
    'anonymous'
  )
})

test('a blocked request does not extend the window and the retry delay rounds up', () => {
  vi.useFakeTimers()
  vi.setSystemTime(0)
  const consume = () => consumeRateLimit('test-window', { limit: 1, windowMs: 2000 })
  expect(consume()).toEqual({ allowed: true, retryAfterSeconds: 2 })
  vi.setSystemTime(1001)
  expect(consume()).toEqual({ allowed: false, retryAfterSeconds: 1 })
  vi.setSystemTime(2000)
  expect(consume()).toEqual({ allowed: true, retryAfterSeconds: 2 })
})
