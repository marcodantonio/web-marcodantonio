import { afterEach, expect, test, vi } from 'vitest'
import { consumeRateLimit, getClientFingerprint } from '../worker/lib/memory-rate-limit'
import { getRequestOrigin, isSameOrigin, isTrustedOrigin } from '../worker/lib/request-origin'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('only a missing origin falls back to the origin of a valid referrer', () => {
  const headers = new Headers({ host: 'marcodantonio.it', referer: 'https://marcodantonio.it/en?from=cv' })
  expect(getRequestOrigin(headers)).toBe('https://marcodantonio.it')
  expect(isSameOrigin(headers)).toBe(true)
  headers.set('origin', 'https://other.example')
  expect(isSameOrigin(headers)).toBe(false)
  expect(isTrustedOrigin(getRequestOrigin(headers))).toBe(false)
  headers.delete('origin')
  headers.set('referer', 'invalid')
  expect(getRequestOrigin(headers)).toBeNull()
  expect(isSameOrigin(headers)).toBe(false)
  expect(isTrustedOrigin(null)).toBe(false)
  expect(isTrustedOrigin('invalid')).toBe(false)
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

test('a production build accepts loopback origins only on a local preview', async () => {
  vi.stubEnv('PROD', true)
  vi.resetModules()
  const origin = await import('../worker/lib/request-origin')

  expect(origin.isTrustedOrigin('http://localhost:3000', 'marcodantonio.it')).toBe(false)
  expect(origin.isTrustedOrigin('http://127.0.0.1:3000')).toBe(false)
  expect(origin.isTrustedOrigin('http://localhost:3000', '127.0.0.1:3000')).toBe(true)
  expect(isTrustedOrigin('http://localhost:3000')).toBe(true)
})
