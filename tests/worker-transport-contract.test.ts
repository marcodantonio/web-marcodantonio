import { matchesLocalChallenge } from '../worker/lib/turnstile-verification'
import { RouterAdapter } from '../worker/lib/native-router-core'
import { hasText } from '../src/lib/input-validation'
import { sitemapLanguages } from '../src/lib/sitemap'
import { expect, test, vi } from 'vitest'
import { readBoundedBytes } from '../worker/lib/bounded-response'
import {
  allowPublicCache,
  publicResponse,
  anonymousRead,
  shareableHeaders,
  varyByCredentials,
} from '../worker/lib/cache-public'
import {
  updateResponseHeader,
  mergeResponseHeaders,
  redirectLocation,
  responseText,
  finishWorkerResponse,
} from '../worker/lib/http-adapters'
import { RequestScope, RequestView } from '../worker/lib/request-view'
import { readChallengeResponse } from '../worker/lib/turnstile-response'
import { structuredLog } from '../worker/lib/safe-log'
import { contextualLimit, limitFailure } from '../worker/lib/rate-limit-http'
import { RouteRegistry } from '../worker/lib/route-registration'

const base = 'https://example.test'
test('applies limits both before reading and while streaming, preserving the original read error', async () => {
  const options = { maxBytes: 2, errorCode: 'size' }
  for (const length of ['3', '-1', 'unknown', '1']) {
    const value = new Response('abc', { headers: { 'Content-Length': length } })
    await expect(readBoundedBytes(value, options)).rejects.toMatchObject({ code: 'size' })
    expect(value.body?.locked).toBe(false)
  }
  expect(await readBoundedBytes(new Response(null), options)).toHaveLength(0)
  const broken = new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.error(new Error('interrupted'))
      },
    })
  )
  await expect(readBoundedBytes(broken, options)).rejects.toThrow('interrupted')
})
test('rejects invalid proof envelopes before evaluating the action', async () => {
  for (const data of [
    null,
    false,
    {},
    { success: 1 },
    { success: true, hostname: 2 },
    { success: true, action: 0 },
    { success: false, 'error-codes': false },
    { success: false, 'error-codes': [0] },
  ]) {
    await expect(readChallengeResponse(Response.json(data), 'example.test', 'login', false)).rejects.toThrow(
      'Malformed'
    )
  }
  await expect(
    readChallengeResponse(Response.json({ success: false, 'error-codes': ['invalid'] }), 'example.test', 'login', false)
  ).resolves.toBe('invalid')
})
test('only caches public, anonymous, unambiguous representations', () => {
  const read = new Request(base)
  expect(anonymousRead(new Request(base, { method: 'HEAD' }))).toBe(true)
  expect(anonymousRead(new Request(base, { method: 'POST' }))).toBe(false)
  for (const headers of [new Headers({ 'Cache-Control': 'max-age=120, no-store' }), new Headers({ cookie: 'x' })])
    expect(anonymousRead(new Request(base, { headers }))).toBe(false)
  for (const directive of ['public', 'private', 'public,max-age=0,max-age=1', 'public,max-age=1,private']) {
    expect(publicResponse(new Response(null, { headers: { 'Cache-Control': directive } }))).toBe(false)
  }
  expect(publicResponse(new Response(null, { status: 404 }))).toBe(false)
  expect(publicResponse(new Response(null))).toBeFalsy()
  for (const vary of ['accept-encoding', 'cookie, authorization', 'accept-encoding, cookie, authorization', '']) {
    const headers = new Headers({ 'Cache-Control': 'public, max-age=30' })
    if (vary) headers.set('vary', vary)
    expect(shareableHeaders(headers)).toBe(true)
    varyByCredentials(headers)
    expect(
      headers
        .get('vary')
        ?.toLowerCase()
        .match(/cookie/gu)
    ).toHaveLength(1)
  }
  expect(shareableHeaders(new Headers({ vary: '*' }))).toBe(false)
  expect(shareableHeaders(new Headers({ 'set-cookie': 'a=b' }))).toBe(false)
  const response = new Response(null, { headers: { 'Cache-Control': 'public,max-age=1' } })
  expect(allowPublicCache(read, response, true)).toBe(true)
  expect(allowPublicCache(read, response, false)).toBe(false)
  expect(response.headers.get('cache-control')).toBe('no-store')
})
test('retains the request bytes, raw captures and repeated query values through guard rewrites', async () => {
  const view = new RequestView(
    new Request(base + '/%61pi/%61?a=1&a=2&=ignored', { method: 'POST', body: new URLSearchParams({ x: '42' }) })
  )
  const scope = new RequestScope(view, {})
  expect(scope.get('requestId')).toBeUndefined()
  scope.set('requestId', 'req')
  expect(scope.get('requestId')).toBe('req')
  expect(view.url).toBe(view.raw.url)
  view.routePath = '/api/:key'
  expect(view.url).toBe(base + '/api/%61?a=1&a=2&=ignored')
  expect(view.method).toBe('POST')
  expect(view.header()['content-type']).toContain('urlencoded')
  expect(view.header('absent')).toBeUndefined()
  expect(view.query('')).toBeUndefined()
  expect(view.query('absent')).toBeUndefined()
  expect(view.queries('a')).toEqual(['1', '2'])
  expect(view.queries('b')).toBeUndefined()
  expect(view.queries('')).toBeUndefined()
  expect(view.queries()).toEqual({ a: ['1', '2'] })
  expect((await view.formData()).get('x')).toBe('42')
  expect(await (await view.blob()).text()).toBe('x=42')
  view.raw = new Request(base)
  expect(view.url).toBe(base + '/')
  expect((await view.blob()).type).toBe('')
})
test('respects cookie scopes, bodyless statuses, redirects and upgrades', () => {
  const h = new Headers({ 'Set-Cookie': 'malformed' })
  updateResponseHeader(h, 'x', 'one')
  updateResponseHeader(h, 'x', 'two', true)
  expect(h.get('x')).toBe('one, two')
  updateResponseHeader(h, 'x', undefined)
  expect(h.has('x')).toBe(false)
  mergeResponseHeaders(h, h)
  mergeResponseHeaders(h, new Headers({ 'Set-Cookie': 'a=b; Domain=.example.test; Path=/; Partitioned' }))
  expect(h.getSetCookie()).toHaveLength(2)
  for (const status of [204, 205, 304]) expect(responseText('', status)).toBeNull()
  expect(responseText('', 200)).toBe('')
  expect(responseText('ok', 200)).toBe('ok')
  expect(redirectLocation('/test')).toBe('/test')
  expect(redirectLocation('/中')).toBe(encodeURI('/中'))
  const upgrade = Object.defineProperty(new Response(null), 'status', { value: 101 })
  expect(finishWorkerResponse(new Request(base), upgrade)).toBe(upgrade)
})
test('distinguishes an exhausted quota from an unavailable binding', async () => {
  const context = { header: vi.fn(), json: (body: unknown, status: number) => Response.json(body, { status }) }
  const check = contextualLimit(() => 'req')
  const unavailable = await check(
    {
      limit: async () => {
        throw new Error('offline')
      },
    },
    'test',
    context
  )
  expect(unavailable?.status).toBe(503)
  expect(limitFailure(5).headers.get('Retry-After')).toBe('5')
})
test('rejects inconsistent guard registrations and competing captures', () => {
  const registry = new RouteRegistry<{ middleware: boolean }>()
  const route = { middleware: false }
  expect(() => registry.chain('get', '/', [], '/')).toThrow('Invalid route chain')
  expect(() => registry.chain('get', '/', [route, { middleware: true }])).toThrow('Invalid route chain')
  registry.add('get', '/:id', route)
  expect(() => registry.add('GET', '/:slug', route)).toThrow('Duplicate route')
})
test('records an operational failure in the structured error channel', () => {
  const sink = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  try {
    structuredLog('error', 'request', {}, 'failed')
    expect(sink).toHaveBeenCalledOnce()
  } finally {
    sink.mockRestore()
  }
})

