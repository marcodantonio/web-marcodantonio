import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { hash } from 'node:crypto'
import { Buffer } from 'node:buffer'
import {
  existsSync,
  mkdtempDisposableSync,
  readFileSync,
  readdirSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { after, test } from 'node:test'

const directory = mkdtempDisposableSync(join(tmpdir(), 'd1-restore-'))
after(() => directory.remove())
const cwd = realpathSync(directory.path)
const file = join(cwd, 'synthetic-only.sql')
const script = join(import.meta.dirname, 'd1-restore.mjs')
const migrations = resolve(import.meta.dirname, '../../migrations')
const schema = readdirSync(migrations)
  .filter((name) => name.endsWith('.sql'))
  .sort()
  .map((name) => readFileSync(join(migrations, name), 'utf8'))
  .join('\n')

// Exercise a child before its parent, with SQL keywords inside a value.
const dump = `PRAGMA defer_foreign_keys=TRUE;
BEGIN;
${schema}
CREATE TABLE _cf_metadata(id INTEGER PRIMARY KEY, parent REFERENCES _cf_metadata(id), name TEXT);
INSERT INTO _cf_metadata VALUES(2, 1, 'synthetic-only ATTACH; VACUUM INTO; load_extension');
INSERT INTO _cf_metadata VALUES(1, NULL, 'parent');
COMMIT;`

/** @param {string[]} args @param {string[]} [options] */
function run(args, options = []) {
  const result = spawnSync(process.execPath, [...options, script, ...args], { cwd, env: {}, encoding: 'utf8' })
  assert.ifError(result.error)
  assert.doesNotMatch(result.stdout + result.stderr, /synthetic-only/u)

  return result
}

/** @param {string} sql @param {RegExp} reason */
function reject(sql, reason) {
  writeFileSync(file, sql)
  const result = run(['--file', file])
  assert.equal(result.status, 1)
  assert.equal(result.stdout, '')
  assert.match(result.stderr, reason)
}

test('restores all project migrations and synthetic rows with read permissions only', () => {
  writeFileSync(file, dump)
  const result = run(
    ['--file', file],
    [
      '--permission',
      '--allow-fs-read=' + join(import.meta.dirname, 'd1-sql-tokens.mjs'),
      `--allow-fs-read=${migrations}`,
      `--allow-fs-read=${file}`,
    ]
  )
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /D1 restore passed/u)
  assert.equal(readFileSync(file, 'utf8'), dump)
})

test('accepts a line break before a column separator as produced by SQLite ALTER TABLE', () => {
  const formatted = dump.replace(/(^CREATE TABLE [^\n]+\n[^,\n]+),/mu, '$1\n,')
  assert.notEqual(formatted, dump)
  writeFileSync(file, formatted)
  assert.equal(run(['--file', file]).status, 0)
})

test('validates existing rows when adding a column with a check constraint', () => {
  const alter = 'ALTER TABLE _cf_metadata ADD COLUMN revision INTEGER DEFAULT 1 CHECK (revision > 0);'
  writeFileSync(file, dump + alter)
  assert.equal(run(['--file', file]).status, 0)
  reject(dump + alter.replace('DEFAULT 1', 'DEFAULT 0'), /SQL/u)
})

test('requires one explicit local regular SQL file and rejects links', () => {
  writeFileSync(file, dump)
  writeFileSync(join(cwd, 'other.txt'), dump)
  symlinkSync(file, join(cwd, 'link.sql'))
  symlinkSync(cwd, join(cwd, 'redirect'))

  for (const args of [
    [],
    ['--file'],
    ['--file', file, '--file', file],
    ['--file', 'other.txt'],
    ['--file', 'link.sql'],
    ['--file', 'redirect/synthetic-only.sql'],
    ['--file', 'https://invalid.test/export.sql'],
  ]) {
    const result = run(args)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /^D1 restore .*file/iu)
  }
})

test('rejects empty, malformed and truncated exports without printing SQL or paths', () => {
  for (const sql of ['', 'SELECT * FROM "synthetic-only";', dump + '\0SELECT 1;', dump + 'BEGIN;']) {
    reject(sql, /SQL|transaction/u)
  }
})

test('checks definitions as well as missing and unexpected objects', () => {
  reject('CREATE TABLE _cf_metadata(id);', /schema/u)
  // A later migration can drop the first index, so remove the last one.
  const index = [...dump.matchAll(/^CREATE (?:UNIQUE )?INDEX .*?;/gmu)].at(-1)
  assert.ok(index)
  reject(dump.replace(index[0], ''), /schema/u)
  reject(`${dump} ALTER TABLE visit_events ADD COLUMN drift TEXT;`, /schema/u)
  reject(dump + 'CREATE VIEW _cf_extra AS SELECT 1;', /schema/u)
})

test('checks foreign keys after all inserts, even when enforcement was off', () => {
  reject(dump + 'PRAGMA foreign_keys=OFF; DELETE FROM _cf_metadata WHERE id=1;', /foreign key/u)
  reject(dump + 'CREATE TABLE _cf_KV(id REFERENCES missing(id));', /foreign key/u)
})

