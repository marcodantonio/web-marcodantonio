import { routeSource } from '../worker/lib/route-policy.ts'
import { registerRoute } from '../worker/lib/route-registration.ts'
import { RequestScope, RequestView } from '../worker/lib/request-view.ts'
import { expect, test } from 'vitest'
import {
  RouterAdapter,
  applicationRoutes,
  createRouteResolver,
  dispatchRoutes,
} from '../worker/lib/native-router-core.ts'

test('handlers unwind in registration order and can replace a downstream response', async () => {
  const calls: string[] = []
  const result = await dispatchRoutes<string, Response>(
    ['outer', 'inner'],
    async (name, next) => {
      calls.push(name)
      const response = await next()
      calls.push(name)

      return name === 'outer' ? new Response(await response.text(), { status: 201 }) : response
    },
    () => new Response('body')
  )

  expect(calls).toEqual(['outer', 'inner', 'inner', 'outer'])
  expect(result.status).toBe(201)
  expect(await result.text()).toBe('body')
})

test('a short circuit skips the remaining handlers and the terminal action', async () => {
  const calls: string[] = []
  const result = await dispatchRoutes<string, Response>(
    ['quota', 'endpoint'],
    (name) => {
      calls.push(name)

      return new Response(null, { status: 429 })
    },
    () => {
      throw new Error('unexpected fallback')
    }
  )

  expect(result.status).toBe(429)
  expect(calls).toEqual(['quota'])
})

test('the continuation is single-use even while the first call is pending', async () => {
  let calls = 0
  await dispatchRoutes(
    ['guard'],
    async (_, next) => {
      const first = next()
      await expect(next()).rejects.toThrow('next() called multiple times')
      await first
    },
    () => {
      calls++
    }
  )

  expect(calls).toBe(1)
})

test('errors propagate unchanged unless the router handles them inside the chain', async () => {
  const failure = new Error('missing')
  const missing = () => {
    throw failure
  }

  await expect(dispatchRoutes<string, void>([], (_, next) => next(), missing)).rejects.toBe(failure)
  const events: string[] = []
  await dispatchRoutes<string, void>(
    ['outer'],
    async (name, next) => {
      await next()
      events.push(name)
    },
    missing,
    (error, route) => {
      expect(error).toBe(failure)
      expect(route).toBeUndefined()
      events.push('handled')
    }
  )

  expect(events).toEqual(['handled', 'outer'])
})

test('an empty selection delegates to the site while a failed endpoint retains its identity', async () => {
  const failure = new Error('failed')
  const endpoint = () => {
    throw failure
  }

  const dispatch = (routes: Array<() => Response>) =>
    dispatchRoutes<() => Response, Response | null>(
      routes,
      (handler) => handler(),
      () => null,
      (error, route) => {
        expect(error).toBe(failure)
        expect(route).toBe(endpoint)

        return new Response(null, { status: 500 })
      }
    )

  expect(await dispatch([])).toBeNull()
  expect((await dispatch([endpoint]))?.status).toBe(500)
})

test('router policies stay isolated and resolve late registrations against the inspected URL', () => {
  const routes: ReturnType<typeof registerRoute>[] = []
  const source = { ...routeSource, routes } as const
  const strict = createRouteResolver(source, { head: 'explicit', methodMismatch: 'not-found' })
  const implicit = createRouteResolver(source, { head: 'implicit', methodMismatch: 'method-not-allowed' })
  const request = new Request('https://router.test/original', { method: 'HEAD' })
  const url = new URL('/items', request.url)
  routes.push(registerRoute('GET', '/items'))

  expect(strict(request, url).endpoint).toBeUndefined()
  expect(implicit(request, url).endpoint?.route).toBe(routes[0])
  expect(implicit(request).endpoint).toBeUndefined()
  expect(strict(request, url).failure).toEqual({ status: 404 })
  const denied = implicit(new Request(url, { method: 'DELETE' })).methodFailure()
  expect(denied?.status).toBe(405)
  expect(denied?.headers.get('Allow')).toBe('GET, HEAD')
  expect(strict(request, url).methodFailure()).toBeNull()
})

