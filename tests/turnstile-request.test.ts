import { mock } from 'node:test'
import { expect, test } from 'vitest'
import { siteverifyRequest } from '../worker/lib/turnstile-request'

test('JSON Siteverify sends only the selected fields', () => {
  const basic = siteverifyRequest('fixture', 'proof', { idempotency_key: 'request-id' })
  expect(basic.init.method).toBe('POST')
  expect(new Headers(basic.init.headers).get('content-type')).toBe('application/json')
  const fields = { secret: 'fixture', response: 'proof', idempotency_key: 'request-id' }
  expect(basic.url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify')
  expect(JSON.parse(String(basic.init.body))).toEqual(fields)
  const extra = { remoteip: '192.0.2.1', idempotency_key: 'request-id' }
  const extended = siteverifyRequest('fixture', 'proof', extra)
  expect(JSON.parse(String(extended.init.body))).toEqual({ ...fields, ...extra })
})

test('building a request leaves transport to the caller', () => {
  const send = mock.method(globalThis, 'fetch', async () => new Response())

  try {
    siteverifyRequest('fixture', 'proof', { idempotency_key: 'request-id' })
    expect(send.mock.callCount()).toBe(0)
  } finally {
    send.mock.restore()
  }
})
