import { visitContext } from '../worker/modules/visit-context'
import * as health from '../worker/lib/health'
import { afterEach, expect, test, vi } from 'vitest'
import { answer } from '../worker/api'
import { anonymousRead, shareableHeaders, varyByCredentials } from '../worker/lib/cache-public'
import { preventStorage } from '../worker/lib/cache-policy'

vi.mock('../worker/modules/crowd', () => ({ Crowd: class {}, joinCrowd: vi.fn() }))

const origin = 'https://marcodantonio.it'

function setup() {
  const match = vi.fn<Cache['match']>().mockResolvedValue(undefined)
  const put = vi.fn<Cache['put']>().mockResolvedValue(undefined)
  const upstream = vi.fn(async () => new Response('%PDF'))
  const limit = vi.fn<RateLimit['limit']>().mockResolvedValue({ success: true })
  const env: Pick<Env, 'PUBLIC_RATE_LIMIT'> = { PUBLIC_RATE_LIMIT: { limit } }
  const pending: Promise<unknown>[] = []
  vi.stubGlobal('caches', { default: { match, put, delete: vi.fn().mockResolvedValue(true) } })
  vi.stubGlobal('fetch', upstream)
  const get = (path: string, init?: RequestInit) =>
    answer(new Request(origin + path, init), env as Env, { waitUntil: (promise) => pending.push(promise) })

  return { match, put, upstream, limit, get, pending }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

test('anonymous CV hits still pay quota and never refresh their own lifetime', async () => {
  const { match, put, upstream, limit, get, pending } = setup()
  const fresh = await get('/cv/en')
  expect(await fresh?.text()).toBe('%PDF')
  await Promise.all(pending)
  expect(put).toHaveBeenCalledTimes(1)
  const stored = put.mock.calls[0]

  if (!stored) {
    throw new Error('Missing cache write')
  }

  const [key, copy] = stored

  if (!(key instanceof Request)) {
    throw new Error('Expected an isolated cache request')
  }

  expect(new URL(key.url).searchParams.get('cv-cache')).toBe('v2')
  expect(key.headers.has('cookie')).toBe(false)
  expect(key.headers.has('authorization')).toBe(false)
  expect(copy.headers.has('Set-Cookie')).toBe(false)
  match.mockResolvedValueOnce(copy)
  const hit = await get('/cv/en')
  expect(await hit?.text()).toBe('%PDF')
  expect(hit?.headers.get('X-Content-Type-Options')).toBe('nosniff')
  expect(upstream).toHaveBeenCalledTimes(1)
  expect(put).toHaveBeenCalledTimes(1)
  expect(limit).toHaveBeenCalledTimes(2)
  limit.mockResolvedValueOnce({ success: false })
  expect((await get('/cv/en'))?.status).toBe(429)
  expect(match).toHaveBeenCalledTimes(2)
  await get('/cv/it')
  const italian = match.mock.calls[2]?.[0]
  expect(italian instanceof Request && italian.url !== key.url).toBe(true)
})

test('cookies, bearer tokens, ranges, HEAD and queries cannot access the edge copy', async () => {
  const { match, put, get } = setup()

  for (const name of ['Cookie', 'Authorization', 'Range', 'If-None-Match', 'Cache-Control']) {
    const reply = await get('/cv/it', { headers: { [name]: 'private' } })
    expect(reply?.headers.get('Cache-Control')).toBe('no-store')
  }

  expect((await get('/cv/en?source=private'))?.headers.get('Cache-Control')).toBe('no-store')
  expect((await get('/cv/it', { method: 'HEAD' }))?.body).toBeNull()
  expect((await get('/api/contact'))?.headers.get('Cache-Control')).toBe('no-store')
  expect((await get('/', { headers: { 'Accept-Language': 'en' } }))?.headers.get('Cache-Control')).toBe(
    'private, no-store'
  )
  expect(match).not.toHaveBeenCalled()
  expect(put).not.toHaveBeenCalled()
})

test('a poisoned hit, a failed cache or a redirected download cannot replace a fresh public document', async () => {
  const { match, put, upstream, get, pending } = setup()
  match.mockResolvedValueOnce(
    new Response('private', {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="Marco-DAntonio-CV-en.pdf"',
        'Cache-Control': 'public, max-age=60',
        'Set-Cookie': 'session=x',
      },
    })
  )
  put.mockRejectedValueOnce(new Error('cache full'))
  const fresh = await get('/cv/en')
  expect(await fresh?.text()).toBe('%PDF')
  expect(fresh?.headers.has('Set-Cookie')).toBe(false)
  await Promise.all(pending)
  expect(put.mock.calls[0]?.[1].bodyUsed).toBe(true)
  match.mockRejectedValueOnce(new Error('cache offline'))
  upstream.mockResolvedValueOnce(new Response(null, { status: 404 }))
  const fallback = await get('/cv/it')
  expect(fallback?.status).toBe(302)
  expect(fallback?.headers.get('Cache-Control')).toBe('no-store')
  expect(put).toHaveBeenCalledTimes(1)
})

