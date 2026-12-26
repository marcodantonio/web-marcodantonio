import { preflight, previewsDisabled } from './cloudflare-release.mjs'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync, constants } from 'node:sqlite'
import cloudflareConfig from '../../cloudflare.config.ts'
import { hosts as domains } from '../../worker/lib/hosts.ts'

const binding = 'VISITS'
const workerName = 'web-portfolio'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu
const directory = join(import.meta.dirname, '../../migrations')
/** @param {string} name */
const readMigration = (name) => readFileSync(join(directory, name), 'utf8')

/** @typedef {typeof cloudflareConfig} SiteConfig */

/**
 * Validate the published Worker and return its D1 binding without accessing D1.
 * @param {SiteConfig | ((target: import('cf/config').ConfigContext) => SiteConfig)} [config]
 */
export function resolveDatabase(config = cloudflareConfig) {
  const target = typeof config === 'function' ? config({ isPreview: false, mode: 'production' }) : config
  const worker = target?.worker
  const env = worker?.env
  const assets = worker?.assets
  const published = new Set(worker?.domains)

  if (
    worker?.name !== workerName ||
    worker.entrypoint !== './worker/index.ts' ||
    !previewsDisabled(worker) ||
    !Array.isArray(worker.domains) ||
    worker.domains.length !== domains.length ||
    !domains.length ||
    !domains.every((domain) => published.has(domain))
  ) {
    throw new Error('Invalid production Worker target, domains or preview settings')
  }

  if (
    env?.ASSETS?.type !== 'assets' ||
    assets?.notFoundHandling !== '404-page' ||
    !Array.isArray(assets.runWorkerFirst) ||
    !assets.runWorkerFirst.includes('/api/*') ||
    env.AI?.type !== 'ai' ||
    env.CROWD?.type !== 'durable-object' ||
    env.CROWD.exportName !== 'Crowd' ||
    worker.exports?.Crowd?.storage !== 'sqlite'
  ) {
    throw new Error('Invalid production Worker bindings or asset routing')
  }

  const { type, name, id } = env[binding] ?? {}

  if (type !== 'd1' || typeof name !== 'string' || !name.trim() || typeof id !== 'string' || !uuid.test(id)) {
    throw new Error(`Invalid D1 binding ${binding}. Expected a name and a database UUID.`)
  }

  const database = { type, name, id }
  preflight({ production: () => database }, 'production')

  return database
}

// SQLite's foreign_key_check can miss an absent parent when the child table is empty.
const missingParent = `SELECT 1 FROM sqlite_schema AS child, pragma_foreign_key_list(child.name) AS fk
  WHERE child.type = 'table' AND NOT EXISTS (
    SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = fk."table" COLLATE NOCASE
  )`

/** @param {DatabaseSync} db @param {string} name @param {string} sql */
function applyMigration(db, name, sql) {
  if (!sql.trim() || sql.includes('\0')) {
    throw new Error(`Empty or truncated migration: ${name}`)
  }

  let invalidReference

  try {
    db.exec('BEGIN')
    db.exec(sql)
    db.exec('COMMIT; PRAGMA ignore_check_constraints = OFF')
    invalidReference = db.prepare('PRAGMA foreign_key_check').get() || db.prepare(missingParent).get()
  } catch {
    throw new Error(`Cannot apply migration: ${name}`)
  }

  if (db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok') {
    throw new Error(`Integrity check failed after ${name}`)
  }

  if (invalidReference) {
    throw new Error(`Foreign key check failed after ${name}`)
  }
}

/** Apply each numbered migration in isolation from disk databases and return the file count. */
export function checkMigrations(files = readdirSync(directory), read = readMigration) {
  const names = files.filter((name) => /\.sql$/iu.test(name)).sort()

  if (
    !names.length ||
    names.some((name, i) => !/^\d{4}_[a-z0-9_]+\.sql$/u.test(name) || Number(name.slice(0, 4)) !== i + 1)
  ) {
    throw new Error('Expected a consecutive migration sequence starting at 0001_name.sql')
  }

  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true })

  try {
    db.setAuthorizer((action) => (action === constants.SQLITE_ATTACH ? constants.SQLITE_DENY : constants.SQLITE_OK))

    for (const name of names) {
      applyMigration(db, name, read(name))
    }

    return names.length
  } finally {
    db.close()
  }
}

if (import.meta.main) {
  resolveDatabase()
  console.log(`Verified production Worker configuration and ${checkMigrations()} migrations in memory.`)
}
