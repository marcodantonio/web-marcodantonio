import { expect, test } from 'vitest'
import { routePolicy, routeSource } from '../worker/lib/route-policy.ts'
import { registerRoute, registerTable } from '../worker/lib/route-registration.ts'
import {
  normalizeRouteInput,
  resolveRoute,
  routeAllow,
  routeSelector,
  routingPath,
} from '../worker/lib/route-selection'

const common = { method: 'ALL', segments: ['api', '*'], middleware: true }
const read = { method: 'GET', segments: ['api', ':item'] }
const head = { method: 'HEAD', segments: ['api', 'item'] }
const routes = [common, read, head]

test('explicit HEAD wins only for the matched path and keeps middleware in order', () => {
  expect(routes.filter(routeSelector(routes, 'HEAD', ['api', 'item'], 'implicit'))).toEqual([common, head])
  expect(routes.filter(routeSelector(routes, 'HEAD', ['api', 'other'], 'implicit'))).toEqual([common, read])
  expect(routes.filter(routeSelector(routes, 'HEAD', ['api', 'other'], 'explicit'))).toEqual([common])
})

test('method-free middleware and endpoints share the same segment matching', () => {
  const match = routeSelector(routes, 'GET', ['api', 'item'], 'explicit')
  expect([{ segments: ['admin'] }, { segments: ['api', '*'] }].filter(match)).toEqual([{ segments: ['api', '*'] }])
  expect(routes.filter(match)).toEqual([common, read])
})

const strict = { head: 'explicit', methodMismatch: 'not-found' } as const
const implicit = { head: 'implicit', methodMismatch: 'method-not-allowed' } as const
const guard = common
const ordered = { kind: 'ordered', routes: [guard, read, head], separators: 'preserve', literals: 'decoded' } as const
const exact = { kind: 'exact', routes: { '/api/item': { GET: 'read', HEAD: 'head', POST: 'write' } } } as const

function request(path: string, method = 'GET') {
  return new Request('https://router.test' + path, { method })
}

test('table registration roots paths, normalizes methods and rejects ambiguous registrations', () => {
  const table = registerTable({ 'api/item': { get: 'read', post: 'write' }, '/': { HEAD: 'probe' } })
  expect(table).toEqual({ '/api/item': { GET: 'read', POST: 'write' }, '/': { HEAD: 'probe' } })
  expect(() => registerTable({ '/item': { get: 1, GET: 2 } })).toThrow(/duplicate/iu)
  expect(() => registerTable({ '/item': { get: 1 }, item: { get: 2 } })).toThrow(/duplicate/iu)
})

test('registrations preserve mount boundaries, repeated separators and root patterns', () => {
  expect(registerRoute('get', '/', false, 'api')).toEqual({
    method: 'GET',
    path: '/api',
    segments: ['api'],
    middleware: false,
  })
  expect(registerRoute('post', 'items//:id', false, '/api/').segments).toEqual(['api', 'items', '', ':id'])
  expect(registerRoute('ALL', '*', true).path).toBe('/*')
  expect(registerRoute('GET', '/').segments).toEqual([''])
})

test.each(['first', 'ordered'] as const)('%s prefers concrete paths and verbs without dropping guards', (kind) => {
  const literal = registerRoute('get', '/api/item')
  const fallback = registerRoute('ALL', '/api/item')
  const wildcard = registerRoute('GET', '/api/*')
  const dynamic = registerRoute('GET', '/api/:id')
  const middleware = registerRoute('ALL', '/api/*', true)
  const routes = [middleware, wildcard, dynamic, fallback, literal]
  const source = { ...ordered, kind, routes }
  const result = resolveRoute(request('/%61pi/item', 'HEAD'), source, implicit)
  expect(result.chain.map(({ route }) => route)).toEqual([middleware, literal])
  expect(result.method).toBe('GET')
  expect(resolveRoute(request('/api/item', 'POST'), source, implicit).endpoint?.route).toBe(fallback)
  expect(resolveRoute(request('/api/other'), source, implicit).endpoint?.params?.get('id')).toBe('other')
  expect(resolveRoute(request('/api/other/details'), source, implicit).endpoint?.route).toBe(wildcard)
  const special = registerRoute('HEAD', '/api/item')
  expect(
    resolveRoute(request('/api/item', 'HEAD'), { ...source, routes: [...routes, special] }, implicit).endpoint?.route
  ).toBe(special)
  const reversed = { ...source, routes: [literal, dynamic, wildcard] }
  expect(resolveRoute(request('/api/item'), reversed, implicit).endpoint?.route).toBe(literal)
})

