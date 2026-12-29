import { spawnSync } from 'node:child_process'
import process from 'node:process'
import assert from 'node:assert/strict'
import {
  chmodSync,
  lstatSync,
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { test } from 'node:test'
import { targets } from '../backup.mjs'
import { backup, downloadD1Export, publishVerifiedExport } from './d1-backup.mjs'

const fixture = 'synthetic-only'
const auth = { CLOUDFLARE_ACCOUNT_ID: 'account-1', CLOUDFLARE_API_TOKEN: fixture }
const options = { accountId: 'account-1', apiToken: fixture, databaseId: 'database', pollIntervalMs: 1 }
const signed = 'https://export.test/file.sql?private'
const complete = () => Response.json({ success: true, result: { status: 'complete', result: { signed_url: signed } } })
const args = (path, target = 'production') => ['--target', target, '--out-dir', path]
const migrations = resolve(import.meta.dirname, '../../migrations')
const schema = readdirSync(migrations)
  .filter((name) => name.endsWith('.sql'))
  .sort()
  .map((name) => readFileSync(join(migrations, name), 'utf8'))
  .join('\n')

function directory(t) {
  const temp = mkdtempDisposableSync(join(realpathSync(tmpdir()), 'd1-backup-'))
  t.after(() => temp.remove())

  return temp.path
}

test('polls the configured database and sends no credentials to the signed address', async (t) => {
  const dir = directory(t)
  const { name, id } = targets.production()
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    requests.push({ url, init })

    return url === signed ? new Response(schema) : complete()
  })
  const file = await backup(targets, args(dir), auth)
  assert.equal(requests.length, 2)
  assert.equal(requests[0].url, `https://api.cloudflare.com/client/v4/accounts/account-1/d1/database/${id}/export`)
  assert.equal(requests[0].init.headers.Authorization, 'Bearer ' + fixture)
  assert.equal(requests[1].init.headers, undefined)
  assert.equal(requests[1].init.redirect, 'error')
  assert.ok(file.startsWith(join(dir, name + '-production-')))
  assert.equal(lstatSync(file).mode & 0o777, 0o600)
  assert.equal(readFileSync(file, 'utf8'), schema)
  assert.equal(readdirSync(dir).length, 1)
})

test('permits staging only with a distinct configured binding', async (t) => {
  const dir = directory(t)
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url) =>
    url === signed ? new Response(schema) : complete()
  )

  if (!Object.hasOwn(targets, 'staging')) {
    await assert.rejects(backup(targets, args(dir, 'staging'), auth))
    assert.equal(fetchMock.mock.callCount(), 0)

    return
  }

  const staging = targets.staging()
  assert.notEqual(staging.id, targets.production().id)
  const file = await backup(targets, args(dir, 'staging'), auth)
  assert.ok(fetchMock.mock.calls[0].arguments[0].endsWith('/' + staging.id + '/export'))
  assert.ok(file.startsWith(join(dir, staging.name + '-staging-')))
})

test('rejects ambiguous targets, overrides, missing credentials and unsafe paths before fetch', async (t) => {
  const dir = directory(t)
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('unexpected network')
  })
  const link = join(dir, 'link')
  const inner = join(dir, 'inner')
  mkdirSync(inner, { mode: 0o700 })
  mkdirSync(join(inner, 'child'), { mode: 0o700 })
  symlinkSync(inner, link)

  for (const argv of [
    [],
    ['--target', 'production'],
    args(dir, 'local'),
    args(dir, 'constructor'),
    [...args(dir), '--target', 'production'],
    [...args(dir), '--db', 'override'],
    args(link),
    args(join(link, 'child')),
    args(relative(process.cwd(), dir)),
    args(import.meta.dirname),
  ]) {
    await assert.rejects(backup(targets, argv, auth))
  }

  await assert.rejects(backup(targets, args(dir), {}))
  await assert.rejects(
    backup({ production: () => ({ name: '../outside', id: targets.production().id }) }, args(dir), auth)
  )
  await assert.rejects(backup({ production: () => ({ name: 'valid', id: 'invalid' }) }, args(dir), auth))
  chmodSync(inner, 0o755)
  await assert.rejects(backup(targets, args(inner), auth))
  mkdirSync(join(dir, '.git'))
  await assert.rejects(backup(targets, args(dir), auth))
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('never publishes invalid SQL or discloses paths or server errors', async (t) => {
  const dir = directory(t)
  const mock = t.mock.method(globalThis, 'fetch', async (url) =>
    url === signed ? new Response('CREATE TABLE private_data(id);') : complete()
  )
  await assert.rejects(backup(targets, args(dir), auth), { message: 'D1 backup failed.' })
  mock.mock.mockImplementation(async () => {
    throw new Error(signed + dir)
  })
  await assert.rejects(backup(targets, args(dir), auth), { message: 'D1 backup failed.' })
  assert.deepEqual(readdirSync(dir), [])
})

