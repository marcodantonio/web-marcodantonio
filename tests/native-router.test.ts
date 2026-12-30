import { expect, test, vi } from 'vitest'
import { createRouter, type Handler } from '../worker/lib/native-router.ts'
import { routePolicy } from '../worker/lib/route-policy.ts'

const bindings = { site: 'one' }
type TestHandler = Handler<typeof bindings>
const request = (path: string, method = 'GET') => new Request('https://example.test' + path, { method })
const strict = { head: 'explicit', methodMismatch: 'not-found' } as const
const implicit = { head: 'implicit', methodMismatch: 'method-not-allowed' } as const

test('a guard 405 for an implicit HEAD uses the selected route without calling it', async () => {
  const get = vi.fn(() => new Response('unexpected'))
  const dispatch = createRouter<typeof bindings>(
    { '/item': { GET: get } },
    { ...implicit, beforeHandler: () => new Response('denied', { status: 405 }) }
  )
  const response = await dispatch(request('/item', 'HEAD'), bindings)
  expect(response?.status).toBe(405)
  expect(response?.headers.get('Allow')).toBe('GET, HEAD')
  expect(response?.headers.get('Cache-Control')).toBe('no-store')
  expect(response?.body).toBeNull()
  expect(get).not.toHaveBeenCalled()
})

test('dispatches the original Fetch request once with its bindings, query and unread body', async () => {
  const input = new Request('https://example.test/item?q=%2F&q=a+b', { method: 'POST', body: 'payload' })
  const output = new Response('created', { status: 201 })
  const post = vi.fn<TestHandler>(async (incoming, env, url) => {
    expect(incoming).toBe(input)
    expect(incoming.bodyUsed).toBe(false)
    expect(env).toBe(bindings)
    expect(url.searchParams.getAll('q')).toEqual(['/', 'a b'])
    expect(await incoming.text()).toBe('payload')

    return output
  })
  const dispatch = createRouter<typeof bindings>({ '/item': { POST: post } }, strict)
  expect(await dispatch(input, bindings)).toBe(output)
  expect(post).toHaveBeenCalledOnce()
})

test('matches own paths and methods only, decoding literals without folding separators', async () => {
  const handler = vi.fn(() => new Response(null, { status: 202 }))
  const inherited = vi.fn(() => new Response(null, { status: 403 }))
  const routes = { '/api/data': { GET: handler, POST: handler } }
  Object.setPrototypeOf(routes, { '/hidden': { GET: handler } })
  Object.setPrototypeOf(routes['/api/data'], { ALL: inherited, HEAD: inherited })
  const dispatch = createRouter<typeof bindings>(routes, implicit)

  for (const path of ['/hidden', '/api//data', '/api/data/', '/%2561pi/data', '/api%2Fdata', '/api/Data']) {
    expect(await dispatch(request(path), bindings)).toBeNull()
  }

  for (const method of ['PATCH', 'OPTIONS', 'constructor', 'toString', '__proto__']) {
    const response = await dispatch(request('/api/data', method), bindings)
    expect(response?.status).toBe(405)
    expect(response?.body).toBeNull()
    expect(response?.headers.get('Allow')).toBe('GET, HEAD, POST')
  }

  expect(handler).not.toHaveBeenCalled()
  expect((await dispatch(request('/%61pi/data', 'HEAD'), bindings))?.status).toBe(202)
  expect(inherited).not.toHaveBeenCalled()
})

test('delegating a page to the site skips dispatch, even if a route exists', async () => {
  const handler = vi.fn(() => new Response('unexpected'))
  const dispatch = createRouter<typeof bindings>({ '/': { GET: handler } }, { ...strict, beforeMatch: () => null })
  expect(await dispatch(request('/'), bindings)).toBeNull()
  expect(handler).not.toHaveBeenCalled()
})

test('table registrations use the same rooted paths and verbs as mounted routers', async () => {
  const dispatch = createRouter<typeof bindings>({ item: { get: () => new Response('ok') } })
  expect(await (await dispatch(request('/item'), bindings))?.text()).toBe('ok')
})

test('a 405 from ALL gains the concrete Allow list and retains the handler response', async () => {
  const dispatch = createRouter<typeof bindings>({
    '/item': {
      GET: () => new Response('item'),
      ALL: () => new Response('denied', { status: 405, headers: { 'X-Guard': 'checked' } }),
    },
  })
  const response = await dispatch(request('/item', 'DELETE'), bindings)
  expect(response?.status).toBe(405)
  expect(response?.headers.get('Allow')).toBe('GET, HEAD')
  expect(response?.headers.get('X-Guard')).toBe('checked')
  expect(await response?.text()).toBe('denied')
})

test('prefers explicit methods, then the selected HEAD policy, then an own ALL fallback', async () => {
  const selected = (value: string) => new Response(null, { headers: { 'X-Handler': value } })
  const get = () => selected('get')
  const routes = {
    '/plain': { GET: get },
    '/both': { GET: get, HEAD: () => selected('head') },
    '/mixed': { GET: get, ALL: (incoming: Request) => selected(incoming.method) },
  }

  const exact = createRouter<typeof bindings>(routes, strict)
  const fallback = createRouter<typeof bindings>(routes, implicit)
  expect(await exact(request('/plain', 'HEAD'), bindings)).toBeNull()
  expect(await exact(request('/plain', 'POST'), bindings)).toBeNull()
  expect((await exact(request('/mixed', 'HEAD'), bindings))?.headers.get('X-Handler')).toBe('HEAD')
  expect((await fallback(request('/mixed', 'HEAD'), bindings))?.headers.get('X-Handler')).toBe('get')

  for (const dispatch of [exact, fallback]) {
    expect((await dispatch(request('/both', 'HEAD'), bindings))?.headers.get('X-Handler')).toBe('head')
    expect((await dispatch(request('/mixed'), bindings))?.headers.get('X-Handler')).toBe('get')
    expect((await dispatch(request('/mixed', 'DELETE'), bindings))?.headers.get('X-Handler')).toBe('DELETE')
  }
})

