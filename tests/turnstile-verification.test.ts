import { afterEach, expect, it, vi } from 'vitest'
import { verifyTurnstile } from '../worker/lib/turnstile'

const env = { TURNSTILE_SECRET_KEY: 'fixture' } as Env
const hostname = 'www.marcodantonio.com'
const request = new Request('https://' + hostname + '/api/personai')

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('verifies the exact deployed host and form action, even across valid site aliases', async () => {
  vi.stubEnv('DEV', false)
  const send = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', send)

  for (const result of [
    { success: true },
    { success: true, action: 'personai' },
    { success: true, hostname },
    { success: true, hostname: 'marcodantonio.it', action: 'personai' },
    { success: true, hostname, action: 'contact' },
    { success: true, hostname, action: 'test' },
    { success: 'true', hostname, action: 'personai' },
  ]) {
    send.mockResolvedValueOnce(Response.json(result))
    expect(await verifyTurnstile('proof', env, request, 'personai')).toBe(false)
  }

  send.mockResolvedValueOnce(Response.json({ success: true, hostname, action: 'personai' }))
  expect(await verifyTurnstile('proof', env, request, 'personai')).toBe(true)
})

it('rejects unknown hosts and development credentials before making production requests', async () => {
  vi.stubEnv('DEV', false)
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  const other = new Request('https://marcodantonio.it.example/api/contact')
  const testing = { TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA' } as Env
  expect(await verifyTurnstile('proof', env, other, 'contact')).toBe(false)
  expect(await verifyTurnstile('proof', testing, request, 'personai')).toBe(false)
  expect(send).not.toHaveBeenCalled()
})

it('allows synthetic metadata in development only after a successful check', async () => {
  vi.stubEnv('DEV', true)
  const local = new Request('http://localhost:8787/api/contact')
  const send = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', send)
  send.mockResolvedValueOnce(Response.json({ success: true, action: 'test' }))
  expect(await verifyTurnstile('proof', env, local, 'contact')).toBe(true)
  send.mockResolvedValueOnce(Response.json({ success: false }))
  expect(await verifyTurnstile('proof', env, local, 'contact')).toBe(false)
})