test('never replaces an existing backup or follows a destination symlink', async (t) => {
  const dir = directory(t)
  t.mock.timers.enable({ apis: ['Date'], now: 1700000000000 })
  const file = join(dir, targets.production().name + '-production-1700000000000.sql')
  const original = join(dir, 'original')
  writeFileSync(original, 'unchanged')
  symlinkSync(original, file)
  t.mock.method(globalThis, 'fetch', async (url) => (url === signed ? new Response(schema) : complete()))
  await assert.rejects(backup(targets, args(dir), auth))
  assert.ok(lstatSync(file).isSymbolicLink())
  assert.equal(readFileSync(original, 'utf8'), 'unchanged')
  assert.equal(readdirSync(dir).length, 2)
})

test('forwards bookmarks and bounds polling, download and provider errors', async (t) => {
  const bodies = []
  const mock = t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url === signed) {
      return new Response('sql')
    }

    bodies.push(JSON.parse(init.body))

    return bodies.length === 1
      ? Response.json({ success: true, result: { status: 'active', at_bookmark: 'next' } })
      : complete()
  })
  assert.equal(await downloadD1Export(options), 'sql')
  assert.deepEqual(bodies, [{ output_format: 'polling' }, { output_format: 'polling', current_bookmark: 'next' }])
  mock.mock.mockImplementation(async () => new Response('private', { status: 502 }))
  await assert.rejects(downloadD1Export(options), /HTTP 502/u)
  mock.mock.mockImplementation(async () => Response.json({ success: true, result: { status: 'active' } }))
  await assert.rejects(downloadD1Export({ ...options, maxPolls: 1 }), /did not finish in time/u)
  mock.mock.mockImplementation(async (url) => (url === signed ? new Promise(() => {}) : complete()))
  await assert.rejects(downloadD1Export({ ...options, timeoutMs: 25 }), /did not finish in time/u)
})

test('handles a destination created during download without replacing it', async (t) => {
  const dir = directory(t)
  t.mock.timers.enable({ apis: ['Date'], now: 1700000000000 })
  const existing = join(dir, targets.production().name + '-production-1700000000000.sql')
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url === signed) {
      writeFileSync(existing, 'keep')

      return new Response(schema)
    }

    return complete()
  })
  await assert.rejects(backup(targets, args(dir), auth))
  assert.equal(readFileSync(existing, 'utf8'), 'keep')
  assert.equal(readdirSync(dir).length, 1)
})

test('never uses production as a fallback for staging', async (t) => {
  const dir = directory(t)
  const mock = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('unexpected network')
  })
  await assert.rejects(
    backup({ production: targets.production, staging: targets.production }, args(dir, 'staging'), auth)
  )
  assert.equal(mock.mock.callCount(), 0)
})

