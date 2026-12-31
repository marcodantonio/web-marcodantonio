import { hash } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { DatabaseSync, constants } from 'node:sqlite'
import { isDeepStrictEqual } from 'node:util'
import { sqlTokens } from './d1-sql-tokens.mjs'

const migrations = resolve(import.meta.dirname, '../../migrations')
const pragmas = new Set([
  'foreign_keys',
  'defer_foreign_keys',
  'integrity_check',
  // SQLite checks existing rows when ALTER TABLE adds a constrained column.
  'quick_check',
  'foreign_key_check',
  'foreign_key_list',
])
const forbidden = new Set([constants.SQLITE_ATTACH, constants.SQLITE_DETACH, constants.SQLITE_CREATE_VTABLE])

/** Only controlled errors may cross the command boundary. */
class RestoreError extends Error {}

/** Confine SQL to the in-memory database. @param {DatabaseSync} db */
export function restrictSql(db) {
  db.exec('PRAGMA temp_store=MEMORY; PRAGMA trusted_schema=OFF')
  // SQLite also authorizes VACUUM INTO as ATTACH. No SQL-controlled file names.
  db.setAuthorizer((action, name, argument, database) => {
    // ALTER TABLE RENAME checks and updates this catalog even when temp is empty.
    const internalCatalog =
      name === 'sqlite_temp_master' && (action === constants.SQLITE_READ || action === constants.SQLITE_UPDATE)
    const denied =
      (database === 'temp' && !internalCatalog) ||
      forbidden.has(action) ||
      (action === constants.SQLITE_PRAGMA && !pragmas.has(name?.toLowerCase() ?? '')) ||
      (action === constants.SQLITE_FUNCTION && argument?.toLowerCase() === 'load_extension')

    return denied ? constants.SQLITE_DENY : constants.SQLITE_OK
  })
}

/** Read the bytes used for both execution and the preflight digest. @param {string} file */
export function readSqlFile(file) {
  if (!lstatSync(file).isFile() || realpathSync(file) !== resolve(file)) {
    throw new RestoreError('could not read a local SQL file')
  }

  const bytes = readFileSync(file)
  const sql = new TextDecoder('utf-8', { fatal: true }).decode(bytes)

  if (!sql.trim() || sql.includes('\0')) {
    throw new RestoreError('has empty or truncated SQL')
  }

  return { bytes, sql }
}

/** Compare the DDL stored by SQLite, including constraints, indexes, views and triggers. @param {DatabaseSync} db */
function schema(db) {
  return db
    .prepare(
      `SELECT type, name, sql FROM main.sqlite_schema
    WHERE sql IS NOT NULL AND NOT (type = 'table' AND (
      lower(name) IN ('_cf_kv', '_cf_metadata', 'd1_migrations', 'sqlite_sequence') OR name GLOB 'sqlite_stat[0-9]'
    )) ORDER BY type, name`
    )
    .all()
    .map(({ type, name, sql }) => {
      if (typeof sql !== 'string') {
        throw new Error('Missing D1 definition')
      }

      // ALTER TABLE can move commas onto a new line. Preserve values and token boundaries.
      return { type, name, tokens: [...sqlTokens(sql)] }
    })
}

// foreign_key_check alone misses empty child tables with an absent parent.
const missingParent = `SELECT 1 FROM main.sqlite_schema AS child, pragma_foreign_key_list(child.name) AS fk
  WHERE child.type = 'table' AND NOT EXISTS (
    SELECT 1 FROM main.sqlite_schema WHERE type = 'table' AND name = fk."table" COLLATE NOCASE
  )`

/** Validate after the entire import, including exports with children first. @param {DatabaseSync} db */
export function assertDatabaseIntegrity(db) {
  if (db.isTransaction) {
    throw new RestoreError('has an unfinished transaction')
  }

  if (db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok') {
    throw new RestoreError('failed the integrity check')
  }

  if (db.prepare('PRAGMA foreign_key_check').get() || db.prepare(missingParent).get()) {
    throw new RestoreError('failed the foreign key check')
  }
}

/** SQL dumps can omit provider metadata. An included ledger must match this revision.
 * @param {DatabaseSync} db @param {string[]} names
 */
export function assertRestoreHistory(db, names) {
  const ledger = db
    .prepare("SELECT 1 FROM main.sqlite_schema WHERE type='table' AND name='d1_migrations' COLLATE NOCASE")
    .get()

  if (!ledger) {
    return
  }

  const history = db
    .prepare('SELECT name FROM main.d1_migrations ORDER BY id')
    .all()
    .map((row) => row.name)

  if (!isDeepStrictEqual(history, names)) {
    throw new RestoreError('has incompatible migration history')
  }
}