test('method-free guards never become endpoints and scoped guards follow the effective verb', () => {
  const global = { segments: ['*'] }
  const get = registerRoute('GET', '/api/*', true)
  const post = registerRoute('POST', '/api/*', true)
  const source = { ...ordered, routes: [global, get, post, read] }
  const result = resolveRoute(request('/api/one', 'HEAD'), source, implicit)
  expect(result.chain.map(({ route }) => route)).toEqual([global, get, read])
  expect(result.endpoint?.route).toBe(read)
  expect(resolveRoute(request('/unknown'), source, implicit).failure).toEqual({ status: 404 })
})

test('a completed mount takes precedence over its trailing wildcard in either order', () => {
  const root = registerRoute('GET', '/api')
  const tree = registerRoute('GET', '/api/*')

  for (const routes of [
    [tree, root],
    [root, tree],
  ]) {
    expect(resolveRoute(request('/api'), { ...ordered, routes }, implicit).endpoint?.route).toBe(root)
  }
})

test('a reserved literal cannot be written through a broad parameter or a page fallback', () => {
  const routes = [registerRoute('POST', '/api/:id'), registerRoute('GET', '*'), registerRoute('GET', '/api/me')]
  expect(resolveRoute(request('/api/me', 'POST'), { ...ordered, routes }, implicit).failure).toEqual({
    status: 405,
    allow: 'GET, HEAD',
  })
})

test.each(['first', 'ordered'] as const)('%s keeps GET when HEAD specializes a parameter', (kind) => {
  const write = registerRoute('POST', '/api/:item')
  const fallback = registerRoute('ALL', '/api/:item')

  for (const entries of [
    [guard, head, read, write, fallback],
    [guard, fallback, write, read, head],
  ]) {
    const source = { ...ordered, kind, routes: entries }
    const get = resolveRoute(request('/api/item'), source, implicit)
    expect(get.chain.map(({ route }) => route)).toEqual([guard, read])
    expect(get.endpoint?.params?.get('item')).toBe('item')
    expect(resolveRoute(request('/api/item', 'HEAD'), source, implicit).endpoint?.route).toBe(head)

    for (const method of ['POST', 'DELETE']) {
      expect(resolveRoute(request('/api/item', method), source, implicit).failure).toEqual({
        status: 405,
        allow: 'GET, HEAD',
      })
    }
  }
})

test('a HEAD-only endpoint does not expose a page fallback or skip a more specific write route', () => {
  const page = registerRoute('GET', '*')
  const write = registerRoute('POST', '/api/:item')
  const tree = registerRoute('GET', '/api/*')

  for (const entries of [[page, head], [tree, write, head], [head]]) {
    expect(resolveRoute(request('/api/item'), { ...ordered, routes: entries }, implicit).failure).toEqual({
      status: 405,
      allow: 'HEAD',
    })
  }
})

test('explicit HEAD is path specific and guards stay in registration order', () => {
  const special = resolveRoute(request('/%61pi/item?q=other', 'HEAD'), ordered, implicit)
  expect(special.method).toBe('HEAD')
  expect(special.chain.map((match) => match.route)).toEqual([guard, head])
  expect(special.endpoint?.route).toBe(head)
  expect(special.failure).toBeNull()

  const input = request('/%61pi/a%2Fb?q=one&%71=two+words', 'HEAD')
  const fallback = resolveRoute(input, ordered, implicit)
  expect(input.method).toBe('HEAD')
  expect(fallback.method).toBe('GET')
  expect(fallback.url.pathname).toBe('/%61pi/a%2Fb')
  expect(fallback.url.searchParams.getAll('q')).toEqual(['one', 'two words'])
  expect(fallback.endpoint?.params?.get('item')).toBe('a/b')
  expect(fallback.chain[0]?.params).toEqual(new Map())
})

