import assert from 'node:assert/strict'
import childProcess from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { targets } from './d1-bindings.mjs'
import * as preflight from './d1-preflight.mjs'

const { buildPreflightArtifact, parseArguments, parseBookmark } = preflight

const database = targets.production()
const options = { target: 'production', environment: 'production', database: database.name }
const list = [{ name: database.name, uuid: database.id }]
const result = (columns, rows) => [{ results: { columns, rows } }]
const catalog = (rows) => result(['type', 'name', 'sql'], rows)
const ledger = ['table', 'd1_migrations', 'CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY, name TEXT)']
const directory = resolve(import.meta.dirname, '../../migrations')
const names = readdirSync(directory)
  .filter((name) => name.endsWith('.sql'))
  .sort()

function mockReads(t) {
  const replies = []
  const mock = t.mock.method(childProcess, 'spawnSync', (_program, args) => {
    assert.ok(replies.length, 'unexpected D1 request')
    assert.ok(['list', 'raw', 'time-travel'].includes(args[2]))

    if (args[2] !== 'list') {
      assert.ok(args.includes(database.id))
    }

    return { status: 0, stdout: JSON.stringify(replies.shift()) }
  })
  syncBuiltinESMExports()
  t.after(() => {
    mock.mock.restore()
    syncBuiltinESMExports()
  })

  return (...responses) => {
    replies.splice(0, replies.length, ...responses)

    return buildPreflightArtifact(options)
  }
}

function application(files = names) {
  const db = new DatabaseSync(':memory:')

  try {
    for (const name of files) {
      db.exec(readFileSync(join(directory, name), 'utf8'))
    }

    return db
      .prepare('SELECT type, name, sql FROM sqlite_master ORDER BY type, name')
      .all()
      .map(({ type, name, sql }) => [type, name, sql])
  } finally {
    db.close()
  }
}

test('defaults to the actual binding and rejects ambiguous or mismatched targets before any read', (t) => {
  mockReads(t)
  const args = ['--target=production', '--env', 'production']
  assert.deepEqual(parseArguments(args), options)

  for (const flags of [['--env=production'], ['--target=production'], ['--db='], ['--db=--env'], ['--extra']]) {
    assert.throws(() => parseArguments([...args, ...flags]))
  }

  assert.throws(() => buildPreflightArtifact({ ...options, environment: 'local' }), /binding|environment|--env/u)
  assert.throws(() => buildPreflightArtifact({ ...options, database: 'other' }), /binding|configured/u)

  if (Object.hasOwn(targets, 'staging')) {
    assert.equal(parseArguments(['--target=staging', '--env=staging']).database, targets.staging().name)
  } else {
    assert.throws(() => parseArguments(['--target=staging', '--env=staging']))
  }
})

test('requires a single matching UUID and refuses ambiguous or failed recovery bookmarks', (t) => {
  const inspect = mockReads(t)

  for (const invalid of [
    [],
    [...list, ...list],
    [{ ...list[0], id: 'different' }],
    [{ ...list[0], success: false }],
    [...list, null],
  ]) {
    assert.throws(() => inspect(invalid), /D1|Cloudflare/u)
  }

  for (const invalid of [
    { bookmark: 'a', result: { bookmark: 'a' } },
    { bookmark: 'a b' },
    { result: { bookmark: 'x', errors: ['hidden'] } },
    [{ bookmark: 'a' }, { bookmark: 'b' }],
  ]) {
    assert.throws(() => parseBookmark(JSON.stringify(invalid)), /bookmark|failed/u)
  }

  assert.equal(parseBookmark('{"result":{"bookmark":"one"}}'), 'one')
})

test('only a successful, unambiguous schema read can classify an empty target', (t) => {
  const inspect = mockReads(t)
  const empty = catalog([])

  for (const invalid of [
    [{ ...empty[0], errors: ['hidden'] }],
    [...empty, ...empty],
    result(['wrong'], []),
    result(['type', 'name', 'name'], []),
  ]) {
    assert.throws(() => inspect(list, invalid), /failed|projection|malformed|one result/u)
  }

  const bookmark = { bookmark: 'abc' }
  assert.equal(inspect(list, empty, bookmark).classification, 'empty')

  for (const rows of [
    [ledger, ledger],
    [['table', '_cf_KV', ' ']],
    [
      ['table', '_cf_KV', 'CREATE TABLE _cf_KV(k)'],
      ['table', '_cf_kv', 'CREATE TABLE _cf_kv(k)'],
    ],
  ]) {
    assert.throws(() => inspect(list, catalog(rows), result(['name'], []), bookmark), /schema|definition|duplicate/iu)
  }
})