/** Count only tables from the checked local schema. No row or count goes to stdout.
 * @param {DatabaseSync} db @param {string[]} tables
 */
export function countTables(db, tables) {
  /** @type {Array<[string, number]>} */
  const counts = []

  for (const name of tables) {
    const identifier = '"' + name.replaceAll('"', '""') + '"'
    const count = db.prepare('SELECT COUNT(*) AS n FROM main.' + identifier).get()?.n

    if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) {
      throw new RestoreError('could not read an application table')
    }

    counts.push([name, count])
  }

  return Object.fromEntries(counts)
}

/**
 * Preflight and restore replay and fingerprint the same bytes in ledger order.
 * @param {DatabaseSync} db
 * @param {number} [count] Stop after this number of files.
 */
export function loadMigrationBaseline(db, count) {
  const names = readdirSync(migrations)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .slice(0, count)
  restrictSql(db)
  const digests = names.map((name) => {
    const { bytes, sql } = readSqlFile(join(migrations, name))
    db.exec(sql)

    return hash('sha256', bytes)
  })
  assertDatabaseIntegrity(db)

  if (!names.length || db.prepare("SELECT 1 FROM main.sqlite_schema WHERE name='d1_migrations' COLLATE NOCASE").get()) {
    throw new RestoreError('has an invalid migration baseline')
  }

  const digest = digests.length === 1 ? digests[0] : hash('sha256', JSON.stringify({ names, digests }))

  return { names, digest }
}

/**
 * Inspect each export in an isolated in-memory connection.
 * @template T
 * @param {string} file
 * @param {(db: DatabaseSync) => T} inspect
 * @param {string} [expectedDigest]
 */
export function withLocalRestore(file, inspect, expectedDigest) {
  const db = new DatabaseSync(':memory:', {
    allowExtension: false,
    defensive: true,
    enableForeignKeyConstraints: false,
  })

  try {
    restrictSql(db)
    const { bytes, sql } = readSqlFile(file)

    if (expectedDigest !== undefined && hash('sha256', bytes) !== expectedDigest) {
      throw new RestoreError('export digest mismatch')
    }

    db.exec(sql)
    assertDatabaseIntegrity(db)

    return inspect(db)
  } finally {
    db.close()
  }
}

/** Rehearse a trusted SQL export without creating local D1 state. @param {string} file @param {string} [expectedDigest] */
export function inspectRestore(file, expectedDigest) {
  const baseline = new DatabaseSync(':memory:', { allowExtension: false, defensive: true })

  try {
    const { names, digest } = loadMigrationBaseline(baseline)
    const expected = schema(baseline)
    const tables = expected.flatMap(({ type, name }) => (type === 'table' && typeof name === 'string' ? [name] : []))

    if (!tables.length) {
      throw new RestoreError('has no reference schema')
    }

    return withLocalRestore(
      file,
      (db) => {
        if (!isDeepStrictEqual(schema(db), expected)) {
          throw new RestoreError('does not match the migration schema')
        }

        assertRestoreHistory(db, names)

        return {
          migrations: names,
          migrationDigest: digest,
          applicationTableCount: tables.length,
          canary: countTables(db, tables),
        }
      },
      expectedDigest
    )
  } catch (error) {
    // SQLite and filesystem errors can include the export path or private SQL.
    throw error instanceof RestoreError ? error : new RestoreError('could not read or apply a local SQL file')
  } finally {
    baseline.close()
  }
}

/** @param {string[]} args */
function verify(args) {
  const [option, file, digestOption, digest] = args
  const pinned = args.length === 4 && digestOption === '--sha256' && /^[a-f0-9]{64}$/u.test(digest)

  if (
    (args.length !== 2 && !pinned) ||
    option !== '--file' ||
    !file?.endsWith('.sql') ||
    /^-|^\/\/|[:\\]/u.test(file)
  ) {
    return 'requires --file <local-export.sql>'
  }

  try {
    inspectRestore(file, digest)

    return null
  } catch (error) {
    return error instanceof RestoreError ? error.message : 'could not read or apply a local SQL file'
  }
}

if (import.meta.main) {
  const error = verify(process.argv.slice(2))

  if (error) {
    console.error(`D1 restore ${error}.`)
    process.exitCode = 1
  } else {
    console.log('D1 restore passed in memory.')
  }
}
