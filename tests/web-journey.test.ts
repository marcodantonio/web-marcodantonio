import { expect, test, vi } from 'vitest'
import { answer } from '../worker/api'

vi.mock('../worker/modules/crowd', () => ({ Crowd: class {}, joinCrowd: vi.fn() }))

const limits: RateLimit = { limit: async () => ({ success: true }) }
const bindings = { PUBLIC_RATE_LIMIT: limits } as Env
const origin = 'https://marcodantonio.it'
const dispatch = (request: Request) => answer(request, bindings)
const health = '/api/health'
const cookiePath = '/'
const codes = ['visit', 'visitor']

function request(path: string, method: string, cookie = '') {
  return dispatch(
    new Request(origin + path, {
      method,
      headers: {
        origin,
        host: new URL(origin).host,
        cookie,
        'cf-connecting-ip': '192.0.2.41',
        'content-type': 'application/json',
      },
      ...(method === 'POST' ? { body: '{"events":[]}' } : {}),
    })
  )
}

test('implicit HEAD reaches the same public probe through a decoded literal', async () => {
  const canonical = await request(health, 'GET')
  expect(canonical?.status).toBe(200)
  expect(await canonical?.json()).toMatchObject({ ok: true })

  const alias = health.replace('/h', '/%68') + '?probe=1&probe=2'
  const head = await request(alias, 'HEAD')
  expect(head?.status).toBe(200)
  expect(head?.body).toBeNull()
  expect(head?.headers.get('Content-Type')).toContain('application/json')
  expect(head?.headers.get('Cache-Control')).toContain('no-store')
})

test('an unsupported write reports the available method before validating any payload', async () => {
  const denied = await request(health.replace('/h', '/%68'), 'PUT')
  expect(denied?.status).toBe(405)
  expect(denied?.headers.get('Allow')).toBe('GET, HEAD')
  expect(denied?.headers.get('Set-Cookie')).toBeNull()
})

test.each(['//h', '/%2568', '/%2Fh'])('a distinct path with %s cannot alias the probe', async (segment) => {
  const miss = await request(health.replace('/h', segment), 'GET')
  expect(miss?.status).toBe(404)
  expect(miss?.headers.has('Allow')).toBe(false)
})

test('a stale tab cannot submit a batch after refusal and withdrawal can be retried without identifiers', async () => {
  for (const cookie of ['consent=no', 'consent=yes; consent=no', 'consent=no; consent=yes']) {
    const refused = await request('/api/visits', 'POST', cookie)
    expect(refused?.status).toBe(403)
    expect(refused?.headers.get('Set-Cookie')).toBeNull()
  }

  // The same malformed batch reaches validation only after an unambiguous opt-in.
  const invalid = await request('/api/visits', 'POST', 'consent=yes')
  expect(invalid?.status).toBe(400)
  expect(invalid?.headers.get('Set-Cookie')).toBeNull()

  for (const cookie of ['consent=no', '']) {
    const forgotten = await request('/api/visits', 'DELETE', cookie)
    expect(forgotten?.status).toBe(204)
    const expired = forgotten?.headers.getSetCookie() ?? []
    expect(expired.map((line) => line.split('=')[0]).sort()).toEqual(codes)

    for (const line of expired) {
      expect(line).toContain('Max-Age=0')
      expect(line).toContain('HttpOnly')
      expect(line.split('; ')).toContain('Path=' + cookiePath)
    }
  }
})
