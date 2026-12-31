import { afterEach, expect, it, vi } from 'vitest'
import { challengeFailure } from '../worker/lib/turnstile-response'
import { verifyTurnstile } from '../worker/lib/turnstile-transport'

const hostname = 'example.test'
const proof = { success: true, hostname, action: 'contact' }
const send = vi.fn<typeof fetch>()
const verify = (testing = false) => verifyTurnstile('fixture', 'proof', hostname, 'contact', testing)

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  send.mockReset()
})

it('separates a refused proof from a provider outage and from a wrong secret', async () => {
  vi.stubGlobal('fetch', send)
  const refused = (...codes: string[]) => Response.json({ success: false, 'error-codes': codes })

  for (const [reply, outcome] of [
    [Response.json(proof), 'verified'],
    [Response.json({ ...proof, hostname: 'other.test' }), 'invalid'],
    [Response.json({ ...proof, action: 'login' }), 'invalid'],
    [Response.json({ success: false }), 'invalid'],
    [refused('invalid-input-response'), 'invalid'],
    [refused('timeout-or-duplicate'), 'invalid'],
    [refused('missing-input-secret'), 'misconfigured'],
    [refused('invalid-input-secret'), 'misconfigured'],
    [refused('internal-error'), 'unavailable'],
    [Response.json(proof, { status: 503 }), 'unavailable'],
    [Response.json({ ...proof, success: 'true' }), 'unavailable'],
    [new Response('invalid'), 'unavailable'],
  ] as const) {
    send.mockResolvedValueOnce(reply)
    expect(await verify()).toBe(outcome)
  }

  send.mockRejectedValueOnce(new DOMException('deadline', 'TimeoutError'))
  expect(await verify()).toBe('unavailable')
})

it('accepts synthetic metadata only for a local check', async () => {
  vi.stubGlobal('fetch', send)
  send.mockImplementation(async () => Response.json({ success: true, action: 'test' }))
  expect(await verify(true)).toBe('verified')
  expect(await verify()).toBe('invalid')
})

it('refuses every result except a verified proof and logs only a configuration fault', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  expect(challengeFailure('verified', 'site_code')).toBeUndefined()

  for (const [outcome, status, code] of [
    ['invalid', 403, 'site_code'],
    ['unavailable', 503, 'service_unavailable'],
    ['misconfigured', 503, 'service_unavailable'],
  ] as const) {
    const response = challengeFailure(outcome, 'site_code')
    expect(response?.status).toBe(status)
    expect(await response?.json()).toStrictEqual({ code, message: expect.stringMatching(/\S/u) })
  }

  expect(log).toHaveBeenCalledOnce()
  expect(String(log.mock.calls[0]?.[0])).toContain('misconfigured')
})
