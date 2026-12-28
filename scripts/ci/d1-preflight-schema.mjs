import { hash } from 'node:crypto'
import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { assertDatabaseIntegrity, readSqlFile, restrictSql } from './d1-restore.mjs'
import { sqliteIdentifier, validateCatalog } from './d1-preflight-core.mjs'
import { sqlTokens } from './d1-sql-tokens.mjs'

const migrations = resolve(import.meta.dirname, '../../migrations')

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

/** Replay only regular local migration files, in the same order as the ledger. */
export function baseline() {
  const names = readdirSync(migrations)
    .filter((name) => name.endsWith('.sql'))
    .sort()
  const db = new DatabaseSync(':memory:', { allowExtension: false, defensive: true })

  try {
    restrictSql(db)
    const digests = names.map((name) => {
      const { bytes, sql } = readSqlFile(resolve(migrations, name))
      db.exec(sql)

      return hash('sha256', bytes)
    })
    assertDatabaseIntegrity(db)

    const schema = snapshot(
      db
        .prepare(schemaQuery)
        .all()
        .map(({ type, name, sql }) => ({ type, name, sql }))
    )

    if (!schema.tableCount || schema.ledger) {
      throw new Error('Invalid migration baseline')
    }

    const digest = digests.length === 1 ? digests[0] : hash('sha256', JSON.stringify({ names, digests }))

    return { names, digest, application: schema.application }
  } finally {
    db.close()
  }
}
