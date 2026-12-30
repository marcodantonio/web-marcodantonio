import { expect, test } from 'vitest'
import { mergeResponseHeaders, httpFailure, finishWorkerResponse } from '../worker/lib/http-adapters'

test('keeps transport status outside the public error', () => {
  expect(httpFailure(429, 'limit')).toStrictEqual({
    status: 429,
    body: { code: 'limit', message: 'Too many requests.' },
  })
  expect(httpFailure(400, 'bad', 'Invalid', undefined, null)).toStrictEqual({
    status: 400,
    body: {
      code: 'bad',
      message: 'Invalid',
      details: null,
    },
  })
  expect(httpFailure(403, 'denied', 'Denied', 'req', {})).toStrictEqual({
    status: 403,
    body: { message: 'Denied', code: 'denied', requestId: 'req', details: {} },
  })
  expect(httpFailure(422, 'invalid', 'Invalid', undefined, { field: 'name' }).body.details).toEqual({ field: 'name' })
})

test('uses a public fallback for an unmapped status without changing the application code', () => {
  expect(httpFailure(418, 'custom')).toStrictEqual({
    status: 418,
    body: { code: 'custom', message: 'Request failed.' },
  })
})

test('early Worker failures preserve retry metadata without caching error pages or returning HEAD bodies', () => {
  const request = new Request('https://example.test/api/resource', { method: 'HEAD' })
  const limited = new Response('limited', {
    status: 429,
    headers: { 'Retry-After': '60', 'Cache-Control': 'public', 'CDN-Cache-Control': 'max-age=90' },
  })
  const result = finishWorkerResponse(request, limited)
  expect(result.status).toBe(429)
  expect(result.body).toBeNull()
  expect(result.headers.get('Retry-After')).toBe('60')
  expect(result.headers.get('Cache-Control')).toBe('no-store')
  expect(result.headers.has('CDN-Cache-Control')).toBe(false)
})

test('header overlays replace a cookie only in its own scope and preserve independent credentials', () => {
  const target = new Headers({ 'Set-Cookie': 'id=old; Path=/; HttpOnly' })
  target.append('set-cookie', 'id=admin; Path=/admin')
  target.append('set-cookie', 'id=domain; Domain=example.test; Path=/')
  target.append('set-cookie', 'id=partition; Secure; Partitioned; Path=/')
  const update = new Headers({ 'Set-Cookie': 'id=; HttpOnly; path=/; Max-Age=0' })
  update.append('set-cookie', 'grant=ok; Expires=Wed, 21 Oct 2037 07:28:00 GMT')
  mergeResponseHeaders(target, update)
  mergeResponseHeaders(target, update)
  expect(target.getSetCookie()).toEqual([
    'id=; HttpOnly; path=/; Max-Age=0',
    'id=admin; Path=/admin',
    'id=domain; Domain=example.test; Path=/',
    'id=partition; Secure; Partitioned; Path=/',
    'grant=ok; Expires=Wed, 21 Oct 2037 07:28:00 GMT',
  ])
})

test('inherited middleware headers keep fresh response cookies and representation metadata', () => {
  const old = new Headers({
    'Set-Cookie': 'session=old; Path=/',
    'Content-Length': '7',
    'Content-Type': 'text/plain',
    'X-Request-Id': 'a',
  })
  old.append('set-cookie', 'auth=ok')
  const fresh = new Headers({ 'Set-Cookie': 'session=current; Path=/', 'Content-Type': 'application/json' })
  mergeResponseHeaders(fresh, old, 'inherit')
  expect(fresh.getSetCookie()).toEqual(['session=current; Path=/', 'auth=ok'])
  expect(fresh.get('Content-Type')).toBe('application/json')
  expect(fresh.has('Content-Length')).toBe(false)
  expect(fresh.get('X-Request-Id')).toBe('a')
})