test('keeps pre-match and matched quotas separate and passes the effective method without mutating HEAD', async () => {
  const handler = vi.fn(() => new Response('ok'))
  const beforeMatch = vi.fn((input: Request) =>
    input.headers.has('block') ? new Response(null, { status: 429 }) : undefined
  )
  const beforeHandler = vi.fn((input: Request, _env: typeof bindings, url: URL, method: string) => {
    expect(input.method).toBe('HEAD')
    expect(url.pathname).toBe('/page')
    expect(method).toBe('GET')

    return new Response(null, { status: 503 })
  })
  const dispatch = createRouter<typeof bindings>(
    { '/page': { GET: handler } },
    { ...implicit, beforeMatch, beforeHandler }
  )
  const blocked = new Request('https://example.test/missing', { headers: { block: 'yes' } })
  expect((await dispatch(blocked, bindings))?.status).toBe(429)
  expect((await dispatch(request('/page', 'POST'), bindings))?.status).toBe(405)
  expect((await dispatch(request('/page', 'HEAD'), bindings))?.status).toBe(503)
  expect(beforeMatch).toHaveBeenCalledTimes(3)
  expect(beforeHandler).toHaveBeenCalledOnce()
  expect(handler).not.toHaveBeenCalled()
})

test('only handler faults reach the local error policy', async () => {
  const fault = new Error('handler failure')
  const routes = {
    '/item': {
      GET: async () => {
        throw fault
      },
    },
  }

  const dispatch = createRouter<typeof bindings>(routes, strict)
  await expect(dispatch(request('/item'), bindings)).rejects.toBe(fault)
  const onHandlerError = vi.fn(() => new Response(null, { status: 503 }))
  const recover = createRouter<typeof bindings>(routes, { ...strict, onHandlerError })
  expect((await recover(request('/item'), bindings))?.status).toBe(503)
  const guarded = createRouter<typeof bindings>(routes, {
    ...strict,
    beforeHandler: () => {
      throw new Error('guard failure')
    },
    onHandlerError,
  })
  await expect(guarded(request('/item'), bindings)).rejects.toThrow('guard failure')
  expect(onHandlerError).toHaveBeenCalledOnce()
})

test('spreading the site policy keeps request guards and the effective method together', async () => {
  const methods: string[] = []
  const dispatch = createRouter<typeof bindings>(
    { '/item': { GET: () => new Response(null, { status: 202 }) } },
    {
      ...routePolicy,
      beforeMatch: (_, _env, url) => (url.searchParams.has('block') ? new Response(null, { status: 429 }) : undefined),
      beforeHandler: (_, _env, _url, method) => {
        methods.push(method)

        return undefined
      },
    }
  )

  expect((await dispatch(request('/item?block'), bindings))?.status).toBe(429)
  expect(methods).toEqual([])
  const head = await dispatch(request('/item', 'HEAD'), bindings)
  const expected = { explicit: [], implicit: ['GET'] }
  expect(methods).toEqual(expected[routePolicy.head])
  expect(head?.status).toBe({ explicit: undefined, implicit: 202 }[routePolicy.head])
})

test('pre-match and selected handlers agree on the decoded path while HEAD never returns a stream', async () => {
  const seen: string[] = []
  const dispatch = createRouter<typeof bindings>(
    {
      '/api/items': {
        GET: (input, _env, url) => {
          seen.push(input.method + url.pathname)

          return new Response('body', { headers: { 'X-Query': url.search } })
        },
      },
    },
    {
      ...routePolicy,
      beforeMatch: (input, _env, url) => {
        seen.push(input.method + url.pathname)

        return url.searchParams.has('block') ? new Response('blocked', { status: 403 }) : undefined
      },
    }
  )

  const input = request('/%61pi/it%65ms?q=%2F', 'HEAD')
  const result = await dispatch(input, bindings)
  expect(input.method).toBe('HEAD')
  expect(seen).toEqual(['HEAD/api/items', 'GET/api/items'])
  expect(result?.body).toBeNull()
  expect(result?.headers.get('X-Query')).toBe('?q=%2F')
  const blocked = await dispatch(request('/api/items?block', 'HEAD'), bindings)
  expect(blocked?.status).toBe(403)
  expect(blocked?.body).toBeNull()
})

test('the default router and the exported site policy agree on HEAD and method misses', async () => {
  const routes = { '/item': { GET: () => new Response(null, { status: 202 }) } }
  const dispatch = createRouter<typeof bindings>(routes)
  const head = await dispatch(request('/item', 'HEAD'), bindings)
  const mismatch = await dispatch(request('/item', 'DELETE'), bindings)
  const statuses = { explicit: undefined, implicit: 202 }
  const failures = { 'not-found': undefined, 'method-not-allowed': 405 }

  expect(head?.status).toBe(statuses[routePolicy.head])
  expect(mismatch?.status).toBe(failures[routePolicy.methodMismatch])
})
