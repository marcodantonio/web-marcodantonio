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

/** @param {DatabaseSync} db @param {string[]} files */
function load(db, files) {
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

  for (const file of files) {
    if (!lstatSync(file).isFile() || realpathSync(file) !== resolve(file)) {
      throw new Error('Invalid local file')
    }

    const sql = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file))

    if (!sql.trim() || sql.includes('\0')) {
      throw new Error('Empty or truncated SQL')
    }

    db.exec(sql)
  }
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

/** Only for a trusted local SQL export. @param {string[]} args */
function verify(args) {
  const [option, file] = args

  if (args.length !== 2 || option !== '--file' || !file?.endsWith('.sql') || /^-|^\/\/|[:\\]/u.test(file)) {
    return 'requires --file <local-export.sql>'
  }

  const baseline = new DatabaseSync(':memory:', { allowExtension: false, defensive: true })
  // Exports may put children before parents. Validate references after the complete import.
  const db = new DatabaseSync(':memory:', {
    allowExtension: false,
    defensive: true,
    enableForeignKeyConstraints: false,
  })

  try {
    const names = readdirSync(migrations)
      .filter((name) => name.endsWith('.sql'))
      .sort()
    load(
      baseline,
      names.map((name) => join(migrations, name))
    )
    const expected = schema(baseline)

    if (!expected.some((row) => row.type === 'table')) {
      return 'has no reference schema'
    }

    load(db, [file])

    if (baseline.isTransaction || db.isTransaction) {
      return 'has an unfinished transaction'
    }

    if (db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok') {
      return 'failed the integrity check'
    }

    if (db.prepare('PRAGMA foreign_key_check').get() || db.prepare(missingParent).get()) {
      return 'failed the foreign key check'
    }

    return isDeepStrictEqual(schema(db), expected) ? null : 'does not match the migration schema'
  } catch {
    // SQLite and filesystem errors can include the export path or private SQL.
    return 'could not read or apply a local SQL file'
  } finally {
    db.close()
    baseline.close()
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
