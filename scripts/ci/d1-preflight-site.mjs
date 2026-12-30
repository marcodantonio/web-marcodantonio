import { isDeepStrictEqual } from 'node:util'
import { baseline, snapshot } from './d1-preflight-schema.mjs'
import { readHistory } from './d1-preflight-core.mjs'

/** Require the full baseline and the ordered ledger. */
export function inspectSchema({ databaseId, local }, rows) {
  const expected = baseline()
  const schema = snapshot(rows)
  const history = schema.ledger ? readHistory(databaseId, local) : []

  const empty = schema.application.length === 0 && history.length === 0
  if (
    !empty &&
    (!isDeepStrictEqual(history, expected.names) || !isDeepStrictEqual(schema.application, expected.application))
  ) {
    throw new Error('D1 schema or migration history is incompatible')
  }

  return {
    classification: empty ? 'empty' : 'aligned',
    migration: expected.names.at(-1),
    migrations: expected.names,
    migrationDigest: expected.digest,
    schemaDigest: schema.digest,
    objectCount: rows.length,
    applicationTableCount: schema.tableCount,
    migrationHistory: history,
  }
}