test('first-match routing collapses separators without decoding literals or repeated escapes', () => {
  const source = {
    kind: 'first',
    routes: [guard, read, { ...read }, head],
    separators: 'collapse',
    literals: 'raw',
  } as const
  const result = resolveRoute(request('/api//%252F/'), source, strict)
  expect(result.chain).toHaveLength(2)
  expect(result.endpoint?.route).toBe(read)
  expect(result.endpoint?.params?.get('item')).toBe('%2F')
  expect(resolveRoute(request('/%61pi/item'), source, strict).failure).toEqual({ status: 404 })
  expect(resolveRoute(request('/api//item/'), ordered, implicit).failure).toEqual({ status: 404 })
  const miss = resolveRoute(request('/api/other', 'HEAD'), source, strict)
  expect(miss.failure).toEqual({ status: 404 })
  expect(miss.chain.map((match) => match.route)).toEqual([guard])
})

test('malformed captures stay local to their matched frame', () => {
  const result = resolveRoute(request('/%61pi/%FF'), ordered, implicit)
  expect(result.chain[0]?.params).toEqual(new Map())
  expect(result.endpoint?.params).toBeNull()
  expect(routingPath('/%61pi/%25/%252F/%2F/%FF')).toBe('/api/%25/%252F/%2F/%FF')
})

test('ordered routes preserve all matching handlers and compute Allow from endpoints only', () => {
  const source = { ...ordered, routes: [guard, read, read, head] }
  const input = request('/api/item', 'POST')
  expect(resolveRoute(input, source, implicit).failure).toEqual({ status: 405, allow: 'GET, HEAD' })
  expect(resolveRoute(input, source, strict).failure).toEqual({ status: 404 })
  expect(resolveRoute(request('/api/item'), source, strict).chain).toHaveLength(3)
  const fallback = { ...common, middleware: false }
  expect(resolveRoute(request('/api/item'), { ...ordered, routes: [fallback] }, strict).endpoint?.route).toBe(fallback)
})

test('exact routes distinguish a missing path from a method mismatch without leaking prototype methods', () => {
  const input = request('/api/item', 'HEAD')
  expect(resolveRoute(input, exact, implicit).endpoint?.route).toBe('head')
  expect(resolveRoute(input, exact, strict).method).toBe('HEAD')
  expect(resolveRoute(request('/api/item', 'DELETE'), exact, strict).failure).toEqual({ status: 404 })

  for (const method of ['DELETE', 'constructor', '__proto__']) {
    // Workerd rejects synthetic verbs before the resolver can check inherited keys.
    expect(resolveRoute({ url: input.url, method }, exact, implicit).failure).toEqual({
      status: 405,
      allow: 'GET, HEAD, POST',
    })
  }

  expect(resolveRoute(request('/%61pi/item'), exact, implicit).endpoint?.route).toBe('read')

  for (const path of ['/api/item/', '/api//item', '/api/%FF', '/api%2Fitem', '/api%5Citem', '/%2561pi/item']) {
    expect(resolveRoute(request(path), exact, implicit).failure).toEqual({ status: 404 })
  }
})

test('exact lookup respects the pre-match URL, prefers an own method and leaves the body unread', () => {
  const input = new Request('https://router.test/from', { method: 'POST', body: 'payload' })
  const url = new URL('/api/item?q=%2B', input.url)
  const source = { kind: 'exact', routes: { '/api/item': { GET: 'read', ALL: 'fallback' } } } as const
  const result = resolveRoute(input, source, strict, url)
  expect(result.url).toBe(url)
  expect(result.endpoint?.route).toBe('fallback')
  expect(result.endpoint?.params).toEqual(new Map())
  expect(input.bodyUsed).toBe(false)
  const fallback = resolveRoute(request('/api/item', 'HEAD'), source, implicit)
  expect(fallback.method).toBe('GET')
  expect(fallback.endpoint?.route).toBe('read')
  expect(resolveRoute(request('/api/item', 'HEAD'), source, strict).endpoint?.route).toBe('fallback')
})

