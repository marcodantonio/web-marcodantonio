import { expect, test } from 'vitest'
import { finalizeResponse, flatError } from '../worker/lib/http-adapters'
import { isApiPath, routeParams, routeSegments } from '../worker/lib/route-path'

const request = (method: string) => new Request('https://example.test/api/items', { method })

test('matches only the literal API mount and its descendants under the selected slash policy', () => {
  expect(isApiPath('/api')).toBe(true)
  expect(isApiPath('/api', 'descendants')).toBe(false)
  expect(isApiPath('/api/', 'descendants')).toBe(true)
  expect(isApiPath('/api//items')).toBe(true)

  for (const other of ['/apiary', '//api/items', '/%61pi/items', '/api%2Fitems']) {
    expect(isApiPath(other)).toBe(false)
  }
})

test('distinguishes malformed captures from literal percent signs and encoded separators', () => {
  const pattern = routeSegments('/api/:id/:file')
  expect(routeParams(pattern, routeSegments('/api/a%2Fb/%252F'))).toEqual(
    new Map([
      ['id', 'a/b'],
      ['file', '%2F'],
    ])
  )
  expect(routeParams(pattern, routeSegments('/api/a/%E0%A4'))).toBeNull()
  const path = ['api', 'a', 'b']
  Object.defineProperty(path, 1, {
    get() {
      throw new Error('Unavailable segment')
    },
  })
  expect(() => routeParams(pattern, path)).toThrow('Unavailable segment')
})

test('keeps absent request metadata out of the flat error before serialization', () => {
  expect(flatError(400, 'invalid', 'Invalid').body).toStrictEqual({
    code: 'invalid',
    error: 'Invalid',
    message: 'Invalid',
  })
})

test('returns the original response when no transport changes are needed', async () => {
  const get = request('GET')
  const source = new Response('body', { status: 201 })
  expect(finalizeResponse(get, source)).toBe(source)
  const headers = new Headers(source.headers)
  headers.set('X-Request-Id', 'req')
  const result = finalizeResponse(get, source, headers)
  expect(source.headers.has('X-Request-Id')).toBe(false)
  expect(result.headers.get('X-Request-Id')).toBe('req')
  expect(result.status).toBe(201)
  expect(await result.text()).toBe('body')
})

test('discards the HEAD stream without losing status text, separate cookies or retry hints', async () => {
  const head = request('HEAD')
  const headers = new Headers({ 'Retry-After': '8' })
  headers.append('Set-Cookie', 'first=a; Path=/')
  headers.append('Set-Cookie', 'second=b; Path=/')
  const source = new Response('hidden', { status: 429, statusText: 'Limited', headers })
  const response = finalizeResponse(head, source)
  expect(response.status).toBe(429)
  expect(response.statusText).toBe('Limited')
  expect(response.headers.getSetCookie()).toEqual(['first=a; Path=/', 'second=b; Path=/'])
  expect(response.headers.get('Retry-After')).toBe('8')
  expect(response.body).toBeNull()
  expect(await response.text()).toBe('')
  expect(finalizeResponse(head, new Response(null, { status: 204 })).status).toBe(204)
})

test('a failed stream cancellation cannot replace a completed HEAD response', async () => {
  const head = request('HEAD')
  let canceled = false
  const body = new ReadableStream<Uint8Array>({
    cancel() {
      canceled = true

      return Promise.reject(new Error('Already closed'))
    },
  })
  const result = finalizeResponse(head, new Response(body, { status: 202 }))
  expect(result.status).toBe(202)
  expect(result.body).toBeNull()
  await Promise.resolve()
  expect(canceled).toBe(true)
})

test('a second HEAD finalization reuses a bodyless reply unless middleware supplies headers', () => {
  const head = request('HEAD')
  const reply = finalizeResponse(head, new Response('hidden', { status: 202 }))
  expect(finalizeResponse(head, reply)).toBe(reply)
  const updated = finalizeResponse(head, reply, new Headers({ 'Retry-After': '5' }))
  expect(updated.headers.get('Retry-After')).toBe('5')
  expect(updated.body).toBeNull()
  expect(reply.headers.has('Retry-After')).toBe(false)
})
