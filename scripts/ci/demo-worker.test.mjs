import assert from 'node:assert/strict'
import { join } from 'node:path'
import { test } from 'node:test'
import { demoOptions, demoOrigin } from './demo-local.mjs'
import { profile } from './demo-site.mjs'
import { demoRequest, localBindings, demoConfig } from '../../config/demo-worker.mjs'
import { migrationPlan } from './demo-worker.mjs'
import { workerName } from './cloudflare-site.mjs'

const options = demoOptions([])
const origin = demoOrigin(options, profile.hostname)
const audio = workerName === 'web-audio'

test('the local migration and Worker use the same private D1 directory', () => {
  const state = '/tmp/isolated-demo'
  const { args, persistTo } = migrationPlan('fixture', state)
  const config = demoConfig({
    ...options,
    profile,
    origin,
    state,
    persistTo,
    assets: join(state, 'assets'),
    bundle: join(state, 'bundle'),
  })
  assert.equal(config.envDir, false)
  assert.equal(config.configFile, false)
  assert.equal(config.server.host, '127.0.0.1')
  assert.equal(config.server.strictPort, true)
  assert.equal(config.server.cors, false)
  assert.equal(persistTo, join(state, 'persist'))
  assert.deepEqual(args, [
    'd1',
    'migrations',
    'apply',
    'fixture',
    '--dir',
    'migrations',
    '--local',
    '--persist-to',
    persistTo,
  ])
})

test('the demo retains the DB and limits but never inherits mail, remote AI, provider keys or a live origin', () => {
  const env = {
    DB: { type: 'd1' },
    CROWD: { type: 'durable-object', exportName: 'Crowd' },
    CODES: { type: 'rate-limit' },
    ASSETS: { type: 'assets' },
    PUBLIC_RATE_LIMIT: { type: 'rate-limit' },
    AI: { type: 'ai' },
    EMAIL: { type: 'send-email' },
    TURNSTILE_SECRET_KEY: { type: 'secret' },
    WEB_ORIGIN: { type: 'text', value: 'https://external.invalid' },
    DEV_LOGIN: { type: 'text', value: '1' },
  }

  const bindings = localBindings(env, profile, origin)
  assert.equal(bindings.DB, env.DB)
  assert.equal(bindings.CROWD, audio ? undefined : env.CROWD)
  assert.equal(bindings.CODES, audio ? env.CODES : undefined)
  assert.throws(() => localBindings({ ...env, PUBLIC_RATE_LIMIT: undefined }, profile, origin), /limit/u)
  assert.equal(bindings.PUBLIC_RATE_LIMIT, env.PUBLIC_RATE_LIMIT)
  assert.equal(bindings.ASSETS, env.ASSETS)
  assert.equal(bindings.EMAIL, undefined)
  assert.throws(() => localBindings(env, profile, 'https://external.invalid'), /loopback/u)
  assert.equal(bindings.AI, undefined)
  assert.equal(bindings.TURNSTILE_SECRET_KEY, undefined)
  assert.equal(bindings.DEV_LOGIN?.value, audio ? '1' : undefined)
  assert.equal(bindings.WEB_ORIGIN?.value, audio ? origin : undefined)
  assert.throws(() => localBindings({ ...env, DB: undefined }, profile, origin), /DB/u)
})

test('only Audio exposes its existing test sign-in and only through localhost', () => {
  const host = new URL(origin).host
  const allowed = (url, method = 'GET', headers = {}) =>
    demoRequest({ url, method, headers: { host, ...headers } }, profile, origin)
  assert.equal(options.host, '127.0.0.1')
  assert.equal(origin, audio ? 'http://localhost:18792' : 'http://127.0.0.1:18793')
  assert.ok(allowed('/it/'))
  assert.equal(allowed('/api/auth/test', 'GET', { 'sec-fetch-site': 'same-site' }), false)
  assert.ok(allowed('/api/health'))
  assert.equal(allowed('/api/auth/test?lang=it'), audio)
  assert.equal(allowed('/api/auth/test', 'POST'), false)
  assert.equal(allowed('/cv/it'), false)
  assert.equal(allowed('/@fs/local'), false)
  assert.equal(allowed('/api//auth/email'), false)
  assert.equal(allowed('/api/visits', 'POST'), false)
  assert.equal(allowed('/api/account'), audio)
  assert.equal(allowed('/api/scores?game=dance'), !audio)
  assert.equal(allowed('/api/auth/test', 'GET', { host: 'external.invalid' }), false)
  assert.equal(allowed('/api/visits', 'POST', { origin: 'https://external.invalid' }), false)
  assert.equal(allowed('/api/visits', 'POST', { origin }), true)
  assert.equal(allowed('/api/auth/test', 'GET', { 'sec-fetch-site': 'cross-site' }), false)

  for (const url of ['/api/contact', '/api/personai', '/api/auth/email', '/api/auth/apple', '/%61pi/auth/email']) {
    assert.equal(allowed(url), false)
    assert.equal(allowed(url, 'POST', { origin }), false)
  }
})
