#!/usr/bin/env node

import process from 'node:process'
import { runCf } from './cf-command.mjs'
import { preflightDatabase as configured, localDatabase, preflightFormat } from './d1-bindings.mjs'
import { schemaQuery } from './d1-preflight-schema.mjs'
import * as site from './d1-preflight-site.mjs'
import { parseBookmark, parsePreflightArguments, query, readRemoteDatabaseId } from './d1-preflight-core.mjs'

export { parseBookmark }
export * from './d1-preflight-site.mjs'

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

function inspect(options, migrationText) {
  const rows = query(options.databaseId, schemaQuery, ['type', 'name', 'sql'], options.local)

  const report = site.inspectSchema(options, rows, migrationText)
  if (!['empty', 'aligned'].includes(report.classification)) {
    throw new Error('D1 schema or migration history is incompatible')
  }
  return report
}

/** The local emulator may use a production binding ID, but must never read the remote database. */
export function inspectLocalSchema() {
  const database = localDatabase()

  return inspect({ target: 'local', databaseId: database.id, local: true })
}

/** Only an exact target and UUID match may authorize catalog and bookmark reads. */
export function buildPreflightArtifact(requested, migrationText) {
  const { target, environment, database } = requested

  if (environment !== target) {
    throw new Error('--env must be supplied and match --target')
  }

  const configuredDatabaseId = resolveConfiguredDatabase(requested)
  const local = target === 'local'
  const databaseId = local ? 'local' : readRemoteDatabaseId(requested, configuredDatabaseId)
  const report = inspect({ target, databaseId: configuredDatabaseId, local }, migrationText)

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
