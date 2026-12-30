import { NativeRouter as ContractRouter } from '../worker/lib/native-router-adapter'
import { expect, test } from 'vitest'
import { createRouter } from './fetch-router.fixture.ts'

const policies = [
  { head: 'explicit', methodMismatch: 'not-found' },
  { head: 'implicit', methodMismatch: 'method-not-allowed' },
] as const

function request(path: string, method = 'GET') {
  return new Request('https://router.test' + path, { method })
}

test.each(policies)('HEAD follows $head selection and preserves the original method', async (policy) => {
  const calls: string[] = []
  const dispatch = createRouter(
    {
      '/api/items/one': {
        GET: (req) => {
          calls.push(req.method)

          return new Response('payload', { status: 202 })
        },
      },
      '/api/items/special': {
        GET: () => new Response('incorrect'),
        HEAD: () => new Response(null, { status: 203 }),
      },
    },
    {
      ...policy,
      beforeHandler: (_, _env, url, method) => {
        calls.push(url.pathname + ':' + method)

        return undefined
      },
    }
  )

  const head = await dispatch(request('/api/items/one?q=two', 'HEAD'), {})

  if (policy.head === 'implicit') {
    expect(head?.status).toBe(202)
    expect(head?.body).toBeNull()
    expect(calls).toEqual(['/api/items/one:GET', 'GET'])
  } else {
    expect(head).toBeNull()
    expect(calls).toEqual([])
  }

  const explicit = await dispatch(request('/api/items/special', 'HEAD'), {})
  expect(explicit?.status).toBe(203)
  expect(explicit?.body).toBeNull()
  expect(calls.at(-1)).toBe('/api/items/special:HEAD')
  const beforeMismatch = [...calls]
  const mismatch = await dispatch(request('/api/items/one', 'POST'), {})

  expect(calls).toEqual(beforeMismatch)

  if (policy.methodMismatch === 'not-found') {
    expect(mismatch).toBeNull()
  } else {
    expect(mismatch?.status).toBe(405)
    expect(mismatch?.headers.get('Cache-Control')).toBe('no-store')
    expect(mismatch?.headers.get('Allow')).toBe('GET, HEAD')
  }
})

test.each(['a%2Fb', '%252F', '%C3%A8+%3F%23'])('matches %s literally and decodes the query once', async (encoded) => {
  const path = '/api/items/' + encoded
  const dispatch = createRouter(
    {
      [path]: {
        GET: (_, _env, url) =>
          Response.json({
            path: url.pathname,
            first: url.searchParams.get('q'),
            all: url.searchParams.getAll('q'),
            empty: url.searchParams.get('empty'),
          }),
      },
    },
    policies[0]
  )

  const response = await dispatch(request(path + '?q=a+b&%71=%2B%252F&empty='), {})
  expect(response?.status).toBe(200)
  expect(await response?.json()).toEqual({ path, first: 'a b', all: ['a b', '+%2F'], empty: '' })
  expect(await dispatch(request('/api/items/' + decodeURIComponent(encoded)), {})).toBeNull()
})

test.each(['%', '%FF', '%C0%AF'])('malformed key %s never reaches a different endpoint', async (value) => {
  const dispatch = createRouter({ '/api/items/%EF%BF%BD': { GET: () => new Response('unexpected') } }, policies[1])

  expect(await dispatch(request('/api/items/' + value + '?q=valid'), {})).toBeNull()
})

test.each(policies)('only endpoint errors enter the $head router error policy', async (policy) => {
  const failure = new Error('endpoint failed')
  const guard = new Error('guard failed')
  const events: string[] = []
  const dispatch = createRouter(
    { '/api/items/a%2Fb': { GET: () => Promise.reject(failure) } },
    {
      ...policy,
      beforeHandler: (_, _env, url) => {
        if (url.searchParams.has('block')) {
          throw guard
        }

        return undefined
      },
      onHandlerError: (error, url) => {
        expect(error).toBe(failure)
        events.push(url.pathname)

        return new Response('unavailable', { status: 503 })
      },
    }
  )

  const response = await dispatch(request('/api/items/a%2Fb'), {})
  expect(response?.status).toBe(503)
  expect(await response?.text()).toBe('unavailable')
  await expect(dispatch(request('/api/items/a%2Fb?block'), {})).rejects.toBe(guard)
  expect(events).toEqual(['/api/items/a%2Fb'])
})

test('dispatches every explicit verb with scoped parameters and rejects malformed escapes', async () => {
  const router = new ContractRouter<object>()
  const seen: string[] = []
  router.use('/api/:id', (c, next) => {
    seen.push(c.params.get('id') ?? '')
    return next()
  })
  for (const method of ['put', 'patch', 'post', 'delete', 'options', 'get', 'head'] as const) {
    router[method]('/api/:id', () => new Response(null, { status: 202 }))
  }
  router.all('/catch', () => new Response(null, { status: 203 }))
  router.get('/failure', () => {
    throw new Error('handler failure')
  })
  const run = router.handler({
    head: 'implicit',
    methodMismatch: 'method-not-allowed',
    onHandlerError: () => new Response(null, { status: 503 }),
  })
  const call = (path: string, method = 'GET') => run(new Request('https://example.test' + path, { method }), {})
  for (const method of ['PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS', 'GET', 'HEAD']) {
    expect((await call('/api/id', method))?.status).toBe(202)
  }
  expect(seen).toEqual(Array(7).fill('id'))
  expect((await call('/api/%FF'))?.status).toBe(400)
  expect((await call('/catch'))?.status).toBe(203)
  expect((await call('/failure'))?.status).toBe(503)
  await expect(router.handler()(new Request('https://example.test/failure'), {})).rejects.toThrow('handler failure')
})
