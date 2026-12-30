import { mock } from 'node:test'
import { expect, test } from 'vitest'
import {
  bindingLimitResponse,
  consumeBinding,
  createBindingFailure,
  decideBinding,
  decideRateLimit,
  decideRateWindow,
  rateLimitAllows,
  rateLimitKey,
  rateLimitResponse,
  rateWindowRetryAfter,
  readRateLimitRetry,
} from '../worker/lib/rate-limit-decision'
import { nativeRateLimit } from '../config/rate-limit.ts'
import { nativeRateLimitPeriod } from '../worker/lib/rate-limit-policy'

test('the last attempt is allowed and the next one is rejected', () => {
  expect(rateLimitAllows({ attempt: 3, limit: 3 })).toBe(true)
  expect(rateLimitAllows({ attempt: 4, limit: 3 })).toBe(false)
})

test('the native binding receives the original key exactly once per attempt', async () => {
  const limit = mock.fn(async ({ key }: { key: string }) => ({ success: key === 'allowed' }))

  expect(await consumeBinding({ limit }, 'allowed')).toBe(true)
  expect(await consumeBinding({ limit }, 'blocked')).toBe(false)
  expect(limit.mock.callCount()).toBe(2)
})

test('binding failures propagate without retry', async () => {
  const limit = mock.fn(async () => {
    throw new Error('unavailable')
  })

  await expect(consumeBinding({ limit }, 'account')).rejects.toThrow('unavailable')
  expect(limit.mock.callCount()).toBe(1)
})

test('only an explicit denial carries the native retry interval', async () => {
  const limit = mock.fn(async ({ key }: { key: string }) => ({ success: key === 'allowed' }))

  expect(await decideBinding({ limit }, 'allowed')).toEqual({ allowed: true })
  expect(await decideBinding({ limit }, 'blocked')).toEqual({ allowed: false, status: 429, retryAfterSeconds: 60 })
  expect(limit.mock.callCount()).toBe(2)
})

test('malformed results and binding errors fail closed without leaking a key or retrying', async () => {
  const malformed = { success: true }
  Reflect.set(malformed, 'success', 'false')
  const limit = mock.fn(async ({ key }: { key: string }) => {
    if (key === 'private') {
      throw new Error(key)
    }

    return malformed
  })

  for (const key of ['private', 'malformed']) {
    expect(await decideBinding({ limit }, key)).toEqual({ allowed: false, status: 503 })
  }

  expect(limit.mock.callCount()).toBe(2)
})

test('retry hints round up to whole seconds and discard invalid error metadata', () => {
  const record = { count: 1, expiresAt: 2500 }

  expect(rateWindowRetryAfter(record, 1499)).toBe(2)
  expect(rateWindowRetryAfter(record, 2499)).toBe(1)
  expect(readRateLimitRetry({ retryAfterSeconds: 12 })).toBe(12)

  for (const retryAfterSeconds of [0, -1, 1.5, Infinity, '60', undefined]) {
    expect(readRateLimitRetry({ retryAfterSeconds })).toBeUndefined()
  }
})

test('a full window stays unchanged until its exact expiry', () => {
  const full = { count: 2, expiresAt: 1500 }

  expect(decideRateWindow(full, 1499, 2, 2000)).toEqual({ allowed: false, reset: false, record: full })
  expect(decideRateWindow(full, 1500, 2, 2500)).toEqual({
    allowed: true,
    reset: true,
    record: { count: 1, expiresAt: 2500 },
  })
})

test('the last accepted request keeps the original deadline', () => {
  const first = decideRateWindow(undefined, 500, 2, 1000)

  expect(decideRateWindow(first.record, 900, 2, 1900)).toEqual({
    allowed: true,
    reset: false,
    record: { count: 2, expiresAt: 1000 },
  })
})

test('scopes keep opaque subjects intact and share one anonymous bucket without an address', () => {
  expect(rateLimitKey(' 2001:db8::1 ', 'visits:delete')).toBe('visits:delete:2001:db8::1')
  expect(rateLimitKey('aBc', 'auth:accountId')).toBe('auth:accountId:aBc')
  expect(rateLimitKey(' ', 'public')).toBe('public:anonymous')
  expect(rateLimitKey(undefined)).toBe('anonymous')
  expect(rateLimitKey('login:user')).toBe('login:user')
})

test('native limits use one binding call and render only failures with the site envelope', async () => {
  const keys: string[] = []
  const binding = {
    async limit({ key }: { key: string }) {
      keys.push(key)

      if (key === 'broken') {
        throw new Error('private')
      }

      return { success: key === 'allowed' }
    },
  }

  const render = mock.fn((status: 429 | 503) =>
    Response.json({ error: status === 429 ? 'limited' : 'offline' }, { status })
  )

  expect(await bindingLimitResponse(binding, 'allowed', render)).toBeUndefined()
  expect(render.mock.callCount()).toBe(0)
  const limited = await bindingLimitResponse(binding, ' ', render)
  expect(limited?.status).toBe(429)
  expect(limited?.headers.get('Retry-After')).toBe('60')
  expect(limited?.headers.get('Cache-Control')).toBe('no-store')
  expect(await limited?.json()).toEqual({ error: 'limited' })
  const broken = await bindingLimitResponse(binding, 'broken', render)
  expect(broken?.status).toBe(503)
  expect(broken?.headers.has('Retry-After')).toBe(false)
  expect(broken?.headers.get('Cache-Control')).toBe('no-store')
  expect(await broken?.json()).toEqual({ error: 'offline' })
  expect(keys).toEqual(['allowed', 'anonymous', 'broken'])
  expect(render.mock.callCount()).toBe(2)
})

