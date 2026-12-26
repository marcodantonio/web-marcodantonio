import { mock } from 'node:test'
import { assert, expect, test } from 'vitest'
import { siteverifyRequest } from '../worker/lib/turnstile-request'

test('multipart Siteverify lets fetch set the boundary', () => {
  const { url, init } = siteverifyRequest('fixture', 'proof', 'form')
  expect(url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify')
  expect(init.method).toBe('POST')
  expect(init).not.toHaveProperty('headers')
  assert(init.body instanceof FormData)
  expect(init.body.get('secret')).toBe('fixture')
  expect(init.body.get('response')).toBe('proof')
})

test('JSON Siteverify sends only the selected fields', () => {
  const basic = siteverifyRequest('fixture', 'proof', 'json')
  expect(basic.init.method).toBe('POST')
  expect(new Headers(basic.init.headers).get('content-type')).toBe('application/json')
  const fields = { secret: 'fixture', response: 'proof' }
  expect(JSON.parse(String(basic.init.body))).toEqual(fields)
  const extra = { remoteip: '192.0.2.1', idempotency_key: 'request-id' }
  const extended = siteverifyRequest('fixture', 'proof', extra)
  expect(JSON.parse(String(extended.init.body))).toEqual({ ...fields, ...extra })
})

test('building a request leaves transport to the caller', () => {
  const send = mock.method(globalThis, 'fetch', async () => new Response())

  try {
    siteverifyRequest('fixture', 'proof', 'json')
    expect(send.mock.callCount()).toBe(0)
  } finally {
    send.mock.restore()
  }
})
