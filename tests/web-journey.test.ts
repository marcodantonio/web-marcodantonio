import { expect, onTestFinished, test, vi } from 'vitest'
import { cookieName, isSecureUrl } from '../src/lib/cookie-name'
import { dispatch, origin, page } from './web-journey.fixture'

const health = '/api/health'
const secure = isSecureUrl(origin)
const cookies = { visitor: cookieName('visitor', secure), visit: cookieName('visit', secure) }
const [knownVisitor, knownVisit] = ['3f0c9a52-6d1e-4b7a-9c58-2e4f6a8b0c1d', '7b1d2c3e-4f50-4a61-8b72-9c83ad94be05']

const batch = JSON.stringify({
  page,
  language: 'it',
  theme: 'dark',
  source: '',
  events: [{ kind: 'open', name: page }],
})

type Options = { body?: string; db?: D1Database; sender?: string }

function request(path: string, method: string, cookie = '', options: Options = {}) {
  const { body = '{"events":[]}', db, sender = origin } = options

  return dispatch(
    new Request(origin + path, {
      method,
      headers: {
        origin: sender,
        host: new URL(origin).host,
        cookie,
        'cf-connecting-ip': '192.0.2.41',
        'content-type': 'application/json',
      },
      ...(method === 'POST' ? { body } : {}),
    }),
    db
  )
}

/** Record the bound values. An offline store rejects each write. */
function store(offline = false) {
  const values: unknown[] = []
  const write = vi.fn(async () => {
    if (offline) throw new Error('D1 offline')
  })
  const statement = {
    bind(...params: unknown[]) {
      values.push(...params)

      return statement
    },
    run: write,
  }
  const queries: string[] = []
  const prepare = (query: string) => {
    queries.push(query)

    return statement
  }
  const db = { prepare, batch: write } as unknown as D1Database

  return { db, queries, values, write }
}

const pair = (name: string, value: string) => name + '=' + value
const cookieNames = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((line) => line.split('=')[0])
    .sort()
const bothCookies = Object.values(cookies).sort()

async function expectFailure(response: Response, status: number, code: string) {
  expect(response.status).toBe(status)
  expect(response.headers.get('Cache-Control')).toContain('no-store')
  expect(response.headers.has('Set-Cookie')).toBe(false)
  const { requestId = 'none', ...failure } = await response.json<Record<string, unknown>>()
  expect(requestId).toMatch(/\S/u)
  expect(failure).toStrictEqual({ code, message: expect.stringMatching(/\S/u) })
}

test('implicit HEAD reaches the same public probe through a decoded literal', async () => {
  const canonical = await request(health, 'GET')
  expect(canonical.status).toBe(200)
  expect(await canonical.json()).toMatchObject({ ok: true, timestamp: expect.stringMatching(/^\d{4}-.*Z$/u) })

  const alias = health.replace('/h', '/%68') + '?probe=1&probe=2'
  const head = await request(alias, 'HEAD')
  expect(head.status).toBe(200)
  expect(head.body).toBeNull()
  expect(head.headers.get('Content-Type')).toContain('application/json')
  expect(head.headers.get('Cache-Control')).toContain('no-store')
})

test('an unsupported write reports the available method before validating any payload', async () => {
  const denied = await request(health.replace('/h', '/%68'), 'PUT')
  expect(denied.status).toBe(405)
  expect(denied.headers.get('Allow')).toBe('GET, HEAD')
  expect(denied.headers.get('Set-Cookie')).toBeNull()
})

test.each(['//h', '/%2568', '/%2Fh'])('a distinct path with %s cannot alias the probe', async (segment) => {
  const miss = await request(health.replace('/h', segment), 'GET')
  expect(miss.headers.has('Allow')).toBe(false)
  await expectFailure(miss, 404, 'not_found')
})

test('a stale tab cannot submit a batch after refusal and withdrawal can be retried without identifiers', async () => {
  for (const cookie of ['consent=no', 'consent=yes; consent=no', 'consent=no; consent=yes']) {
    const refused = await request('/api/visits', 'POST', cookie)
    await expectFailure(refused, 403, 'no_consent')
  }

  // The same malformed batch reaches validation only after an unambiguous opt-in.
  const invalid = await request('/api/visits', 'POST', 'consent=yes')
  await expectFailure(invalid, 400, 'validation_error')

  for (const cookie of ['consent=no', '']) {
    const forgotten = await request('/api/visits', 'DELETE', cookie)
    expect(forgotten.status).toBe(204)
    const expired = forgotten.headers.getSetCookie()
    expect(cookieNames(forgotten)).toEqual(expect.arrayContaining(bothCookies))

    for (const line of expired) {
      expect(line).toContain('Max-Age=0')
      expect(line).toContain('HttpOnly')
      expect(line).toMatch(/; Path=\/(?:api\/visits)?;/u)
    }
  }
})

