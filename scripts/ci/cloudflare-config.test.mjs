import { workerDefaults } from '../../config/worker-defaults.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  localObject,
  matchesWorkerProfile,
  rateQuota,
  releaseErrors,
  releaseDatabase,
  restrictedSender,
} from './cloudflare-config.mjs'

const policy = { name: 'site', domains: ['site.test', 'www.site.test'], binding: 'DB' }
const database = { type: 'd1', name: 'site-db', id: 'abcdef01-1234-4234-8234-123456789012' }
const worker = {
  name: policy.name,
  entrypoint: './worker/index.ts',
  domains: [...policy.domains].reverse(),
  workersDev: false,
  previewUrls: false,
  env: { ASSETS: { type: 'assets' }, DB: database },
}

test('the release Worker must own exactly the expected domains with both previews disabled', () => {
  assert.deepEqual(releaseDatabase(worker, policy), database)

  for (const change of [
    { name: 'other' },
    { entrypoint: './other.ts' },
    { domains: [] },
    { domains: ['site.test', 'site.test'] },
    { domains: [...policy.domains, 'other.test'] },
    { workersDev: undefined },
    { previewUrls: true },
  ]) {
    assert.throws(() => releaseDatabase({ ...worker, ...change }, policy), /Worker/u)
  }
})

test('production and staging require assets and exclude local mail bindings', () => {
  for (const name of ['ASSETS', 'MAIL_INBOX_DEV', 'SMTP_RELAY_URL', 'SMTP_RELAY_TOKEN', 'MAIL_INBOX_TOKEN']) {
    const env = { ...worker.env, [name]: { type: 'text', value: 'local' } }
    assert.throws(() => releaseDatabase({ ...worker, env }, policy), /Worker/u)
  }
})

test('a valid release database cannot mask a second D1 binding', () => {
  const env = { ...worker.env, OTHER: { ...database, name: 'other-db' } }
  assert.throws(() => releaseDatabase({ ...worker, env }, policy), /D1/u)
  const queue = { type: 'queue' }
  assert.deepEqual(releaseDatabase({ ...worker, env: { ...worker.env, QUEUE: queue } }, policy), database)
})

test('only the named D1 binding with a safe name and valid UUID qualifies', () => {
  for (const change of [
    { type: 'kv' },
    { name: '../db' },
    { id: [database.id] },
    { id: database.id.replace('4234', '0234') },
  ]) {
    const env = { ...worker.env, DB: { ...database, ...change }, OTHER: database }
    assert.throws(() => releaseDatabase({ ...worker, env }, policy), /D1/u)
  }
})

test('rejects cross-environment object bindings and non-SQLite exports', () => {
  const local = {
    name: 'site',
    env: { LIMIT: { type: 'durable-object', worker: 'site', exportName: 'Limiter' } },
    exports: { Limiter: { type: 'durable-object', storage: 'sqlite' } },
  }
  assert.equal(localObject(local, 'LIMIT', 'Limiter'), true)
  assert.equal(localObject({ ...local, name: 'site-staging' }, 'LIMIT', 'Limiter'), false)
  assert.equal(localObject(local, 'LIMIT', 'Other'), false)
  assert.equal(localObject({ ...local, exports: {} }, 'LIMIT', 'Limiter'), false)
  local.exports.Limiter.storage = 'other'
  assert.equal(localObject(local, 'LIMIT', 'Limiter'), false)
})

test('only the configured sender can use the outbound binding', () => {
  const sender = 'mail@site.test'
  const binding = { type: 'send-email', allowedSenderAddresses: [sender] }
  assert.equal(restrictedSender(binding, sender), true)
  assert.equal(restrictedSender(binding, 'other@site.test'), false)
  assert.equal(restrictedSender({ ...binding, type: 'text' }, sender), false)
  binding.allowedSenderAddresses.push(sender)
  assert.equal(restrictedSender(binding, sender), false)
})

test('native limits retain their assigned namespace, quota and one-minute window', () => {
  const quota = { type: 'rate-limit', namespace: '2101', simple: { limit: 30, period: 60 } }
  assert.equal(rateQuota(quota, '2101', 30), true)
  assert.equal(rateQuota(quota, '2111', 30), false)
  assert.equal(rateQuota(quota, '2101', 60), false)
  quota.simple.period = 10
  assert.equal(rateQuota(quota, '2101', 30), false)
})

test('the release command, Node pin and package pins are checked together', () => {
  const manifest = { scripts: { deploy: 'node scripts/ci/deploy.mjs' }, dependencies: { lib: '1.0.0' } }
  assert.deepEqual(releaseErrors(manifest, '26.15.1\n'), [])
  assert.equal(releaseErrors({ scripts: {}, dependencies: { lib: '^1.0.0' } }, 'current').length, 3)
})

test('runtime profiles keep query redaction and disable public previews and invocation logs', () => {
  for (const operationalLogs of [false, true]) {
    const profile = { node: true, operationalLogs }
    const value = workerDefaults(profile)
    assert.equal(matchesWorkerProfile(value, profile), true)
    assert.equal(matchesWorkerProfile({ ...value, previewUrls: true }, profile), false)
    const observability = { ...value.observability, redactQueryString: false }
    assert.equal(matchesWorkerProfile({ ...value, observability }, profile), false)
    assert.equal(matchesWorkerProfile({ ...value, compatibilityFlags: ['nodejs_compat'] }, profile), false)
  }
})
