import assert from 'node:assert/strict'
import { test } from 'node:test'
import { releaseDatabase } from './cloudflare-config.mjs'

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
  for (const name of ['ASSETS', 'MAIL_INBOX_DEV', 'SMTP_RELAY_URL', 'SMTP_RELAY_TOKEN']) {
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
