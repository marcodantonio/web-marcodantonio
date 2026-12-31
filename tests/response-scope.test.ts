import { expect, it } from 'vitest'
import { RequestView } from '../worker/lib/request-view'
import { ResponseScope } from '../worker/lib/response-scope'

it('retains middleware headers and keeps a replacement cookie over the previous generation', () => {
  const request = new Request('https://example.test/api/status')
  const scope = new ResponseScope(new RequestView(request), {})
  scope.header('X-Guard', 'checked')
  scope.header('Set-Cookie', 'session=old; Path=/; HttpOnly', { append: true })
  scope.header('Set-Cookie', 'session=other; Path=/nested; HttpOnly', { append: true })
  scope.res = new Response('body', { headers: { 'Content-Type': 'text/plain', 'Content-Length': '4' } })
  scope.res = new Response(null, { status: 204, headers: { 'Set-Cookie': 'session=; Path=/; HttpOnly; Max-Age=0' } })
  expect(scope.res.headers.getSetCookie()).toEqual([
    'session=; Path=/; HttpOnly; Max-Age=0',
    'session=other; Path=/nested; HttpOnly',
  ])
  expect(scope.res.headers.get('X-Guard')).toBe('checked')
  expect(scope.res.headers.has('content-type')).toBe(false)
  expect(scope.res.headers.has('content-length')).toBe(false)
})

it('allows response headers to be changed even on an immutable redirect', () => {
  const scope = new ResponseScope(new RequestView(new Request('https://example.test')), {})
  scope.res = Response.redirect('https://example.test/login')
  scope.header('Cache-Control', 'no-store')
  expect(scope.res.status).toBe(302)
  expect(scope.res.headers.get('Cache-Control')).toBe('no-store')
})

it('keeps an upgrade response, merges header options and refuses a value outside JSON', () => {
  const scope = new ResponseScope(new RequestView(new Request('https://example.test')), {})
  expect(scope.hasHeader('X-Item')).toBe(false)
  const response = scope.json({ ok: true }, { status: 201, headers: { 'X-Item': '1' } }, { 'X-Other': '2' })
  expect(response.status).toBe(201)
  expect(response.headers.get('X-Other')).toBe('2')
  expect(scope.hasHeader('X-Item')).toBe(true)
  expect(() => scope.json(undefined)).toThrow('Expected a JSON value')
  expect(scope.text('moved', { headers: { 'X-Item': '3' } }).status).toBe(200)
  expect(scope.redirect('/login').status).toBe(302)
  expect(scope.redirect('/login', 303).headers.get('Location')).toBe('/login')
  // Outside the Worker runtime a Response cannot be built with status 101.
  const upgrade = Object.defineProperty(new Response(null), 'status', { value: 101 })
  scope.res = upgrade
  expect(scope.res).toBe(upgrade)
  expect(() => scope.executionCtx).toThrow('No Worker execution context is available')
})
