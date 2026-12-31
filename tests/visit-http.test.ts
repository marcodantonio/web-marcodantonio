import { afterEach, expect, test, vi } from 'vitest'
import { visitHandlers } from '../worker/modules/visit-http'

const url = new URL('https://site.test/api/visits')
const save = vi.fn(async () => undefined)
const forget = vi.fn(async () => undefined)
const limit = vi.fn<(request: Request) => Response | undefined>()
const handlers = visitHandlers<object, object>({
  cookies: { visitor: 'visitor', visit: 'visit' },
  writeCookie: (name, value, seconds) => `${name}=${value}; Max-Age=${seconds}`,
  isIdentifier: (value) => value.startsWith('id-'),
  createIdentifier: () => 'id-new',
  allowsOrigin: (request) => request.headers.get('Origin') === url.origin,
  limit,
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
    expect((await send(method, 'consent=yes; visitor=id-a', undefined, 'https://other.test')).status).toBe(403)
  }

  expect(save).not.toHaveBeenCalled()
  expect(forget).not.toHaveBeenCalled()
})

test('a browser without cookies has not agreed', async () => {
  expect((await send('POST')).status).toBe(403)
  expect(save).not.toHaveBeenCalled()
})

test('the limit of the site answers before consent and storage', async () => {
  limit.mockReturnValueOnce(new Response(null, { status: 429 }))
  expect((await send('POST')).status).toBe(429)
  expect(save).not.toHaveBeenCalled()
})

test('a visit without its visitor starts again, and a known pair stays', async () => {
  await send('POST', 'consent=yes; visit=id-old')
  expect(save).toHaveBeenLastCalledWith({}, { ok: true }, { visitor: 'id-new', visit: 'id-new' }, expect.any(Headers))
  await send('POST', 'consent=yes; visitor=id-a; visit=id-b')
  expect(save).toHaveBeenLastCalledWith({}, { ok: true }, { visitor: 'id-a', visit: 'id-b' }, expect.any(Headers))
})

test.each([
  ['{}', 400],
  ['not json', 400],
  [JSON.stringify({ ok: 'x'.repeat(33 * 1024) }), 413],
])('refuses a batch before storage: %.12s', async (body, status) => {
  expect((await send('POST', 'consent=yes', body)).status).toBe(status)
  expect(save).not.toHaveBeenCalled()
})

test('keeps both cookies when storage fails', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  save.mockRejectedValueOnce(new Error('offline'))
  forget.mockRejectedValueOnce(new Error('offline'))

  for (const response of [await send('POST', 'consent=yes'), await send('DELETE', 'visitor=id-a')]) {
    expect(response.status).toBe(503)
    expect(response.headers.has('Set-Cookie')).toBe(false)
  }
})
