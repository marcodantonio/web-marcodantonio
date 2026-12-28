#!/usr/bin/env node

import { resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { runCf } from './cf-command.mjs'
import * as bindings from './d1-bindings.mjs'
import { baseline, schemaQuery, snapshot } from './d1-preflight-schema.mjs'
import {
  parseBookmark,
  parsePreflightArguments,
  query,
  readHistory,
  readRemoteDatabaseId,
} from './d1-preflight-core.mjs'

const { preflightFormat, productionDatabase, targets } = bindings
export { parseBookmark }

/** @param {string[]} argv */
export function parseArguments(argv) {
  return parsePreflightArguments(argv, (target) => {
    if (target !== 'production') {
      throw new Error('--target must be production')
    }

    return productionDatabase
  })
}

/** @param {string} databaseId @param {boolean} local */
function inspectSchema(databaseId, local) {
  const expected = baseline()
  const rows = query(databaseId, schemaQuery, ['type', 'name', 'sql'], local)
  const schema = snapshot(rows.map(({ type, name, sql }) => ({ type, name, sql })))
  const history = schema.ledger ? readHistory(databaseId, local) : []

  const empty = schema.application.length === 0 && history.length === 0
  // Strict equality unless the project explicitly opts in for its single squashed baseline.
  const allowVisits =
    !empty && 'visitBaseline' in bindings && expected.names.length === 1 && bindings.visitBaseline === expected.names[0]
  const visits = new Set(['table:visit_events', 'index:idx_visit_events_at', 'index:idx_visit_events_visitor'])
  const present = new Set(schema.application.map(({ type, name }) => type + ':' + name))
  const candidates = expected.application.filter(({ type, name }) => visits.has(type + ':' + name))
  const missing =
    allowVisits && candidates.length === visits.size
      ? candidates.filter(({ type, name }) => !present.has(type + ':' + name))
      : []
  // Every existing definition, including partially applied upgrades, must still match.
  const required = expected.application.filter((object) => !missing.includes(object))
  const orphanedIndex = missing.some(({ type }) => type === 'table') && missing.length !== visits.size

  if (
    !empty &&
    (orphanedIndex || !isDeepStrictEqual(history, expected.names) || !isDeepStrictEqual(schema.application, required))
  ) {
    throw new Error('D1 schema or migration history is incompatible')
  }

  return {
    classification: empty ? 'empty' : missing.length ? 'pending-visits' : 'aligned',
    ...(missing.length ? { pendingVisits: missing.map(({ name }) => name) } : {}),
    migration: expected.names.at(-1),
    migrations: expected.names,
    migrationDigest: expected.digest,
    schemaDigest: schema.digest,
    objectCount: rows.length,
    applicationTableCount: schema.tableCount,
    migrationHistory: history,
  }
}

/** Read the local database only, including its migration ledger. */
export function inspectLocalSchema() {
  return inspectSchema(targets.production().id, true)
}

/** @param {ReturnType<typeof parseArguments>} options */
export function buildPreflightArtifact(options) {
  const { name, id } = targets.production()

  if (
    options.target !== 'production' ||
    options.environment !== options.target ||
    options.database !== name ||
    name !== productionDatabase
  ) {
    throw new Error('D1 production binding mismatch')
  }

  const databaseId = readRemoteDatabaseId(options, id)

  return {
    format: preflightFormat,
    target: options.target,
    environment: options.environment,
    database: name,
    databaseId,
    configuredDatabaseId: id,
    ...inspectSchema(databaseId, false),
    bookmark: parseBookmark(runCf(['d1', 'time-travel', 'get-bookmark', databaseId])),
    checkedAt: new Date().toISOString(),
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  try {
    const artifact = buildPreflightArtifact(parseArguments(process.argv.slice(2)))
    console.log(JSON.stringify(artifact))
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'D1 preflight failed')
    process.exitCode = 1
  }
}
