import { afterEach, expect, test, vi } from 'vitest'
import { visitHandlers } from '../worker/modules/visit-http'

const url = new URL('https://site.test/api/visits')
const visitor = crypto.randomUUID()
const visit = crypto.randomUUID()
const save = vi.fn(async () => undefined)
const forget = vi.fn(async () => undefined)
const handlers = visitHandlers<object, object>({
  parse: (body) => (body['ok'] ? body : undefined),
  save,
  forget,
})

function send(method: 'POST' | 'DELETE', cookie = '', body = '{"ok":true}', origin = url.origin) {
  const request = new Request(url, {
    method,
    headers: { Origin: origin, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: method === 'POST' ? body : null,
  })

  return handlers[method === 'POST' ? 'save' : 'forget'](request, {}, url)
}

afterEach(() => {
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

test('another origin cannot record or erase visits', async () => {
  for (const method of ['POST', 'DELETE'] as const) {
    expect((await send(method, 'consent=yes; __Host-visitor=' + visitor, undefined, 'https://other.test')).status).toBe(
      403
    )
  }

  expect(save).not.toHaveBeenCalled()
  expect(forget).not.toHaveBeenCalled()
})

test('a browser without cookies has not agreed', async () => {
  expect((await send('POST')).status).toBe(403)
  expect(save).not.toHaveBeenCalled()
})

test('a visit without its visitor starts again, and a known pair stays', async () => {
  const created = expect.stringMatching(/^[\da-f-]{36}$/u)
  await send('POST', 'consent=yes; __Host-visit=' + visit)
  expect(save).toHaveBeenLastCalledWith({}, { ok: true }, { visitor: created, visit: created }, expect.any(Headers))
  expect(save).not.toHaveBeenCalledWith({}, { ok: true }, expect.objectContaining({ visit }), expect.any(Headers))
  const answer = await send('POST', `consent=yes; __Host-visitor=${visitor}; __Host-visit=${visit}`)
  expect(save).toHaveBeenLastCalledWith({}, { ok: true }, { visitor, visit }, expect.any(Headers))
  expect(answer.headers.getSetCookie()).toEqual([
    `__Host-visit=${visit}; Path=/; Max-Age=1800; HttpOnly; Secure; SameSite=Strict`,
  ])
})

test.each([
  ['{}', 400],
  ['not json', 400],
  [JSON.stringify({ ok: 'x'.repeat(33 * 1024) }), 413],
])('refuses a batch before storage: %.12s', async (body, status) => {
  expect((await send('POST', 'consent=yes', body)).status).toBe(status)
  expect(save).not.toHaveBeenCalled()
})

test('withdrawal erases the visits of this browser and ignores a foreign value', async () => {
  const answer = await send('DELETE', '__Host-visitor=' + visitor)
  expect(answer.status).toBe(204)
  expect(forget.mock.calls).toEqual([[{}, visitor]])
  const cleared = answer.headers.getSetCookie().map((value) => value.split('; ').slice(0, 3).join('; '))
  expect(cleared).toEqual(['__Host-visitor=; Path=/; Max-Age=0', '__Host-visit=; Path=/; Max-Age=0'])
  forget.mockClear()
  expect((await send('DELETE', '__Host-visitor=' + 'ab'.repeat(32))).status).toBe(204)
  expect(forget).not.toHaveBeenCalled()
})

test('withdrawal works without cookies, and a local address clears only its own names', async () => {
  const local = new URL('http://localhost/api/visits')
  const request = new Request(local, { method: 'DELETE', headers: { Origin: local.origin } })
  const answer = await handlers.forget(request, {}, local)
  expect(answer.status).toBe(204)
  expect(forget).not.toHaveBeenCalled()
  expect(answer.headers.getSetCookie().map((value) => value.split(';')[0])).toEqual(['visitor=', 'visit='])
})

test('keeps both cookies when storage fails', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  save.mockRejectedValueOnce(new Error('offline'))
  forget.mockRejectedValueOnce(new Error('offline'))

  for (const response of [await send('POST', 'consent=yes'), await send('DELETE', '__Host-visitor=' + visitor)]) {
    expect(response.status).toBe(503)
    expect(response.headers.has('Set-Cookie')).toBe(false)
  }
})