test.each(['POST', 'DELETE'])('%s from another origin is refused before consent and storage', async (method) => {
  const { db, queries } = store()
  const response = await request('/api/visits', method, 'consent=no', { db, sender: 'https://other.example' })
  await expectFailure(response, 403, 'wrong_origin')
  // A site can audit the refusal, but it never touches the visits.
  expect(queries.filter((query) => query.includes('visit'))).toEqual([])
})

test('a first batch creates both identifiers and a later one keeps the first end date of the visitor', async () => {
  const { db, values, write } = store()
  const first = await request('/api/visits', 'POST', 'consent=yes', { body: batch, db })
  expect(first.status).toBe(204)
  expect(first.body).toBeNull()
  expect(cookieNames(first)).toEqual(bothCookies)
  const issued = first.headers.getSetCookie().map((line) => line.split(';')[0]!)

  for (const line of issued) {
    expect(values).toContain(line.slice(line.indexOf('=') + 1))
  }

  const again = await request('/api/visits', 'POST', ['consent=yes', ...issued].join('; '), { body: batch, db })
  expect(again.status).toBe(204)
  expect(cookieNames(again)).toEqual([cookies.visit])
  expect(again.headers.getSetCookie()[0]).toContain(issued.find((line) => line.startsWith(cookies.visit + '=')))
  expect(write).toHaveBeenCalledTimes(2)
})

test('the visitor identifier finds the rows to delete', async () => {
  const { db, values } = store()
  const response = await request('/api/visits', 'DELETE', pair(cookies.visitor, knownVisitor), { db })
  expect(response.status).toBe(204)
  expect(values).toEqual([knownVisitor])
})

test('an identifier that this server never issued is replaced and never reaches storage', async () => {
  const forged = 'forged-identifier'
  const [visitor, visit] = [knownVisitor, knownVisit]
  const invalidVisitor = [pair(cookies.visitor, forged), pair(cookies.visit, visit)]
  const { db, values, write } = store()

  // A visit counts only together with a valid visitor.
  for (const known of [invalidVisitor, [pair(cookies.visit, visit)]]) {
    const saved = await request('/api/visits', 'POST', ['consent=yes', ...known].join('; '), { body: batch, db })
    expect(saved.status).toBe(204)
    expect(cookieNames(saved)).toEqual(bothCookies)
  }

  expect(values).not.toContain(visit)
  const known = ['consent=yes', pair(cookies.visitor, visitor), pair(cookies.visit, forged)].join('; ')
  const saved = await request('/api/visits', 'POST', known, { body: batch, db })
  expect(cookieNames(saved)).toEqual([cookies.visit])
  expect(values).toContain(visitor)
  expect(values).not.toContain(forged)
  write.mockClear()

  const removed = await request('/api/visits', 'DELETE', pair(cookies.visitor, forged), { db })
  expect(removed.status).toBe(204)
  expect(cookieNames(removed)).toEqual(expect.arrayContaining(bothCookies))
  expect(write).not.toHaveBeenCalled()
})

test('an oversized batch and malformed JSON have different answers', async () => {
  const { db, write } = store()
  const body = JSON.stringify({ filler: 'x'.repeat(32 * 1024) })
  await expectFailure(await request('/api/visits', 'POST', 'consent=yes', { body, db }), 413, 'payload_too_large')
  expect(write).not.toHaveBeenCalled()
  await expectFailure(await request('/api/visits', 'POST', 'consent=yes', { body: '{', db }), 400, 'validation_error')
})

test('an offline store keeps the identifiers so that the same request can be sent again', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  onTestFinished(() => log.mockRestore())
  const { db } = store(true)
  const known = 'consent=yes; ' + pair(cookies.visitor, knownVisitor)

  for (const method of ['POST', 'DELETE']) {
    const response = await request('/api/visits', method, known, { body: batch, db })
    await expectFailure(response, 503, 'service_unavailable')
  }

  const failures = log.mock.calls.filter((call) => JSON.stringify(call).includes('visits: '))
  expect(failures).toHaveLength(2)
  expect(JSON.stringify(log.mock.calls)).not.toContain(knownVisitor)
})