test('private field directives and surrogate metadata cannot leave a reusable response', () => {
  const headers = new Headers({
    'Cache-Control': 'private="Set-Cookie", max-age=60',
    'Surrogate-Key': 'account',
    'Surrogate-Control': 'max-age=300',
    'Set-Cookie': 'sid=; Max-Age=0',
    'Retry-After': '60',
  })
  preventStorage(headers)
  preventStorage(headers)
  expect(headers.get('Cache-Control')).toBe('private, no-store')
  expect(headers.has('Surrogate-Key')).toBe(false)
  expect(headers.has('Surrogate-Control')).toBe(false)
  expect(headers.get('Set-Cookie')).toBe('sid=; Max-Age=0')
  expect(headers.get('Retry-After')).toBe('60')
})

test('an ambiguous edge lifetime cannot replace a fresh CV', async () => {
  const { match, get, pending } = setup()
  match.mockResolvedValueOnce(
    new Response('stale', {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="Marco-DAntonio-CV-en.pdf"',
        'Cache-Control': 'public, max-age=60, max-age=3600',
      },
    })
  )
  const reply = await get('/cv/en')
  expect(await reply?.text()).toBe('%PDF')
  expect(reply?.headers.get('Vary')).toBe('Cookie, Authorization')
  await Promise.all(pending)
})

test('private responses discard the age of an upstream cache entry without losing validators', () => {
  const headers = new Headers({ Age: '120', ETag: '"revision"', 'Cache-Control': 'public, max-age=600' })
  preventStorage(headers)
  expect(headers.has('Age')).toBe(false)
  expect(headers.get('ETag')).toBe('"revision"')
  expect(headers.get('Cache-Control')).toBe('no-store')
})

test('an invalid cached document is evicted even if the origin is offline', async () => {
  const { match, get, upstream } = setup()
  const remove = vi.fn().mockResolvedValue(true)
  vi.stubGlobal('caches', { default: { match, delete: remove } })
  match.mockResolvedValueOnce(new Response('invalid'))
  upstream.mockResolvedValueOnce(new Response(null, { status: 503 }))
  expect((await get('/cv/en'))?.status).toBe(302)
  expect(remove).toHaveBeenCalledWith(match.mock.calls[0]?.[0])
})

test('private responses discard upstream cache keys while preserving retry metadata', () => {
  const headers = new Headers({ 'Cache-Status': 'edge; hit; key="account/42"', 'Retry-After': '30' })
  preventStorage(headers)
  expect(headers.has('Cache-Status')).toBe(false)
  expect(headers.get('Retry-After')).toBe('30')
})

test('a partial upstream CV cannot become a full cached download', async () => {
  const { upstream, get, put, pending } = setup()

  for (const status of [206, 200]) {
    upstream.mockResolvedValueOnce(new Response('part', { status, headers: { 'Content-Range': 'bytes 0-3/500' } }))
    const reply = await get('/cv/en')
    expect(reply?.status).toBe(302)
    expect(reply?.headers.get('Cache-Control')).toBe('no-store')
  }

  await Promise.all(pending)
  expect(put).not.toHaveBeenCalled()
})

test('an anonymous request can still opt out of caching', () => {
  const request = new Request(origin, { headers: { 'Cache-Control': 'max-age=0, No-Store' } })
  expect(anonymousRead(request)).toBe(false)
  expect(anonymousRead(new Request(origin))).toBe(true)
})

test('private responses discard Cloudflare cache diagnostics along with upstream cache status', () => {
  const headers = new Headers({ 'CF-Cache-Status': 'HIT', 'Cache-Status': 'edge; hit', ETag: '"v1"' })
  preventStorage(headers)
  expect(headers.has('CF-Cache-Status')).toBe(false)
  expect(headers.has('Cache-Status')).toBe(false)
  expect(headers.get('ETag')).toBe('"v1"')
})

test('Cloudflare Access service credentials and identity headers bypass public storage', () => {
  for (const name of ['CF-Access-Client-Id', 'CF-Access-Client-Secret', 'CF-Access-Authenticated-User-Email']) {
    expect(anonymousRead(new Request('https://site.test/', { headers: { [name]: 'present' } }))).toBe(false)
  }
})