test('site policy resolves HEAD and method misses without mutating the original request', () => {
  const source = { kind: 'exact', routes: { '/item': { GET: 'read' } } } as const
  const input = request('/item?q=%2F', 'HEAD')
  const result = resolveRoute(input, source, routePolicy)
  const mismatch = resolveRoute(request('/item', 'POST'), source, routePolicy)
  const expected = {
    explicit: { method: 'HEAD', endpoint: undefined, failure: { status: 404 } },
    implicit: { method: 'GET', endpoint: { route: 'read' }, failure: null },
  }

  const failures = { 'not-found': { status: 404 }, 'method-not-allowed': { status: 405, allow: 'GET, HEAD' } }

  expect(input.method).toBe('HEAD')
  expect(result.url.searchParams.get('q')).toBe('/')
  expect(result).toMatchObject(expected[routePolicy.head])
  expect(mismatch.failure).toEqual(failures[routePolicy.methodMismatch])
})

test('site registration keeps its literal encoding and separator boundaries', () => {
  const tables = {
    exact: { '/api/item': { GET: read } },
    first: [read],
    ordered: [read],
  }

  const source = { ...routeSource, routes: tables[routeSource.kind] }
  const paths = ['/api/item', '/%61pi/item', '/api//item/', '/api/a%2Fb']
  const expected = {
    exact: [true, true, false, false],
    first: [true, true, false, true],
    ordered: [true, true, false, true],
  }

  expect(paths.map((path) => Boolean(resolveRoute(request(path), source, routePolicy).endpoint))).toEqual(
    expected[routeSource.kind]
  )
})

test('a page fallback neither masks a known method mismatch nor advertises unknown paths', () => {
  const write = { method: 'POST', segments: ['api', 'items'] }
  const page = { method: 'GET', segments: ['*'] }
  const source = { ...ordered, routes: [guard, write, page] }
  const denied = resolveRoute(request('/api/items', 'HEAD'), source, implicit)
  expect(denied.failure).toEqual({ status: 405, allow: 'POST' })
  expect(denied.chain.map((match) => match.route)).toEqual([guard])
  expect(resolveRoute(request('/api/nope', 'POST'), source, implicit).failure).toEqual({ status: 404 })
  expect(resolveRoute(request('/page'), source, implicit).endpoint?.route).toBe(page)
})

test('local URL policies preserve absolute URLs, query bytes and existing requests', () => {
  const input = request('/api/item?q=%2F')
  expect(normalizeRouteInput(input, 'local')).toBe(input)
  expect(normalizeRouteInput(input.url, 'local')).toBe(input.url)
  expect(normalizeRouteInput(new URL(input.url), 'rooted')).toEqual(new URL(input.url))
  expect(normalizeRouteInput('api/item?q=%2F', 'local')).toBe('http://localhost/api/item?q=%2F')
  expect(normalizeRouteInput('/api/item?q=%2F', 'rooted')).toBe('http://localhost/api/item?q=%2F')
  expect(normalizeRouteInput('relative', 'rooted')).toBe('relative')
  expect(normalizeRouteInput('//api/item', 'local')).toBe('http://localhost//api/item')
  expect(normalizeRouteInput('//api/item', 'rooted')).toBe('http://localhost//api/item')
  expect(routingPath('/%61pi/a%5Cb/%2F/%3F/%23/%25')).toBe('/api/a%5Cb/%2F/%3F/%23/%25')
})

test('Allow omits ALL and lists implicit and explicit HEAD only once', () => {
  expect(routeAllow(['GET', 'ALL', 'HEAD', 'POST', 'GET'], routePolicy)).toBe('GET, HEAD, POST')
  expect(routeAllow(['ALL', 'GET'], strict)).toBe('GET')
})