test('checks the complete local migration chain against the remote catalog and history', (t) => {
  const inspect = mockReads(t)
  const rows = [...application(), ledger].sort((a, b) =>
    a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1
  )
  const history = result(
    ['name'],
    names.map((name) => [name])
  )
  const bookmark = { bookmark: 'recovery' }
  const artifact = inspect(list, catalog(rows), history, bookmark)
  assert.equal(artifact.classification, 'aligned')
  assert.equal(artifact.databaseId, database.id)
  assert.equal(artifact.configuredDatabaseId, database.id)
  assert.equal(artifact.migration, names.at(-1))
  assert.deepEqual(artifact.migrations, names)
  assert.deepEqual(artifact.migrationHistory, names)
  assert.ok(artifact.applicationTableCount > 0)
  assert.equal(artifact.bookmark, bookmark.bookmark)
  assert.throws(() => inspect(list, catalog(rows), result(['name'], [[null]]), bookmark), /invalid row|incompatible/u)
  const drift = rows.map(([type, name, sql]) =>
    type === 'table' && name !== 'd1_migrations' && !name.startsWith('sqlite_')
      ? [type, name, 'CREATE TABLE changed(id)']
      : [type, name, sql]
  )
  const reject = (schema, log) => {
    assert.throws(() => inspect(list, catalog(schema), log, bookmark), /incompatible/u)
  }

  reject(drift, history)
  reject(rows, result(['name'], [[names[0]], [names[0]]]))
  reject([ledger], history)
  // SQLite's ASCII-only folding keeps the Kelvin sign distinct from K.
  const lookalike = [['table', '_cf_\u212AV', 'CREATE TABLE _cf_\u212AV(k)']]

  assert.throws(() => inspect(list, catalog(lookalike), bookmark), /incompatible/u)

  if (names.length > 1) {
    reject(
      rows,
      result(
        ['name'],
        names.toReversed().map((name) => [name])
      )
    )
  }

  const visits = new Set(['visit_events', 'idx_visit_events_at', 'idx_visit_events_visitor'])
  const previous = rows.filter(([, name]) => !visits.has(name))

  if (previous.length !== rows.length) {
    reject(previous, history)
    for (const name of visits) {
      if (rows.some(([, key]) => key === name))
        reject(
          rows.filter(([, key]) => key !== name),
          history
        )
    }
  }
})

test('a database that stopped at an earlier migration can receive the rest', (t) => {
  const applied = names.slice(0, -1)

  if (applied.length === 0) {
    return
  }

  const inspect = mockReads(t)
  const order = (/** @type {string[]} */ [type, name]) => type + ':' + name
  const rows = [...application(applied), ledger].sort((a, b) => (order(a) < order(b) ? -1 : 1))
  const history = result(
    ['name'],
    applied.map((name) => [name])
  )
  const artifact = inspect(list, catalog(rows), history, { bookmark: 'recovery' })
  assert.equal(artifact.classification, 'pending')
  assert.deepEqual(artifact.migrationHistory, applied)
})

test('the offline and remote paths reject mismatched bindings before calling the provider', (t) => {
  mockReads(t)
  assert.equal(preflight.resolveConfiguredDatabase(options), database.id)

  for (const target of ['constructor', 'preview', '']) {
    assert.throws(() => preflight.resolveConfiguredDatabase({ ...options, target }), /target|binding/u)
  }

  assert.throws(() => preflight.resolveConfiguredDatabase({ ...options, database: 'wrong' }), /configured|binding/u)
})

test('local inspection reads only the local catalog without a provider lookup or bookmark', (t) => {
  const calls = []
  const mock = t.mock.method(childProcess, 'spawnSync', (_program, args) => {
    calls.push(args)

    return { status: 0, stdout: JSON.stringify(catalog([])) }
  })
  syncBuiltinESMExports()
  t.after(() => {
    mock.mock.restore()
    syncBuiltinESMExports()
  })
  const report = preflight.inspectLocalSchema()
  assert.equal(report.classification, 'empty')
  assert.deepEqual(report.migrations, names)
  assert.equal(calls.length, 1)
  assert.equal(calls[0][2], 'raw')
  assert.ok(calls[0].includes('--local'))
})
