import { fileURLToPath } from 'node:url'
import astro from '../../astro.config.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import config from '../../cloudflare.config.ts'
import { checkMigrations, verifiedDatabase } from './check-cloudflare-config.mjs'

const production = { isPreview: false, mode: 'production' }
const { worker } = config
const binding = 'DB'
const domains = worker.domains ?? []

/** @param {Record<string, unknown>} change */
const withWorker = (change) => ({ worker: { ...worker, ...change } })

test('production uses the existing Worker and its own Crowd namespace', () => {
  assert.equal(worker.name, 'web-marcodantonio')
  assert.equal(worker.env.CROWD.worker, worker.name)
})

test('resolves the configured production D1 ID from a static or callable config', () => {
  assert.ok(verifiedDatabase().id === worker.env[binding].id)
  const id = 'aabababa-1234-4abc-8123-aabababababa'
  const database = { ...worker.env[binding], id }
  const result = verifiedDatabase((target) => {
    assert.deepEqual(target, production)

    return { worker: { ...worker, env: { ...worker.env, [binding]: database } } }
  })
  assert.ok(result.id === id)
})

test('refuses other publication targets, public previews and missing API routing', () => {
  for (const change of [
    { name: 'another-worker' },
    { entrypoint: './other.ts' },
    { domains: [] },
    { domains: [...domains, 'other.invalid'] },
    { domains: domains.map(() => 'other.invalid') },
    { workersDev: true },
    { observability: { ...worker.observability, enabled: true } },
    { observability: { ...worker.observability, logs: { ...worker.observability?.logs, persist: true } } },
    { observability: { ...worker.observability, traces: { ...worker.observability?.traces, persist: true } } },
    { observability: { enabled: false, logs: { enabled: true } } },
    { previewUrls: true },
    { assets: { ...worker.assets, notFoundHandling: 'single-page-application' } },
    { assets: { ...worker.assets, runWorkerFirst: [] } },
    { assets: { ...worker.assets, runWorkerFirst: ['/', '/api/*', '/cv/*'] } },
    { assets: { ...worker.assets, runWorkerFirst: ['/', '/api', '/cv/*'] } },
  ]) {
    assert.throws(() => verifiedDatabase(withWorker(change)), /Worker/u)
  }
})

test('requires the named D1 binding, a database name and a valid UUID', () => {
  const valid = worker.env[binding]

  for (const change of [{ type: 'kv' }, { name: ' ' }, { id: undefined }, { id: 'invalid' }, { id: [valid.id] }]) {
    const env = { ...worker.env, [binding]: { ...valid, ...change } }
    assert.throws(() => verifiedDatabase(withWorker({ env })), /D1/u)
  }

  const env = { ...worker.env, [binding]: undefined, OTHER: valid }
  assert.throws(() => verifiedDatabase(withWorker({ env })), /D1/u)
})

test('checks the bindings used by the published Worker', () => {
  for (const change of [
    { ASSETS: undefined },
    { AI: undefined },
    { EMAIL: undefined },
    { EMAIL: { ...worker.env.EMAIL, allowedSenderAddresses: ['other@example.test'] } },
    { EMAIL: { ...worker.env.EMAIL, destinationAddress: 'other@example.test' } },
    { RESEND_API_KEY: { type: 'secret' } },
    { CONTACT_FROM_EMAIL: { type: 'text', value: 'contact@marcodantonio.it' } },
    { MAIL_INBOX_DEV: { type: 'text', value: '1' } },
    { PUBLIC_RATE_LIMIT: undefined },
    { CONTACT_RATE_LIMIT: undefined },
    { CROWD: { ...worker.env.CROWD, worker: 'other' } },
    { CROWD: { type: 'durable-object', exportName: 'Missing' } },
  ]) {
    const env = { ...worker.env, ...change }
    assert.throws(() => verifiedDatabase(withWorker({ env })), /Worker/u)
  }
})

/** @param {Record<string, string>} files */
const migrate = (files) => checkMigrations(Object.keys(files), (name) => files[name] ?? '')

test('applies the site migrations and orders dependent statements in a fresh database', () => {
  assert.ok(checkMigrations() >= 2)
  const files = {
    '0002_child.sql': 'CREATE TABLE child(n REFERENCES example(id)); INSERT INTO child VALUES(1);',
    '0001_table.sql': 'CREATE TABLE example(id INTEGER PRIMARY KEY); INSERT INTO example VALUES(1);',
  }

  assert.equal(migrate(files), 2)
  assert.equal(migrate(files), 2)
})

test('requires nonempty, consecutive migrations starting at 0001', () => {
  for (const files of [[], ['init.sql'], ['0002_a.sql'], ['0001_a.sql', '0001_b.sql'], ['0001_a.sql', '0003_b.sql']]) {
    assert.throws(() => checkMigrations(files, () => 'SELECT 1;'), /sequence/u)
  }

  assert.throws(() => migrate({ '0001_empty.sql': '  ' }), /0001_empty.sql/u)
})

test('rejects invalid SQL, external databases and broken foreign keys, even on empty tables', () => {
  const child = 'CREATE TABLE child(parent_id INTEGER REFERENCES parent(id));'

  for (const sql of [
    'CREATE TABLE sample(id);\0INVALID SQL;',
    'INVALID SQL;',
    'BEGIN;',
    'PRAGMA ignore_check_constraints = ON; CREATE TABLE items(n CHECK(n>0)); INSERT INTO items VALUES (-1);',
    'CREATE TABLE parent(id INTEGER);' + child,
    "ATTACH DATABASE ':memory:' AS other;",
    child,
    'CREATE TABLE parent(id INTEGER PRIMARY KEY);' + child + 'INSERT INTO child VALUES (42);',
  ]) {
    assert.throws(
      () => migrate({ '0001_bad.sql': sql }),
      (error) => error instanceof Error && error.message.includes('0001_bad.sql') && !error.message.includes(sql)
    )
  }
})

test('development shares only the public identity with the Worker configuration', async () => {
  const identity = astro.vite.plugins?.find((plugin) => plugin.name === 'public-identity')
  assert.equal(identity?.apply, 'serve')
  const root = new URL('../../', import.meta.url)
  const file = (name) => fileURLToPath(new URL(name, root))
  assert.match(await identity.load(file('src/site-identity.ts')), /SITE_URL/u)

  for (const name of ['cloudflare.config.ts', '.dev.vars.synthetic', 'src/site-identity.ts.bak']) {
    assert.equal(identity.load(file(name)), undefined)
  }
})
