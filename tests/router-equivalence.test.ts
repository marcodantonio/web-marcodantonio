import { expect, test } from 'vitest'
import { routerFixture } from './router-fixture'

test('decoded paths preserve repeated query values and dispatch once', async () => {
  const calls: string[] = []
  const send = routerFixture((request) => {
    calls.push(request.method)

    return Response.json(new URL(request.url).searchParams.getAll('q'))
  })
  const response = await send('/%61pi/it%65ms?q=a+b&%71=%2B%252F', 'GET')
  expect(response?.status).toBe(200)
  expect(await response?.json()).toEqual(['a b', '+%2F'])
  expect(calls).toEqual(['GET'])
})

test('implicit HEAD retains status and headers without consuming the GET representation', async () => {
  const send = routerFixture(() => new Response('body', { status: 202, headers: { 'X-Item': 'one' } }))
  const head = await send('/api/items', 'HEAD')
  expect(head?.status).toBe(202)
  expect(head?.headers.get('X-Item')).toBe('one')
  expect(head?.body).toBeNull()
  expect(await (await send('/api/items', 'GET'))?.text()).toBe('body')
})

test('method negotiation and significant separators cannot reach the endpoint', async () => {
  const calls: string[] = []
  const send = routerFixture((request) => {
    calls.push(request.method)

    return new Response('unexpected')
  })
  const denied = await send('/%61pi/items', 'PATCH')
  expect(denied?.status).toBe(405)
  expect(denied?.headers.get('Allow')).toBe('GET, HEAD, POST')
  expect(denied?.headers.get('Cache-Control')).toBe('no-store')

  for (const path of ['/api/items/', '/api//items', '/api%2Fitems', '/api%5Citems']) {
    const miss = await send(path, 'GET')
    expect(miss === null || miss.status === 404).toBe(true)
  }

  expect(calls).toEqual([])
})

test('completes a handler 405 from registered methods and respects an explicit Allow', async () => {
  const deny = routerFixture(() => new Response('denied', { status: 405 }))
  const denied = await deny('/api/items', 'HEAD')
  expect(denied?.headers.get('Allow')).toBe('GET, HEAD, POST')
  expect(denied?.body).toBeNull()

  const explicit = routerFixture(() => new Response(null, { status: 405, headers: { Allow: 'POST' } }))
  const response = await explicit('/api/items', 'GET')
  expect(response?.headers.get('Allow')).toBe('POST')
  expect(response?.headers.get('Cache-Control')).toBe('no-store')
})

test('a handler 405 discards edge cache overrides but keeps retry metadata and the body', async () => {
  const headers = { 'Cache-Control': 'public, max-age=60', 'CDN-Cache-Control': 'max-age=90', 'Retry-After': '5' }
  const send = routerFixture(() => new Response('denied', { status: 405, headers }))
  const response = await send('/api/items', 'GET')
  expect(response?.headers.get('Allow')).toBe('GET, HEAD, POST')
  expect(response?.headers.get('Cache-Control')).toBe('no-store')
  expect(response?.headers.has('CDN-Cache-Control')).toBe(false)
  expect(response?.headers.get('Retry-After')).toBe('5')
  expect(await response?.text()).toBe('denied')
})
