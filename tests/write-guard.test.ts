import { expect, test, vi } from 'vitest'
import { fetchHandler } from '../worker/lib/fetch-handler'
import { NativeRouter } from '../worker/lib/native-router'
import { acceptsWriteOrigin, refuseOtherSites, startsSession } from '../worker/lib/write-guard'

const origin = 'https://site.test'

test('another site cannot use up the requests of a visitor', async () => {
  const limit = vi.fn()
  const answer = fetchHandler(() => new Response(null, { status: 204 }))
  const app = new NativeRouter()
    .use('*', refuseOtherSites('/callback'))
    .use('*', async (_c, next) => {
      limit()

      return next()
    })
    .get('/write', answer)
    .post('/write', answer)
    .post('/callback', answer)

  const send = async (path: string, method: string, headers: Record<string, string>) => {
    const { status } = await app.fetch(new Request(origin + path, { method, headers }), {} as Env)

    return status
  }

  expect(await send('/write', 'POST', { Origin: 'https://other.test' })).toBe(403)
  expect(limit).not.toHaveBeenCalled()
  expect(await send('/write', 'POST', { Origin: origin })).toBe(204)
  // A native client sends no origin. A provider posts its callback from its own site.
  expect(await send('/write', 'POST', {})).toBe(204)
  expect(await send('/callback', 'POST', { Origin: 'https://other.test' })).toBe(204)
  expect(await send('/write', 'GET', { Origin: 'https://other.test' })).toBe(204)
  expect(limit).toHaveBeenCalledTimes(4)
})

test('only the calls that start a session need no proof of one', () => {
  for (const path of ['login', 'register', 'password-reset/confirm', 'passkeys/login/verify', 'apple/callback']) {
    expect(startsSession('/api/auth/' + path), path).toBe(true)
  }

  for (const path of ['logout', 'refresh', 'login/other', 'passkeys/register/verify', 'totp/disable', 'sessions']) {
    expect(startsSession('/api/auth/' + path), path).toBe(false)
  }
})

test('a write of a session always names a trusted origin', () => {
  const isTrusted = (value: string) => value === origin
  expect(acceptsWriteOrigin(origin, isTrusted, true)).toBe(true)
  expect(acceptsWriteOrigin(undefined, isTrusted, true)).toBe(false)
  expect(acceptsWriteOrigin(undefined, isTrusted, false)).toBe(true)

  for (const value of ['', 'null', 'https://other.test']) {
    expect(acceptsWriteOrigin(value, isTrusted, false)).toBe(false)
  }
})
