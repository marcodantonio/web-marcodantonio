import assert from 'node:assert/strict'
import { test } from 'node:test'
import timers from 'node:timers/promises'
import { checkPublic, requirePublic } from './check-public.mjs'

const hosts = ['one.test', 'www.one.test', 'two.test', 'www.two.test']
const pages = [
  { path: '/en', status: 200, title: /^Home - /u },
  { path: '/en/no-such-page', status: 404, title: /^Page not found - /u },
]
const site = { hosts, pages, attempts: 6, allowFirewall: true }
const home = { path: '/it', status: 200, title: 'Home', canonical: true }
const root = { path: '/', status: 307, locations: ['/it', '/en'] }
const single = { hosts: [hosts[0]], pages: [home, root], attempts: 10, retryAll: true }
const denied = () => new Response(null, { status: 403 })

/** @param {URL} url */
function answer({ pathname }) {
  return pathname === '/en'
    ? new Response('<title>Home - Site</title>')
    : new Response('<title>Page not found - Site</title>', { status: 404 })
}

/** @param {import('node:test').TestContext} t @param {(url: URL) => Response} respond */
function mockHttp(t, respond) {
  const wait = t.mock.method(timers, 'setTimeout', async () => {})
  const timeout = t.mock.method(AbortSignal, 'timeout', () => new AbortController().signal)
  /** @type {typeof fetch} */
  const fakeFetch = async (url) => respond(new URL(String(url)))
  const request = t.mock.method(globalThis, 'fetch', fakeFetch)

  return { request, wait, timeout }
}

test('one valid page and seven 403 responses cannot verify any host', async (t) => {
  const { request, wait } = mockHttp(t, (url) => (url.href === 'https://one.test/en' ? answer(url) : denied()))
  const { verified, blocked, problems } = await checkPublic(site)
  assert.deepEqual(verified, [])
  assert.deepEqual(blocked, hosts.slice(1))
  assert.match(problems.join('\n'), /one\.test\/en\/no-such-page.*403/u)
  assert.equal(request.mock.callCount(), 8)
  assert.equal(wait.mock.callCount(), 0)
})

test('only fully verified hosts count as online and only uniform denials qualify as firewall blocks', async (t) => {
  const { request, timeout } = mockHttp(t, (url) => (url.hostname === hosts[1] ? answer(url) : denied()))
  assert.deepEqual(await checkPublic(site), {
    verified: [hosts[1]],
    blocked: [hosts[0], ...hosts.slice(2)],
    problems: [],
  })
  assert.deepEqual(
    request.mock.calls.map((call) => call.arguments[0]),
    hosts.flatMap((host) => pages.map((page) => 'https://' + host + page.path))
  )

  for (const [i, call] of request.mock.calls.entries()) {
    const options = call.arguments[1]
    assert.ok(options)
    const { redirect, cache, signal } = options
    assert.equal(redirect, 'manual')
    assert.equal(cache, 'no-store')
    assert.equal(timeout.mock.calls[i].arguments[0], 10_000)
    assert.equal(signal, timeout.mock.calls[i].result)
  }
})

test('one fully verified host cannot mask a partial 403 on another host', async (t) => {
  mockHttp(t, (url) => (url.href === 'https://two.test/en' ? denied() : answer(url)))
  const { verified, blocked, problems } = await checkPublic(site)
  assert.deepEqual(verified, [hosts[0], hosts[1], hosts[3]])
  assert.deepEqual(blocked, [])
  assert.match(problems.join('\n'), /two\.test\/en.*403.*all paths/u)
})

test('fails closed with no reachable host or no pages', async (t) => {
  mockHttp(t, denied)
  const result = await checkPublic(site)
  assert.deepEqual(result.blocked, hosts)
  assert.match(result.problems.join('\n'), /no host/iu)

  for (const change of [{ hosts: [] }, { pages: [] }]) {
    const empty = await checkPublic({ ...site, ...change })
    assert.deepEqual(empty.verified, [])
    assert.ok(empty.problems.length > 0)
  }
})

