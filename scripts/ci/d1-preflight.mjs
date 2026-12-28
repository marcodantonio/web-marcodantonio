#!/usr/bin/env node

import process from 'node:process'
import { runCf } from './cf-command.mjs'
import { preflight } from './cloudflare-release.mjs'
import * as bindings from './d1-bindings.mjs'
import { schemaQuery } from './d1-preflight-schema.mjs'
import * as site from './d1-preflight-site.mjs'
import { parseBookmark, parsePreflightArguments, query, readRemoteDatabaseId } from './d1-preflight-core.mjs'

export { parseBookmark }
export * from './d1-preflight-site.mjs'

function configured(target, config) {
  if (target === 'local' && 'localDatabase' in bindings) {
    return bindings.localDatabase(config)
  }

  const targets = 'databaseTargets' in bindings ? bindings.databaseTargets(config) : bindings.targets
  const database = preflight(targets, target)

  if (target === 'production' && 'productionDatabase' in bindings && database.name !== bindings.productionDatabase) {
    throw new Error('D1 production binding mismatch')
  }

  return database
}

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

  return site.inspectSchema(options, rows, migrationText)
}

/** The local emulator may use a production binding ID, but must never read the remote database. */
export function inspectLocalSchema() {
  const database = 'localDatabase' in bindings ? configured('local') : configured('production')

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
    format: bindings.preflightFormat,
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

    if ('assertAllowedClassification' in site) {
      site.assertAllowedClassification(artifact)
    }

    console.log(JSON.stringify(artifact))
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'D1 preflight failed')
    process.exitCode = 1
  }
}
