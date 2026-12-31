import { expect, test } from 'vitest'
import { NativeRouter } from '../worker/lib/native-router'

function send(app: NativeRouter, path: string, method = 'GET') {
  return app.request(path, { method })
}

test.each([
  ['a%2Fb', 'a/b'],
  ['%252F', '%2F'],
  ['%C3%A8+%3F%23', 'è+?#'],
])('decodes the capture %s once without changing repeated query values', async (encoded, id) => {
  const app = new NativeRouter()
  app.get('/api/items/:id', (c) =>
    c.json({
      id: c.req.param('id'),
      first: c.req.query('q'),
      map: c.req.query(),
      all: c.req.queries('q'),
    })
  )

  const response = await send(app, '/api/items/' + encoded + '?q=a+b&%71=%2B%252F&empty=')
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({
    id,
    first: 'a b',
    map: { q: 'a b', empty: '' },
    all: ['a b', '+%2F'],
  })
})

test('HEAD falls back to GET only without an explicit match and never sends a body', async () => {
  const calls: string[] = []
  const app = new NativeRouter()
  app.get('/api/items/:id', (c) => {
    calls.push(c.req.method)
    c.header('X-Item', c.req.param('id'))

    return c.text('payload', 202)
  })
  app.on('HEAD', '/api/items/special', (c) => {
    calls.push('explicit')

    return c.text('special', 203)
  })

  const head = await send(app, '/api/items/one?q=two', 'HEAD')
  expect(head.status).toBe(202)
  expect(head.headers.get('X-Item')).toBe('one')
  expect(head.body).toBeNull()
  const explicit = await send(app, '/api/items/special', 'HEAD')
  expect(explicit.status).toBe(203)
  expect(explicit.body).toBeNull()
  const special = await send(app, '/api/items/special')
  expect(special.status).toBe(202)
  expect(special.headers.get('X-Item')).toBe('special')
  expect(await special.text()).toBe('payload')
  const get = await send(app, '/api/items/one')
  expect(await get.text()).toBe('payload')
  expect(calls).toEqual(['GET', 'explicit', 'GET', 'GET'])
})

test.each(['%', '%FF', '%C0%AF'])('rejects malformed capture %s before the endpoint', async (value) => {
  let calls = 0
  const app = new NativeRouter()
  app.get('/api/items/:id', (c) => {
    calls++

    return c.text('unexpected')
  })

  const response = await send(app, '/api/items/' + value + '?q=valid')
  expect(response.status).toBe(400)
  expect(calls).toBe(0)
})

test('encoded literals share guards and method negotiation while separators remain significant', async () => {
  const app = new NativeRouter()
  app.use('/api/items/*', async (c, next) => {
    await next()
    c.header('X-Guard', c.req.path)
  })
  app.get('/api/items/:id', (c) => c.text(c.req.param('id')))
  app.post('/api/items/:id', (c) => c.text('created'))
  const denied = await send(app, '/%61pi/it%65ms/42', 'PATCH')
  expect(denied.status).toBe(405)
  expect(denied.headers.get('Cache-Control')).toBe('no-store')
  expect(denied.headers.get('Allow')).toBe('GET, HEAD, POST')
  expect(denied.headers.get('X-Guard')).toBe('/api/items/42')

  for (const path of ['/api/items//42', '/api/items/42/', '/api%2Fitems/42', '/api%5Citems/42']) {
    expect((await send(app, path)).status).toBe(404)
  }
})

test('the error boundary receives the same failure and preserves the matched capture', async () => {
  const failure = new Error('endpoint failed')
  const events: string[] = []
  const app = new NativeRouter()
  app.use('/api/*', async (_, next) => {
    events.push('before')
    await next()
    events.push('after')
  })
  app.onError((error, c) => {
    expect(error).toBe(failure)
    expect(c.error).toBe(failure)
    events.push('error')

    const id = c.req.param('id')

    if (id === undefined) {
      throw new Error('Missing route parameter')
    }

    return c.text(id, 503)
  })
  app.get('/api/items/:id', () => Promise.reject(failure))
  const response = await send(app, '/api/items/a%2Fb')
  expect(response.status).toBe(503)
  expect(await response.text()).toBe('a/b')
  expect(events).toEqual(['before', 'error', 'after'])
})

test('query maps isolate inherited names and retain the first empty value', async () => {
  const app = new NativeRouter()
  app.get('/api/query', (c) => {
    const values = c.req.query()

    return c.json({
      first: c.req.query('q'),
      mapped: values['q'],
      own: values['__proto__'],
      inherited: 'toString' in values,
      unnamed: c.req.query(''),
      hasUnnamed: Object.hasOwn(values, ''),
    })
  })

  const response = await send(app, '/api/query?q=&%71=second&__proto__=literal&=ignored')
  expect(await response.json()).toStrictEqual({
    first: '',
    mapped: '',
    own: 'literal',
    inherited: false,
    hasUnnamed: false,
  })
})

test('registers every verb and mounts a child with its own error answer', async () => {
  const child = new NativeRouter()
    .use('/items', async (_, next) => {
      await next()
    })
    .put('/items', (c) => c.text('put'))
    .patch('/items', (c) => c.text('patch'))
    .options('/items', (c) => c.body(null, 204))
    .on(['POST', 'DELETE'], ['/items', '/links'], (c) => c.text(c.req.method))
    .get('/broken', () => Promise.reject(new Error('broken')))
    .get(
      '/chain',
      (_, next) => next(),
      (c) => c.html('chain')
    )
    .onError((_error, c) => c.text('child', 502))
  const app = new NativeRouter()
    .head('/', (c) => c.body(null))
    .delete('/', (c) => c.body(null, 204))
    .all('/any', (c) => c.text('any'))
    .get('/broken', () => Promise.reject(new Error('broken')))
    .route('/api', child)
  const body = async (path: string, method: string) => (await send(app, path, method)).text()
  expect(await body('/api/items', 'PUT')).toBe('put')
  expect(await body('/api/items', 'PATCH')).toBe('patch')
  expect((await send(app, '/api/items', 'OPTIONS')).status).toBe(204)
  expect(await body('/api/links', 'DELETE')).toBe('DELETE')
  expect(await body('/api/chain', 'GET')).toBe('chain')
  expect((await send(app, '/api/broken')).status).toBe(502)
  expect((await send(app, '/broken')).status).toBe(500)
  expect((await send(app, '/', 'HEAD')).status).toBe(200)
  expect((await send(app, '/', 'DELETE')).status).toBe(204)
  expect(await body('/any', 'POST')).toBe('any')
  expect((await app.request(new Request('https://example.test/missing'))).status).toBe(404)
  expect(() => app.route('/loop', app)).toThrow('A router cannot mount itself')
})

test('a guard may answer first, and a missing answer or a thrown value becomes an error', async () => {
  const seen: unknown[] = []
  const app = new NativeRouter()
    .use('/closed', (c) => c.text('closed', 403))
    .use('/early', async (c, next) => {
      c.res = new Response('early')
      await next()
    })
    .get('/closed', (c) => c.text('open'))
    .get('/silent', () => Promise.resolve())
    .get('/thrown', () => Promise.reject('text'))
    .onError((error, c) => {
      seen.push(error.message, error.cause)

      return c.text('failed', 500)
    })
  expect((await send(app, '/closed')).status).toBe(403)
  expect(await (await send(app, '/early')).text()).toBe('early')
  expect((await send(app, '/silent')).status).toBe(500)
  expect((await send(app, '/thrown')).status).toBe(500)
  expect(seen).toEqual(['Handler did not return a response or await next()', undefined, 'Request failed', 'text'])
})
