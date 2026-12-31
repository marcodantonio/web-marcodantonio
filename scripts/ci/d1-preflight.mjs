#!/usr/bin/env node

import process from 'node:process'
import { runCf } from './cf-command.mjs'
import { preflightDatabase as configured, localDatabase, preflightFormat } from './d1-bindings.mjs'
import { inspectSchema, schemaQuery } from './d1-preflight-schema.mjs'
import { parseBookmark, parsePreflightArguments, query, readRemoteDatabaseId } from './d1-preflight-core.mjs'

export { parseBookmark }

/** @param {string[]} argv */
export function parseArguments(argv) {
  return parsePreflightArguments(argv, (target) => configured(target).name)
}

/** Require an exact configured name before any local or remote catalog read. */
export function resolveConfiguredDatabase(options, config) {
  const database = configured(options.target, config)

  if (database.name !== options.database) {
    throw new Error('D1 database does not match the configured binding')
  }

  return database.id
}

/** @param {{ databaseId: string, local: boolean }} database */
function inspect(database) {
  const rows = query(database.databaseId, schemaQuery, ['type', 'name', 'sql'], database.local)

  return inspectSchema(database, rows)
}

/** Refuse a release when the migrations of this checkout do not continue the remote schema. @param {string} target */
export function checkSchema(target) {
  return inspect({ databaseId: configured(target).id, local: target === 'local' })
}

/** After the migrations the remote schema must be complete. @param {string} target */
export function verifySchema(target) {
  if (checkSchema(target).classification !== 'aligned') {
    throw new Error('D1 schema does not match the migrations of this checkout')
  }

  console.log('D1 schema matches the migrations')
}

/** The local emulator may use a production binding ID, but must never read the remote database. */
export function inspectLocalSchema() {
  const database = localDatabase()

  return inspect({ databaseId: database.id, local: true })
}

/** Only an exact target and UUID match may authorize catalog and bookmark reads. */
export function buildPreflightArtifact(requested) {
  const { target, environment, database } = requested

  if (environment !== target) {
    throw new Error('--env must be supplied and match --target')
  }

  const configuredDatabaseId = resolveConfiguredDatabase(requested)
  const local = target === 'local'
  const databaseId = local ? 'local' : readRemoteDatabaseId(requested, configuredDatabaseId)
  const report = inspect({ databaseId: configuredDatabaseId, local })

  return {
    format: preflightFormat,
    target,
    environment,
    database,
    databaseId,
    configuredDatabaseId,
    ...report,
    bookmark: local ? null : parseBookmark(runCf(['d1', 'time-travel', 'get-bookmark', databaseId])),
    checkedAt: new Date().toISOString(),
  }
}

if (import.meta.main) {
  try {
    const artifact = buildPreflightArtifact(parseArguments(process.argv.slice(2)))

    console.log(JSON.stringify(artifact))
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'D1 preflight failed')
    process.exitCode = 1
  }
}