test('the CLI reports only a generic failure on provider errors', (t) => {
  const dir = directory(t)
  const script = resolve(import.meta.dirname, '../backup.mjs')
  const mock = "globalThis.fetch = () => Promise.reject(new Error('synthetic-only private response'))"
  const result = spawnSync(
    process.execPath,
    ['--import', 'data:text/javascript,' + encodeURIComponent(mock), script, ...args(dir)],
    { encoding: 'utf8', env: auth }
  )
  assert.equal(result.status, 1)
  assert.equal(result.stdout, '')
  assert.match(result.stderr, /D1 backup failed/u)
  assert.ok(!result.stderr.includes(dir))
  assert.ok(!result.stderr.includes('synthetic-only'))
})

test('refuses a private directory replaced while the export is pending', async (t) => {
  const parent = directory(t)
  const dir = join(parent, 'target')
  mkdirSync(dir, { mode: 0o700 })
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url === signed) {
      renameSync(dir, join(parent, 'previous'))
      mkdirSync(dir, { mode: 0o700 })

      return new Response(schema)
    }

    return complete()
  })
  await assert.rejects(backup(targets, args(dir), auth))
  assert.deepEqual(readdirSync(dir), [])
})

test('rejects contradictory export responses before downloading the file', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => complete())
  const result = { status: 'complete', result: { signed_url: signed } }

  for (const payload of [
    { success: true, errors: [{ message: fixture }], result },
    { success: true, result: { ...result, error: fixture } },
    { success: true, result: { ...result, result: { signed_url: signed, success: false } } },
    { success: true, result: { status: 'active', at_bookmark: 'invalid\nbookmark' } },
    { success: true, result: { status: 'unknown' } },
  ]) {
    mock.mock.resetCalls()
    mock.mock.mockImplementation(async (url) => (url === signed ? new Response(schema) : Response.json(payload)))
    await assert.rejects(downloadD1Export({ ...options, maxPolls: 2 }), /D1 export failed/u)
    assert.equal(mock.mock.callCount(), 1)
  }
})

test('never accepts a partial or NUL-truncated SQL download', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => complete())

  for (const file of [new Response(schema, { status: 206 }), new Response(schema + '\0more')]) {
    mock.mock.mockImplementation(async (url) => (url === signed ? file : complete()))
    await assert.rejects(downloadD1Export(options), /download failed/u)
  }
})

test('rejects a private SQL file replaced between verification and publication', (t) => {
  const dir = directory(t)
  const destination = join(dir, 'final.sql')

  function checkDirectory() {
    const temporary = readdirSync(dir).find((name) => name.startsWith('.d1-'))

    if (temporary) {
      const file = join(dir, temporary, 'export.sql')
      renameSync(file, file + '.old')
      writeFileSync(file, schema, { mode: 0o600 })
    }
  }

  assert.throws(() => publishVerifiedExport(destination, schema, checkDirectory), /changed during verification/u)
  assert.deepEqual(readdirSync(dir), [])
})

test('rejects a repository introduced during polling before publishing any SQL', async (t) => {
  const dir = directory(t)
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url !== signed) {
      return complete()
    }

    mkdirSync(join(dir, '.git'))

    return new Response(schema)
  })
  await assert.rejects(backup(targets, args(dir), auth))
  assert.deepEqual(readdirSync(dir), ['.git'])
})

test('checks the byte length of identity downloads without comparing compressed wire sizes', async (t) => {
  const sql = schema + '\n-- Café'
  const response = t.mock.method(globalThis, 'fetch', async () => complete())

  for (const length of [String(sql.length), '1', 'invalid']) {
    response.mock.mockImplementation(async (url) =>
      url === signed ? new Response(sql, { headers: { 'content-length': length } }) : complete()
    )
    await assert.rejects(downloadD1Export(options), /download failed/u)
  }

  for (const headers of [
    { 'content-length': String(new TextEncoder().encode(sql).length) },
    { 'content-encoding': 'gzip', 'content-length': '123' },
  ]) {
    response.mock.mockImplementation(async (url) => (url === signed ? new Response(sql, { headers }) : complete()))
    assert.equal(await downloadD1Export(options), sql)
  }
})
