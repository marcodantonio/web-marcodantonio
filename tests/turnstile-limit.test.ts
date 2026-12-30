import { mock } from 'node:test'
import { expect, it } from 'vitest'

it('the forms reject oversized proofs before contacting Siteverify', async () => {
  const { verifyTurnstile } = await import('../worker/lib/turnstile')
  const send = mock.method(globalThis, 'fetch', async () => Response.json({ success: true }))

  try {
    const request = new Request('https://marcodantonio.it/api/contact')
    const env = { TURNSTILE_SECRET_KEY: 'fixture' } as Env
    expect(await verifyTurnstile('a'.repeat(2049), env, request, 'contact')).toBe('invalid')
    expect(send.mock.callCount()).toBe(0)
  } finally {
    send.mock.restore()
  }
})