test('only a valid quota denial sets a delay and the response can have an empty body', () => {
  const empty = (status: 429 | 503) => new Response(null, { status, headers: { 'Retry-After': '999' } })
  const response = rateLimitResponse({ status: 429, retryAfterSeconds: 7 }, empty)
  expect(response.body).toBeNull()
  expect(response.headers.get('Retry-After')).toBe('7')
  expect(rateLimitResponse({ status: 503, retryAfterSeconds: 7 }, empty).headers.has('Retry-After')).toBe(false)
  expect(rateLimitResponse({ status: 429, retryAfterSeconds: -1 }, empty).headers.has('Retry-After')).toBe(false)
})

test('missing retry details never produce a delay', () => {
  for (const value of [undefined, null, false, 1, '12', {}]) {
    expect(readRateLimitRetry(value)).toBeUndefined()
  }
})

test('native and durable quotas separate explicit denials from unavailable counters', () => {
  expect(decideRateLimit(true, 90)).toEqual({ allowed: true })
  expect(decideRateLimit(false, 90)).toEqual({ allowed: false, status: 429, retryAfterSeconds: 90 })

  for (const result of [null, undefined, 'false', 0]) {
    expect(decideRateLimit(result, 90)).toEqual({ allowed: false, status: 503 })
  }

  for (const interval of [0, -1, 0.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    expect(decideRateLimit(false, interval)).toEqual({ allowed: false, status: 503 })
  }
})

test('an invalid counter cannot grant even the first request of a new window', () => {
  for (const invalid of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    expect(() => rateLimitAllows({ attempt: invalid, limit: 1 })).toThrow(RangeError)
    expect(() => decideRateWindow(undefined, 0, invalid, 1000)).toThrow(RangeError)
  }

  expect(() => decideRateWindow({ count: -1, expiresAt: 2000 }, 1000, 3, 3000)).toThrow(RangeError)
})

test('a denial without a delay clears a stale retry hint without changing the site error', async () => {
  const response = rateLimitResponse({ status: 429 }, (status) =>
    Response.json({ error: 'limited' }, { status, headers: { 'Retry-After': '60' } })
  )
  expect(response.status).toBe(429)
  expect(response.headers.has('Retry-After')).toBe(false)
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  expect(await response.json()).toEqual({ error: 'limited' })
})

test.each([3, 5, 30, 60, 120, 200])('config keeps quota %i and the Worker retry window', (limit) => {
  expect(nativeRateLimit('1112', limit)).toEqual({
    namespace: '1112',
    simple: { limit, period: nativeRateLimitPeriod },
  })
})

test('the configured binding period matches the delay on a native denial', async () => {
  const policy = nativeRateLimit('3102', 3)
  expect(policy).toEqual({ namespace: '3102', simple: { limit: 3, period: 60 } })
  expect(nativeRateLimit('2111', 200)).toEqual({ namespace: '2111', simple: { limit: 200, period: 60 } })
  const binding = { limit: async () => ({ success: false }) }
  const decision = await decideBinding(binding, 'contact')
  expect(decision).toEqual({ allowed: false, status: 429, retryAfterSeconds: policy.simple.period })
})

test('invalid namespaces and quotas cannot silently produce a different binding', () => {
  for (const namespace of ['', ' ', ' 3102', '3102 ']) {
    expect(() => nativeRateLimit(namespace, 3)).toThrow(RangeError)
  }

  for (const limit of [0, -1, 0.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) {
    expect(() => nativeRateLimit('3102', limit)).toThrow(RangeError)
  }
})

test('native adapters keep overlapping requests isolated and never allow inherited success', async () => {
  const keys: string[] = []
  const binding = {
    async limit({ key }: { key: string }) {
      keys.push(key)

      if (key === 'broken') {
        throw new Error('private')
      }

      if (key === 'malformed') {
        const result = { success: true }
        Reflect.deleteProperty(result, 'success')
        Reflect.setPrototypeOf(result, { success: true })

        return result
      }

      return { success: key === 'allowed' }
    },
  }

  const render = mock.fn((status: 429 | 503, requestId: string) =>
    Response.json({ requestId }, { status, headers: { 'Retry-After': '999' } })
  )
  const check = createBindingFailure(render)
  const responses = await Promise.all(
    [' allowed ', '  ', 'broken', 'malformed'].map((key, index) => check(binding, key, String(index)))
  )

  expect(keys).toEqual(['allowed', 'anonymous', 'broken', 'malformed'])
  expect(render.mock.callCount()).toBe(3)
  expect(responses[0]).toBeUndefined()

  for (const [index, response] of responses.entries()) {
    if (index > 0) {
      expect(response?.status).toBe(index === 1 ? 429 : 503)
      expect(response?.headers.get('Retry-After')).toBe(index === 1 ? '60' : null)
      expect(response?.headers.get('Cache-Control')).toBe('no-store')
      expect(await response?.json()).toEqual({ requestId: String(index) })
    }
  }
})
