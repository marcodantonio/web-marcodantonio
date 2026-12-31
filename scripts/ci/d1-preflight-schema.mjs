import { hash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { isDeepStrictEqual } from 'node:util'
import { loadMigrationBaseline } from './d1-restore.mjs'
import { readHistory, sqliteIdentifier, validateCatalog } from './d1-preflight-core.mjs'
import { sqlTokens } from './d1-sql-tokens.mjs'

/** Same ordered projection for the local baseline and the remote catalog. */
export const schemaQuery = 'SELECT type, name, sql FROM sqlite_master ORDER BY type, name'
const internalTables = new Set(['d1_migrations', '_cf_metadata', '_cf_kv', 'sqlite_sequence'])

/** @typedef {{ type: unknown, name: unknown, sql: unknown }} SchemaRow */

/** Preserve literal values and token boundaries. Never execute provider SQL. @param {SchemaRow[]} rows */
export function snapshot(rows) {
  validateCatalog(rows)
  const objects = rows.map(({ type, name, sql }) => {
    if (typeof name !== 'string' || typeof type !== 'string') {
      throw new Error('Invalid D1 schema object')
    }

    if (type === 'index' && sql === null && /^sqlite_autoindex_.*_[1-9]\d*$/su.test(name)) {
      return { type, name, tokens: null, internal: true }
    }

    if (typeof sql !== 'string' || !sql.trim()) {
      throw new Error('Missing D1 definition')
    }

    const internal = type === 'table' && (internalTables.has(sqliteIdentifier(name)) || /^sqlite_stat\d+$/u.test(name))

    return { type, name, tokens: [...sqlTokens(sql)], internal }
  })

  const application = objects.filter((object) => !object.internal)

  return {
    digest: hash('sha256', JSON.stringify(objects)),
    application,
    tableCount: application.filter((object) => object.type === 'table').length,
    ledger: objects.some(({ type, name }) => type === 'table' && sqliteIdentifier(name) === 'd1_migrations'),
  }
}

/** Replay only regular local migration files, in the same order as the ledger. @param {number} [count] */
export function baseline(count) {
  const db = new DatabaseSync(':memory:', { allowExtension: false, defensive: true })

  try {
    const { names, digest } = loadMigrationBaseline(db, count)
    const schema = snapshot(
      db
        .prepare(schemaQuery)
        .all()
        .map(({ type, name, sql }) => ({ type, name, sql }))
    )

    if (!schema.tableCount || schema.ledger) {
      throw new Error('Invalid migration baseline')
    }

    return { names, digest, application: schema.application }
  } finally {
    db.close()
  }
}

/**
 * An empty database, or the exact schema after the first migrations, can receive the rest of them.
 * @param {ReturnType<typeof baseline>} expected
 * @param {unknown[]} application
 * @param {string[]} history
 */
function classify(expected, application, history) {
  if (application.length === 0 && history.length === 0) {
    return 'empty'
  }

  const complete = history.length === expected.names.length

  if (history.length && isDeepStrictEqual(history, expected.names.slice(0, history.length))) {
    const reference = complete ? expected : baseline(history.length)

    if (isDeepStrictEqual(application, reference.application)) {
      return complete ? 'aligned' : 'pending'
    }
  }

  throw new Error('D1 schema or migration history is incompatible')
}

/** Compare the full schema and the ordered ledger with the checked-in migrations.
 * @param {{ databaseId: string, local: boolean }} database
 * @param {SchemaRow[]} rows
 */
export function inspectSchema({ databaseId, local }, rows) {
  const expected = baseline()
  const schema = snapshot(rows)
  const history = schema.ledger ? readHistory(databaseId, local) : []

  return {
    classification: classify(expected, schema.application, history),
    migration: expected.names.at(-1),
    migrations: expected.names,
    migrationDigest: expected.digest,
    schemaDigest: schema.digest,
    objectCount: rows.length,
    applicationTableCount: schema.tableCount,
    migrationHistory: history,
  }
}
