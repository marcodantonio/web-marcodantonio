import { isDeepStrictEqual } from 'node:util'
import * as bindings from './d1-bindings.mjs'
import { baseline, snapshot } from './d1-preflight-schema.mjs'
import { readHistory } from './d1-preflight-core.mjs'

/** Enforce the complete ordered ledger, with additive visits only for an opted-in snapshot. */
export function inspectSchema({ databaseId, local }, rows) {
  const expected = baseline()
  const schema = snapshot(rows)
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
