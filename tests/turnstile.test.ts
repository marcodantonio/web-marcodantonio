import { afterEach, expect, test, vi } from 'vitest'
import { verifyTurnstile } from '../worker/lib/turnstile'

const env = { TURNSTILE_SECRET_KEY: 'fixture' }
const hostname = 'site.example'
const request = new Request(`https://${hostname}/api/form`)
const local = new Request('http://localhost:8787/api/form')
const send = vi.spyOn(globalThis, 'fetch')
const testSecret = ['1x', 'AA'].join('0'.repeat(31))
const sent = () => JSON.parse(String(send.mock.lastCall?.[1]?.body)) as unknown

afterEach(() => {
  send.mockReset()
})

test('refuses missing proofs, unsafe origins and wrong keys before calling the provider', async () => {
  for (const token of [undefined, 1, ' ', 'a'.repeat(2049)]) {
    expect(await verifyTurnstile(env, request, token, 'form')).toBe('invalid')
  }

  expect(await verifyTurnstile(env, new Request(`http://${hostname}/`), 'proof', 'form')).toBe('invalid')
  expect(await verifyTurnstile({ TURNSTILE_SECRET_KEY: ' ' }, request, 'proof', 'form')).toBe('misconfigured')
  expect(await verifyTurnstile({ TURNSTILE_SECRET_KEY: testSecret }, request, 'proof', 'form')).toBe('misconfigured')
  expect(send).not.toHaveBeenCalled()
})

test('a published proof must name this host and this form', async () => {
  for (const result of [
    { success: true },
    { success: true, action: 'form' },
    { success: true, hostname },
    { success: true, hostname: 'other.example', action: 'form' },
    { success: true, hostname, action: 'other' },
    { success: true, hostname, action: 'test' },
  ]) {
    send.mockResolvedValueOnce(Response.json(result))
    expect(await verifyTurnstile(env, request, 'proof', 'form')).toBe('invalid')
  }

  send.mockResolvedValueOnce(Response.json({ success: true, hostname, action: 'form' }))
  expect(await verifyTurnstile(env, request, ' proof ', 'form')).toBe('verified')
  expect(sent()).toStrictEqual({ secret: 'fixture', response: 'proof', idempotency_key: expect.any(String) })
  send.mockRejectedValueOnce(new Error('offline'))
  expect(await verifyTurnstile(env, request, 'proof', 'form')).toBe('unavailable')
})

test('a local address uses only the test secret, or no check when no secret is set', async () => {
  expect(await verifyTurnstile({}, local, undefined, 'form')).toBe('verified')
  expect(await verifyTurnstile(env, local, '', 'form')).toBe('invalid')
  expect(send).not.toHaveBeenCalled()
  send.mockResolvedValueOnce(Response.json({ success: false }))
  expect(await verifyTurnstile(env, local, 'proof', 'form')).toBe('invalid')
  send.mockResolvedValueOnce(Response.json({ success: true, action: 'test' }))
  expect(await verifyTurnstile(env, local, 'proof', 'form')).toBe('verified')
  expect(sent()).toMatchObject({ secret: testSecret })
})