test('retries only the failed URL after a timeout, a redirect and a wrong title, with fresh deadlines', async (t) => {
  let tries = 0
  const { request, wait } = mockHttp(t, (url) => {
    if (url.href !== 'https://one.test/en') {
      return answer(url)
    }

    tries++

    if (tries === 1) {
      throw new DOMException('timeout', 'TimeoutError')
    }

    if (tries === 2) {
      return new Response(null, { status: 302 })
    }

    if (tries === 3) {
      return new Response('<title>Wrong</title>')
    }

    return answer(url)
  })
  assert.deepEqual(await checkPublic(site), { verified: hosts, blocked: [], problems: [] })
  assert.equal(request.mock.callCount(), 11)
  assert.equal(new Set(request.mock.calls.map((call) => call.arguments[1]?.signal)).size, 11)
  assert.deepEqual(
    wait.mock.calls.map((call) => call.arguments[0]),
    [5000, 5000, 5000]
  )
})

test('content and transport failures survive the last try, without logging response data', async (t) => {
  const { wait } = mockHttp(t, (url) => {
    if (url.hostname !== hosts[0]) {
      return answer(url)
    }

    if (url.pathname === '/en') {
      throw new Error('private data')
    }

    return new Response('<title>Home - Site</title>', { status: 404 })
  })
  const { problems } = await checkPublic(site)
  assert.match(problems.join('\n'), /one\.test\/en: .*failed/iu)
  assert.match(problems.join('\n'), /no-such-page: .*title/iu)
  assert.doesNotMatch(problems.join('\n'), /private data/u)
  assert.equal(wait.mock.callCount(), 10)
})

test('a later 403 does not erase a failing check on an otherwise blocked host', async (t) => {
  let first = true
  mockHttp(t, (url) => {
    if (url.hostname !== hosts[0]) {
      return answer(url)
    }

    if (first) {
      first = false

      return new Response(null, { status: 500 })
    }

    return denied()
  })
  const { problems, blocked } = await checkPublic(site)
  assert.deepEqual(blocked, [])
  assert.match(problems.join('\n'), /one\.test\/en.*403/u)
})

test('requires a valid title and canonical together with a permitted language redirect in the same round', async (t) => {
  const onRetry = t.mock.fn()
  const { request, wait } = mockHttp(t, (url) => {
    if (url.pathname === '/') {
      const location = ['/it', '/it?sample=private', '/en'][onRetry.mock.callCount()]

      return new Response(null, { status: 307, headers: { location } })
    }

    const canonical = onRetry.mock.callCount() === 0 ? 'https://two.test/it' : url.href

    return new Response('<title>Home</title><link rel="canonical" href="' + canonical + '">')
  })
  assert.deepEqual(await checkPublic({ ...single, onRetry }), { verified: single.hosts, blocked: [], problems: [] })
  assert.equal(request.mock.callCount(), 6)
  assert.equal(wait.mock.callCount(), 2)
  assert.deepEqual(
    onRetry.mock.calls.map((call) => call.arguments),
    [
      [1, 10],
      [2, 10],
    ]
  )
})

test('reports missing title and location even if the status matches', async (t) => {
  mockHttp(t, (url) => new Response(null, { status: url.pathname === '/' ? 307 : 200 }))
  const { problems } = await checkPublic({ ...single, attempts: 1 })
  assert.match(problems.join('\n'), /it.*title/u)
  assert.match(problems.join('\n'), /location/u)
})

test('rejects 403 without the firewall policy and never prints untrusted redirect destinations', async (t) => {
  const redirect = { status: 307, headers: { location: '/it?sample=private' } }
  const { request, wait } = mockHttp(t, (url) => (url.pathname === '/' ? new Response(null, redirect) : denied()))
  const { verified, blocked, problems } = await checkPublic(single)
  assert.deepEqual(verified, [])
  assert.deepEqual(blocked, [])
  assert.match(problems.join('\n'), /status 403, expected 200/u)
  assert.match(problems.join('\n'), /location/iu)
  assert.doesNotMatch(problems.join('\n'), /private/u)
  assert.equal(request.mock.callCount(), 20)
  assert.equal(wait.mock.callCount(), 9)
})

test('the readiness answer must be exact JSON, and a wrong one stops the release', async (t) => {
  const ready = { path: '/api/health/ready', status: 200, ready: true }
  const options = { hosts: [hosts[0]], pages: [ready], attempts: 1 }
  const log = t.mock.method(console, 'log', () => {})
  let body = '{"ok":true}'
  mockHttp(t, () => new Response(body))
  await requirePublic(options)
  assert.deepEqual(log.mock.calls[0].arguments, ['Online: ' + hosts[0]])

  for (body of ['{"ok":false}', 'null', 'not-json']) {
    await assert.rejects(requirePublic(options), /not correct[\s\S]*ready/u)
  }
})
