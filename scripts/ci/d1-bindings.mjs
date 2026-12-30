import { preflight } from './cloudflare-release.mjs'
import { resolveDatabase } from './check-cloudflare-config.mjs'

/** D1 bindings available for verified backups. */
export const targets = { production: () => resolveDatabase() }

/** Default database name checked against the configured binding. */
export const productionDatabase = 'db-prod-marcodantonio'

/** Version of the read-only schema report. */
export const preflightFormat = 'marcodantonio-d1-preflight-v1'

/** The emulator uses the configured identifier with local-only storage. */
export function preflightDatabase(target) {
  const database = preflight(targets, target)
  if (database.name !== productionDatabase) throw new Error('D1 production binding mismatch')
  return database
}

export function localDatabase() {
  return preflightDatabase('production')
}