test('keeps error handling scoped even if the terminal handler fails without a match', async () => {
  const router = new RouterAdapter<{ middleware: boolean }>()
  const resolved = router.resolver()(new RequestView(new Request(base + '/missing')))
  const end = () => {
    throw new Error('missing')
  }
  await expect(resolved.dispatch(end, end, end, (_, match) => (match ? 'matched' : 'terminal'))).resolves.toBe(
    'terminal'
  )
  await expect(resolved.dispatch(end, end, end)).rejects.toThrow('missing')
})
test('keeps only real alternate pages and rejects blank text', () => {
  expect(hasText(0)).toBe(false)
  expect(hasText('   ')).toBe(false)
  expect(hasText(' a ')).toBe(true)
  const alternates = { it: base + '/it', 'x-default': base + '/it' }
  expect(sitemapLanguages(alternates)).toEqual([{ loc: base + '/it', alternates }])
})

test('local challenges reject live actions and nonboolean success', () => {
  for (const result of [null, false, {}, { success: 1 }, { success: true, action: 'login' }]) {
    expect(matchesLocalChallenge(result)).toBe(false)
  }
  for (const result of [{ success: true }, { success: true, action: undefined }, { success: true, action: 'test' }]) {
    expect(matchesLocalChallenge(result)).toBe(true)
  }
})

test('finalization preserves the body on success and the allowed methods on rejection', async () => {
  const request = new Request(base)
  expect(await finishWorkerResponse(request, new Response('ok')).text()).toBe('ok')
  const response = finishWorkerResponse(request, new Response(null, { status: 405, headers: { Allow: 'GET' } }))
  expect(response.headers.get('allow')).toBe('GET')
})
