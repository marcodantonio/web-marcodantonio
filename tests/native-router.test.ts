import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import { routingPath } from '../worker/lib/native-request'
import NativeRouter, { type MiddlewareHandler, type RequestContext } from '../worker/lib/native-router'
import type { AppEnv } from '../worker/lib/types/context'

describe('Worker routing', () => {
  it('selects Worker bindings and middleware using the same normalized path', () => {
    expect(routingPath('/api/%62illing/plans')).toBe('/api/billing/plans')
    expect(routingPath('/api/public/properties/a%2Fb')).toBe('/api/public/properties/a%2Fb')
  })

  it('mounts roots exactly, runs wildcard guards at segment boundaries and preserves registration order', async () => {
    const app = new NativeRouter<AppEnv>()
    const api = new NativeRouter()
    const auth = new NativeRouter()
    const calls: string[] = []
    const guard: MiddlewareHandler = async (c, next) => {
      calls.push('enter')
      const response = await next()
      expect(response).toBe(c.res)
      expect(response).toBeInstanceOf(Response)
      calls.push('leave')
      c.header('Cache-Control', 'no-store')
    }

    auth.use('/*', guard)
    auth.get('/', (c) => c.text('root'))
    auth.get('/me', (c) => c.text('profile'))
    api.route('/auth', auth)
    app.route('/api', api)
    app.get('*', (c) => c.text('fallback', 404))

    for (const [path, body] of [
      ['/api/auth', 'root'],
      ['/api/auth/me', 'profile'],
      ['/api/auth/', 'fallback'],
      ['/api/auth//me', 'fallback'],
      ['/api/auth/unknown', 'fallback'],
    ] as const) {
      calls.length = 0
      const response = await app.request(path)
      expect(await response.text()).toBe(body)
      expect(response.headers.get('cache-control')).toBe('no-store')
      expect(calls).toEqual(['enter', 'leave'])
    }

    calls.length = 0
    expect((await app.request('/api/authentication')).status).toBe(404)
    expect(calls).toEqual([])
    expect(app.routes.map(({ method, path }) => [method, path])).toEqual([
      ['ALL', '/api/auth/*'],
      ['GET', '/api/auth'],
      ['GET', '/api/auth/me'],
      ['GET', '/*'],
    ])
  })

  it('matches encoded static segments identically for guards and mounted handlers without decoding twice', async () => {
    const app = new NativeRouter()
    const child = new NativeRouter()
    const guarded: string[] = []
    app.use('/api/items/*', async (c, next) => {
      guarded.push(c.req.path)
      await next()
    })
    child.get('/items/:id', (c) => c.json({ path: c.req.path, id: c.req.param('id'), url: c.req.raw.url }))
    app.route('/api', child)

    const path = '/%61pi/it%65ms/a%2Fb%252F%25'
    const response = await app.request(path)
    expect(await response.json()).toEqual({
      path: '/api/items/a%2Fb%252F%25',
      id: 'a/b%2F%',
      url: 'http://localhost' + path,
    })
    expect((await app.request('/api%2Fitems/1')).status).toBe(404)
    expect((await app.request('/%2561pi/items/1')).status).toBe(404)
    expect(guarded).toEqual(['/api/items/a%2Fb%252F%25'])
  })

  it('exposes matched literals to URL-based guards while keeping parameter bytes and query intact', async () => {
    const app = new NativeRouter()
    app.use('/api/*', async (c, next) => {
      if (new URL(c.req.url).pathname.startsWith('/api/items/')) {
        return c.text('guard', 403)
      }

      return next()
    })
    app.post('/api/items/:id', (c) => c.text('write'))
    app.get('/files/:key', (c) => c.json({ url: c.req.url, key: c.req.param('key') }))

    const write = await app.request('/%61pi/it%65ms/42', { method: 'POST' })
    expect(write.status).toBe(403)
    const file = await app.request('/%66iles/%41%2F%252F?ref=%61')
    expect(await file.json()).toEqual({ url: 'http://localhost/files/%41%2F%252F?ref=%61', key: 'A/%2F' })
  })

  it('returns an application error for malformed API parameters and still unwinds middleware', async () => {
    const app = new NativeRouter()
    const endpoint = vi.fn(() => new Response('unreachable'))
    app.use('/api/*', async (c, next) => {
      c.set('requestId', 'req-1')
      await next()
      c.header('X-Status', String(c.res.status))
    })
    app.get('/api/items/:id', endpoint)
    app.get('/apiary/:id', endpoint)

    for (const id of ['%E0%A4%A', '%%36%31']) {
      const response = await app.request('/%61pi/items/' + id)
      expect(response.status).toBe(400)
      expect(response.headers.get('x-status')).toBe('400')
      expect(response.headers.get('Cache-Control')).toBe('no-store')
      expect(response.headers.get('content-type')).toContain('application/json')
      expect(await response.json()).toEqual({
        message: 'Bad request.',
        code: 'invalid_path',
      })
    }

    const outside = await app.request('/apiary/%FF')
    expect(outside.status).toBe(400)
    expect(outside.headers.get('Cache-Control')).toBe('no-store')
    expect(await outside.json()).toStrictEqual({ code: 'invalid_path', message: 'Bad request.' })
    expect(endpoint).not.toHaveBeenCalled()
  })

  it('scopes params to each middleware, decodes once and logs the route template', async () => {
    const app = new NativeRouter()
    const child = new NativeRouter()
    const seen: unknown[] = []
    const handler = (c: RequestContext<AppEnv, '/:id/:item'>) => c.json(c.req.param())
    app.use('/org/:tenant/*', async (c, next) => {
      seen.push(c.req.param())
      await next()
      seen.push(c.req.param(), c.req.routePath)
    })
    child.get('/:id/:item', handler)
    app.route('/org/:tenant', child)
    const result = await app.request('/org/team/a%2Fb/%252F?item=wrong')
    expect(await result.json()).toEqual({ tenant: 'team', id: 'a/b', item: '%2F' })
    expect(seen).toEqual([{ tenant: 'team' }, { tenant: 'team' }, '/org/:tenant/:id/:item'])
  })

  it('does not execute later guards or endpoints after an explicit response', async () => {
    const app = new NativeRouter()
    const secret = vi.fn(() => new Response('private'))
    app.use('/api/*', (c) => {
      c.header('X-Request-Id', 'guard')
      c.res = c.json({ code: 'denied' }, 403)
    })
    app.post('/api/write', secret)
    const response = await app.request('/api/write', { method: 'POST' })
    expect(response.status).toBe(403)
    expect(response.headers.get('x-request-id')).toBe('guard')
    expect(secret).not.toHaveBeenCalled()
  })

  it('keeps the original request, bindings and execution context for background work', async () => {
    const app = new NativeRouter<{ Bindings: { title: string }; Variables: { id: string } }>()
    const waitUntil = vi.fn()
    const request = new Request('https://example.test/work', {
      method: 'POST',
      headers: { 'X-Id': 'one' },
      body: '{"ok":true}',
    })
    const task = Promise.resolve()
    app.use(async (c, next) => {
      c.set('id', c.req.header('x-id') ?? '')
      await next()
    })
    app.post('/work', async (c) => {
      expect(c.req.raw).toBe(request)
      expect(c.req.raw.bodyUsed).toBe(false)
      c.executionCtx.waitUntil(task)
      const json = await c.req.json()

      return c.json({ id: c.get('id'), title: c.env.title, json, text: await c.req.text() })
    })
    const response = await app.fetch(request, { title: 'work' }, { waitUntil, passThroughOnException: vi.fn() })
    expect(waitUntil).toHaveBeenCalledWith(task)
    expect(await response.json()).toEqual({ id: 'one', title: 'work', json: { ok: true }, text: '{"ok":true}' })
  })

  it('reads the first decoded query value and preserves duplicates, empty values and special keys', async () => {
    const app = new NativeRouter()
    app.get('/search', (c: RequestContext) => {
      const query = c.req.query()
      expect(c.req.query('missing')).toBeUndefined()
      expect(c.req.queries('missing')).toBeUndefined()
      expect(query['__proto__']).toBe('safe')
      expect(query['constructor']).toBe('literal')

      return c.json({ first: c.req.query('q'), all: c.req.queries('q'), value: query['q'], flag: query['flag'] })
    })
    const response = await app.request('/search?%71=a+b&q=x%2By&q=&flag&__proto__=safe&constructor=literal#ignored')
    expect(await response.json()).toEqual({ first: 'a b', all: ['a b', 'x+y', ''], value: 'a b', flag: '' })
  })

  it('unwinds security middleware around handled errors and preserves separate cookies', async () => {
    const app = new NativeRouter()
    const child = new NativeRouter()
    app.use('*', async (c, next) => {
      c.header('Set-Cookie', 'first=1; HttpOnly', { append: true })
      await next()
      c.res.headers.set('X-Status', String(c.res.status))
      c.header('Set-Cookie', 'third=3; HttpOnly', { append: true })
    })
    app.onError((error, c) => {
      expect(c.error).toBe(error)
      c.header('Set-Cookie', 'second=2; HttpOnly', { append: true })
      const response = c.json({ code: 'failed' }, 503)
      c.res.headers.set('X-Request-Id', 'error')

      return response
    })
    child.get('/fail', async () => {
      throw new Error('private')
    })
    app.route('/api', child)
    const response = await app.request('/api/fail')
    expect(response.status).toBe(503)
    expect(response.headers.get('x-status')).toBe('503')
    expect(response.headers.get('x-request-id')).toBe('error')
    expect(response.headers.getSetCookie()).toEqual(['first=1; HttpOnly', 'second=2; HttpOnly', 'third=3; HttpOnly'])
    expect(await response.json()).toEqual({ code: 'failed' })
  })

  it('keeps each Set-Cookie once when replacing a response using its own headers', async () => {
    const app = new NativeRouter()
    app.use(async (c, next) => {
      await next()
      c.res = new Response(null, { status: 204, headers: c.res.headers })
    })
    app.get('/replace', (c) => {
      c.header('Set-Cookie', 'first=1; Path=/', { append: true })
      c.header('Set-Cookie', 'second=2; Path=/', { append: true })

      return c.text('original')
    })
    app.get('/prepared', (c) => {
      c.header('Set-Cookie', 'prepared=1; Path=/')

      return new Response(null, { headers: c.res.headers })
    })
    app.get('/raw-cookies', (c) => {
      c.header('Set-Cookie', 'prepared=1; Path=/')

      return new Response(null, { headers: { 'Set-Cookie': 'upstream=2; Path=/' } })
    })
    const response = await app.request('/replace')
    expect(response.status).toBe(204)
    expect(response.headers.getSetCookie()).toEqual(['first=1; Path=/', 'second=2; Path=/'])
    const prepared = await app.request('/prepared')
    expect(prepared.headers.getSetCookie()).toEqual(['prepared=1; Path=/'])
    const raw = await app.request('/raw-cookies')
    expect(raw.headers.getSetCookie()).toEqual(['upstream=2; Path=/', 'prepared=1; Path=/'])
  })

  it('restricts bodyless statuses to null bodies and rejects synchronous void endpoints', async () => {
    const app = new NativeRouter()
    type BodyArgs = Parameters<RequestContext['body']>
    expectTypeOf<[null, 101]>().not.toMatchTypeOf<BodyArgs>()
    expectTypeOf<[string, 103]>().not.toMatchTypeOf<BodyArgs>()
    expectTypeOf<[string, 204]>().not.toMatchTypeOf<BodyArgs>()
    expectTypeOf<[string, { status: 304 }]>().not.toMatchTypeOf<BodyArgs>()
    expectTypeOf<[string, () => void]>().not.toMatchTypeOf<Parameters<typeof app.get>>()
    app.get(
      '/empty',
      async (_c, next) => {
        await next()
      },
      (c) => c.body(null, { status: 205 })
    )
    expect((await app.request('/empty')).status).toBe(205)
  })

  it('retains middleware headers on raw responses and replacements, including bodyless responses', async () => {
    const app = new NativeRouter()
    app.use('*', async (c, next) => {
      c.header('X-Before', 'yes')
      await next()
      c.res.headers.set('X-After', 'yes')

      if (c.res.status === 401) {
        c.res = c.json({ code: 'expired' }, 401)
      }
    })
    app.get('/raw', () => new Response('login', { status: 401, headers: { 'X-Source': 'raw' } }))
    app.options('/raw', (c) => c.body(null, 204, { Allow: 'GET' }))
    const response = await app.request('/raw')
    expect(response.headers.get('x-before')).toBe('yes')
    expect(response.headers.get('x-after')).toBe('yes')
    expect(response.headers.get('x-source')).toBe('raw')
    expect(response.headers.get('content-type')).toContain('application/json')
    expect(await response.json()).toEqual({ code: 'expired' })
    const empty = await app.request('/raw', { method: 'OPTIONS' })
    expect(empty.status).toBe(204)
    expect(empty.body).toBeNull()
    expect(empty.headers.get('allow')).toBe('GET')
  })

  it('prefers a matching explicit HEAD handler and falls back to GET on other paths', async () => {
    const app = new NativeRouter()
    const child = new NativeRouter()
    const get = vi.fn(() => new Response('page', { headers: { 'X-Handler': 'get' } }))
    app.use('/api/*', async (c, next) => {
      await next()
      c.header('X-Route', c.req.routePath)
    })
    child.get('/*', get)
    child.on('head', '/items/:id', (c) => c.text('hidden', 202, { 'X-Handler': c.req.param('id') }))
    app.route('/api', child)

    const head = await app.request('/%61pi/items/42', { method: 'HEAD' })
    expect(head.status).toBe(202)
    expect(head.body).toBeNull()
    expect(head.headers.get('x-route')).toBe('/api/items/:id')
    expect(head.headers.get('x-handler')).toBe('42')
    expect(get).not.toHaveBeenCalled()

    const fallback = await app.request('/api/other', { method: 'HEAD' })
    expect(fallback.body).toBeNull()
    expect(fallback.headers.get('x-handler')).toBe('get')
    expect(get).toHaveBeenCalledOnce()
  })

  it('invokes the GET handler for implicit HEAD without exposing a body', async () => {
    const app = new NativeRouter()
    app.get('/page', (c: RequestContext) => c.html('page', 200, { 'X-Method': c.req.method }))
    const response = await app.request('/page', { method: 'HEAD' })
    expect(response.body).toBeNull()
    expect(response.headers.get('x-method')).toBe('GET')
    expect(response.headers.get('content-type')).toContain('text/html')
    const denied = await app.request('/page', { method: 'POST' })
    expect(denied.status).toBe(405)
    expect(denied.headers.get('Allow')).toBe('GET, HEAD')
  })

  it('keeps a mounted error handler local and applies the parent fallback outside the route', async () => {
    const app = new NativeRouter()
    const child = new NativeRouter()
    app.onError((_error, c) => c.text('parent', 500))
    app.notFound((c) => c.text('missing', 404))
    child.onError((_error, c) => c.text('child', 409))
    child.on(['GET', 'post'], '/:slug', (c) => {
      const slug: string = c.req.param('slug')

      if (slug === 'conflict') {
        throw new Error('conflict')
      }

      return c.redirect('/target/' + encodeURIComponent(slug), 307)
    })
    app.route('/go', child)

    const redirect = await app.request('/go/a%2Fb')
    expect(redirect.status).toBe(307)
    expect(redirect.headers.get('location')).toBe('/target/a%2Fb')
    const conflict = await app.request('/go/conflict', { method: 'POST' })
    expect(conflict.status).toBe(409)
    expect(await conflict.text()).toBe('child')
    expect(await (await app.request('/go')).text()).toBe('missing')
  })

  it('guards against repeated next calls, malformed parameters and missing dispatch context', async () => {
    const app = new NativeRouter()
    const endpoint = vi.fn(() => new Response('done'))
    app.use('/double', async (_c, next) => {
      await next()
      await next()
    })
    app.get('/double', endpoint)
    app.get('/id/:id', endpoint)
    app.get('/local', (c) => {
      expect(() => c.executionCtx).toThrow()
      c.status(201)

      return c.text('local')
    })
    expect((await app.request('/double')).status).toBe(500)
    expect((await app.request('/id/%E0%A4%A')).status).toBe(400)
    expect(endpoint).toHaveBeenCalledOnce()
    expect((await app.request('/local')).status).toBe(201)
  })
})