test('HEAD shares only anonymous representations and credentials vary once', () => {
  expect(anonymousRead(new Request(origin, { method: 'HEAD' }))).toBe(true)
  expect(anonymousRead(new Request(origin, { method: 'POST' }))).toBe(false)

  for (const vary of ['Accept-Encoding', 'Cookie, Authorization', 'Accept-Encoding, Cookie, Authorization']) {
    const headers = new Headers({ Vary: vary })
    expect(shareableHeaders(headers)).toBe(true)
    varyByCredentials(headers)
    varyByCredentials(headers)
    expect(headers.get('Vary')).toBe(
      vary.startsWith('Accept') ? 'Accept-Encoding, Cookie, Authorization' : 'Cookie, Authorization'
    )
  }

  expect(shareableHeaders(new Headers({ Vary: 'Origin' }))).toBe(false)
})

test('coarse dimensions normalize preclassified visits and reject unknown device labels', () => {
  const at = Date.UTC(2026, 11, 28)
  expect(visitContext({ country: 'IT', device: 'tablet' }, at)).toMatchObject({ at, country: 'IT', device: 'tablet' })
  expect(visitContext({ country: 'IT', device: 'console' }, at).device).toBe('other')
  expect(visitContext(new Headers(), at).at).toBe(at)
})

test('cache failure after consuming a clone leaves the response readable', async () => {
  const { get, put, pending } = setup()
  put.mockImplementationOnce(async (_key, copy) => {
    await copy.text()
    throw new Error('storage unavailable')
  })
  const response = await get('/cv/en')
  await Promise.all(pending)
  expect(put).toHaveBeenCalledOnce()
  expect(await response?.text()).toBe('%PDF')
})

test('a failed upstream cancellation still falls back to the bundled CV', async () => {
  const { get, upstream } = setup()
  const cancel = vi.fn().mockRejectedValue(new Error('closed'))
  upstream.mockResolvedValueOnce(new Response(new ReadableStream({ cancel }), { status: 503 }))
  expect((await get('/cv/en'))?.status).toBe(302)
  expect(cancel).toHaveBeenCalledOnce()
})

test('health and document failures reach the caller unmodified', async () => {
  const { get, upstream } = setup()
  const failure = new Error('unavailable')
  const check = vi.spyOn(health, 'healthCheck').mockImplementationOnce(() => {
    throw failure
  })

  try {
    await expect(get('/api/health')).rejects.toBe(failure)
  } finally {
    check.mockRestore()
  }

  upstream.mockImplementationOnce(() => {
    throw failure
  })
  await expect(get('/cv/it')).rejects.toBe(failure)
})

test('failed cleanup of a stale hit and a refused copy cannot interrupt a fresh download', async () => {
  const { get, match, put, pending } = setup()
  const cancelHit = vi.fn().mockRejectedValue(new Error('stale stream closed'))
  const cancelCopy = vi.fn().mockRejectedValue(new Error('copy closed'))
  match.mockResolvedValueOnce(new Response(new ReadableStream({ cancel: cancelHit })))
  put.mockImplementationOnce(async (_key, copy) => {
    vi.spyOn(copy.body!, 'cancel').mockImplementation(cancelCopy)
    throw new Error('cache refused the copy')
  })

  const response = await get('/cv/en')
  await Promise.all(pending)
  expect(cancelHit).toHaveBeenCalledOnce()
  expect(cancelCopy).toHaveBeenCalledOnce()
  expect(await response?.text()).toBe('%PDF')
})

test('private responses discard upstream cache keys while retaining validators', () => {
  const headers = new Headers({ 'Cache-Key': '/profile?id=42', 'X-Cache-Key': 'tenant/42', ETag: '"v1"' })
  preventStorage(headers)
  expect(headers.has('Cache-Key')).toBe(false)
  expect(headers.has('X-Cache-Key')).toBe(false)
  expect(headers.get('ETag')).toBe('"v1"')
})

test('shared caches cannot replay authentication metadata or browser state changes', () => {
  for (const name of ['Authentication-Info', 'Proxy-Authentication-Info', 'Proxy-Authenticate', 'Clear-Site-Data']) {
    const headers = new Headers({ 'Cache-Control': 'public, max-age=60', [name]: 'present' })
    expect(shareableHeaders(headers)).toBe(false)
    preventStorage(headers)
    expect(headers.get(name)).toBe('present')
  }
})