test('runs integrity_check on the restored rows', () => {
  // The CHECK passes on insert, then fails after the rowid changes.
  reject(
    dump +
      'CREATE TABLE _cf_KV(n CHECK(n=last_insert_rowid())); INSERT INTO _cf_KV(rowid,n) VALUES(42,last_insert_rowid());',
    /integrity/u
  )
})

test('SQLite blocks file operations even without Node permission flags', () => {
  const target = join(cwd, 'unexpected.db')

  for (const sql of [
    "ATTACH ':memory:' AS other;",
    "AtTaCh /* comment */ DATABASE 'unexpected.db' AS other;",
    "VACUUM INTO 'unexpected.db';",
    "VACUUM INTO 'unexpected' || '.db';",
    "SELECT load_extension('unexpected.db');",
    'PRAGMA temp_store=FILE;',
    'PRAGMA writable_schema=ON;',
    'CREATE TEMP TABLE hidden(id);',
  ]) {
    reject(dump + sql, /SQL/u)
    assert.equal(existsSync(target), false)
  }
})

test('allows SQLite internal catalog access during table renames without allowing temporary tables', () => {
  writeFileSync(
    file,
    dump + 'ALTER TABLE _cf_metadata RENAME TO history_copy; ALTER TABLE history_copy RENAME TO _cf_metadata;'
  )
  assert.equal(run(['--file', file]).status, 0)
  reject(dump + 'CREATE TEMP TABLE hidden(id);', /SQL/u)
})

test('checks the complete ordered migration history when the export includes a ledger', () => {
  const names = readdirSync(migrations)
    .filter((name) => name.endsWith('.sql'))
    .sort()
  const ledger = 'CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY, name TEXT);'
  const rows = names.map((name) => `INSERT INTO d1_migrations(name) VALUES('${name}');`)
  const valid = schema + ledger + rows.join('\n')
  writeFileSync(file, valid)
  assert.equal(run(['--file', file]).status, 0)
  reject(schema + ledger, /migration history/u)
  reject(valid + rows[0], /migration history/u)
  reject(valid + "UPDATE d1_migrations SET name = 'synthetic-only' WHERE id = 1;", /migration history/u)

  if (rows.length > 1) {
    reject(schema + ledger + rows.toReversed().join('\n'), /migration history/u)
  }
})

test('reads each application table, keeps counts private and accepts an export without a ledger', async () => {
  const { inspectRestore } = await import('./d1-restore.mjs')
  writeFileSync(file, dump)
  const { applicationTableCount, canary } = inspectRestore(file)
  assert.ok(applicationTableCount > 0)
  assert.equal(Object.keys(canary).length, applicationTableCount)
  assert.ok(Object.values(canary).every((count) => Number.isSafeInteger(count) && count >= 0))
  assert.ok(!Object.hasOwn(canary, '_cf_metadata'))
  const result = run(['--file', file])
  assert.equal(result.stdout.trim(), 'D1 restore passed in memory.')
})

test('rejects invalid UTF-8 even in trailing SQL comments', () => {
  writeFileSync(file, Buffer.concat([Buffer.from(schema + '\n-- '), Buffer.from([0xff])]))
  const result = run(['--file', file])
  assert.equal(result.status, 1)
  assert.match(result.stderr, /SQL/u)
})

test('a local restore reports the same ordered migration chain and digest as preflight', async () => {
  const { inspectRestore } = await import('./d1-restore.mjs')
  const { baseline } = await import('./d1-preflight-schema.mjs')
  writeFileSync(file, dump)
  const restored = inspectRestore(file)
  const expected = baseline()
  assert.deepEqual(restored.migrations, expected.names)
  assert.match(restored.migrationDigest, /^[a-f0-9]{64}$/u)
  assert.equal(restored.migrationDigest, expected.digest)
  assert.equal(restored.applicationTableCount, expected.application.filter(({ type }) => type === 'table').length)
})

test('the offline inspector validates integrity before handing data to site checks and always closes SQLite', async () => {
  const { withLocalRestore } = await import('./d1-restore.mjs')
  writeFileSync(file, dump + 'BEGIN;')
  assert.throws(() => withLocalRestore(file, () => assert.fail('unchecked dump')), /unfinished transaction/u)
  writeFileSync(file, dump)
  let connection
  assert.throws(
    () =>
      withLocalRestore(file, (db) => {
        connection = db
        throw new Error('site rejection')
      }),
    /site rejection/u
  )
  assert.equal(connection.isOpen, false)
})

test('pins the exact export bytes before executing SQL and keeps the digest private', () => {
  const digest = hash('sha256', dump)
  const args = ['--file', file, '--sha256', digest]
  writeFileSync(file, dump)
  const good = run(args)
  assert.equal(good.status, 0, good.stderr)
  assert.equal(good.stdout.trim(), 'D1 restore passed in memory.')

  for (const changed of [dump + '\n', 'invalid synthetic-only SQL']) {
    writeFileSync(file, changed)
    const result = run(args)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /digest mismatch/u)
    assert.ok(!result.stderr.includes(digest))
    assert.equal(result.stdout, '')
  }

  writeFileSync(file, dump)

  for (const extra of [['--sha256'], ['--sha256', 'x'], ['--sha256', digest, '--sha256', digest]]) {
    assert.equal(run(['--file', file, ...extra]).status, 1)
  }
})
