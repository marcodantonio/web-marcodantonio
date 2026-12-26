import { mock } from 'node:test'
import { expect, it } from 'vitest'

it('the forms reject oversized proofs before contacting Siteverify', async () => {
  const { verifyTurnstile } = await import('../worker/lib/turnstile')
  const send = mock.method(globalThis, 'fetch', async () => Response.json({ success: true }))

  try {
    expect(await verifyTurnstile('a'.repeat(2049), { TURNSTILE_SECRET_KEY: 'fixture' } as Env)).toBe(false)
    expect(send.mock.callCount()).toBe(0)
  } finally {
    send.mock.restore()
  }
})
