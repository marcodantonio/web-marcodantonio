import assert from 'node:assert/strict'
import { test } from 'node:test'
import { browserOutput, checkEndpoint, serverEnvironment } from '../../config/playwright-startup.ts'

test('workers inherit one result directory while independent runs and custom ports stay separate', () => {
  const parent = {}
  const first = browserOutput(8790, parent)
  assert.equal(browserOutput(8790, { ...parent }), first)
  assert.notEqual(browserOutput(8790, {}), first)
  assert.notEqual(browserOutput(8791, parent), first)
  assert.throws(() => browserOutput(8790, { E2E_RUN_ID: '../outside' }), /E2E_RUN_ID/u)
})

test('startup checks refuse other origins before dispatch and never follow a redirect', async (t) => {
  const request = t.mock.fn(async () => new Response('login', { status: 302 }))
  const origin = 'http://127.0.0.1:8790'

  for (const url of ['https://example.test/', origin + '@example.test/', 'http://127.0.0.1:80/']) {
    await assert.rejects(checkEndpoint(url, 'html', request), /loopback/u)
  }

  assert.equal(request.mock.callCount(), 0)
  await assert.rejects(checkEndpoint(origin, 'html', request), /ready/u)
  const [, options] = request.mock.calls[0].arguments
  assert.equal(options.redirect, 'error')
  assert.ok(options.signal instanceof AbortSignal)
})

test('an error page or an unhealthy Worker cannot satisfy readiness', async () => {
  const url = 'http://127.0.0.1:8792/'
  const html = () => new Response('<main>Ready</main>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
  await checkEndpoint(url, 'html', async () => html())
  const headers = { 'Content-Type': 'Text/HTML; charset=UTF-8' }
  await checkEndpoint(url, 'html', async () => new Response('<main>Ready</main>', { headers }))
  await assert.rejects(
    checkEndpoint(url, 'html', async () => new Response('   ', { headers })),
    /ready/u
  )
  await checkEndpoint(url, 'health', async () => Response.json({ ok: true }))
  await checkEndpoint(url, 'atelier', async () => Response.json({ success: true, data: { status: 'ok' } }))
  await assert.rejects(
    checkEndpoint(url, 'atelier', async () => Response.json({ ok: true })),
    /ready/u
  )
  await assert.rejects(
    checkEndpoint(url, 'health', async () => Response.json({ ok: false })),
    /ready/u
  )
  await assert.rejects(
    checkEndpoint(url, 'health', async () => html()),
    /ready/u
  )
  await assert.rejects(
    checkEndpoint(url, 'html', async () => new Response('missing', { status: 404 })),
    /ready/u
  )
})

test('a local child inherits executable paths but no credentials, proxies, port or persistent state', () => {
  const inherited = {
    PATH: '/bin',
    PORT: '4200',
    HTTPS_PROXY: 'https://proxy.invalid',
    WORKER_RELEASE_VALUES: 'inherited',
    CLOUDFLARE_API_TOKEN: crypto.randomUUID(),
    E2E_PERSIST_STATE_PATH: '/shared',
  }

  const clean = serverEnvironment(inherited)
  assert.equal(clean.PATH, '/bin')

  for (const key of Object.keys(inherited).slice(1)) {
    assert.equal(Object.hasOwn(clean, key), false)
  }

  assert.equal(inherited.PORT, '4200')
})