test('request replacement invalidates the path, headers and query, preserving duplicate order', () => {
  const view = new RequestView(new Request('https://example.test/%61pi?a=1&a=2', { headers: { 'X-Region': 'IT' } }))
  expect(view.path).toBe('/api')
  expect(view.query('a')).toBe('1')
  expect(view.queries('a')).toEqual(['1', '2'])
  expect(view.header('X-Region')).toBe('IT')
  view.routingUrl().search = ''
  expect(view.query('a')).toBe('1')
  view.raw = new Request('https://example.test/next?b=3')
  expect(view.path).toBe('/next')
  expect(view.header('X-Region')).toBeUndefined()
  expect(view.query('a')).toBeUndefined()
  expect(view.queries('a')).toBeUndefined()
  expect(view.query('b')).toBe('3')
})

test('route dispatch preserves guards and negotiates the method only after the guard', async () => {
  const routes = [
    { method: 'ALL', middleware: true, segments: ['*'] },
    { method: 'GET', middleware: false, segments: ['items'] },
  ]
  const resolve = applicationRoutes(routes)
  const denied = resolve(new Request('https://example.test/items', { method: 'PATCH' }))
  const seen: string[] = []
  const response = await denied.dispatch<Response | null>(async ({ route }, next) => {
    seen.push(route.method)
    return next()
  }, denied.methodFailure)
  expect(seen).toEqual(['ALL'])
  expect(response?.status).toBe(405)
})

test('query parameters use the first decoded value without inheriting object keys', () => {
  const view = new RequestView(new Request('https://example.test/?x=one&%78=two&__proto__=safe&empty='))
  expect(view.query('x')).toBe('one')
  expect(view.query()['x']).toBe('one')
  expect(view.queries('x')).toEqual(['one', 'two'])
  expect(view.query('__proto__')).toBe('safe')
  expect(view.query('empty')).toBe('')
  expect(view.query('missing')).toBeUndefined()
  expect(Object.getPrototypeOf(view.query())).toBeNull()
})

test('route parameters are isolated across nested guards and restored on failure', async () => {
  const view = new RequestView(new Request('https://example.test/items/42'))
  const outer = new Map([['item', '42']])
  await view.withParams(outer, async () => {
    await expect(
      view.withParams(new Map(), () => {
        expect(view.parameters.has('item')).toBe(false)
        throw new Error('stop')
      })
    ).rejects.toThrow('stop')
    expect(view.parameters).toBe(outer)
  })
  expect(view.parameters.size).toBe(0)
})

test('middleware state and buffered request bodies belong to a single request', async () => {
  const request = (value: string) =>
    new Request('https://example.test/items', { method: 'POST', body: JSON.stringify({ value }) })
  const scope = (value: string) =>
    new RequestScope<object, RequestView, { requestId?: string }>(new RequestView(request(value)), {})
  const first = scope('first')
  const second = scope('second')
  first.set('requestId', 'one')
  expect(second.get('requestId')).toBeUndefined()
  expect(first.get('requestId')).toBe('one')
  expect(first.req.raw.bodyUsed).toBe(false)
  expect(await first.req.json()).toEqual({ value: 'first' })
  expect(await first.req.text()).toBe('{"value":"first"}')
  first.req.raw = request('replacement')
  expect(await first.req.json()).toEqual({ value: 'replacement' })
  expect(await second.req.json()).toEqual({ value: 'second' })
})

test('the error boundary sees endpoint captures and then restores the parent request', async () => {
  const router = new RouterAdapter<{ middleware: boolean }>()
  router.add('ALL', '*', { middleware: true })
  router.add('GET', '/items/:id', { middleware: false })
  const view = new RequestView(new Request('https://example.test/items/42', { method: 'HEAD' }))
  const seen: string[] = []
  const { dispatch } = router.resolver()(view)
  const value = await dispatch<string>(
    async ({ route }, next) => {
      if (!route.middleware) throw new Error('failed')
      const response = await next()
      expect(view.parameters.has('id')).toBe(false)
      seen.push('after')
      return response
    },
    () => 'missing',
    () => 'invalid',
    () => {
      seen.push(view.raw.method, view.parameters.get('id') ?? 'missing')
      return 'handled'
    }
  )
  expect(value).toBe('handled')
  expect(seen).toEqual(['HEAD', '42', 'after'])
  expect(view.parameters.size).toBe(0)
})
