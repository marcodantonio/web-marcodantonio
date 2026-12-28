import { resolveDatabase } from './check-cloudflare-config.mjs'

/** D1 bindings available for verified backups. */
export const targets = { production: () => resolveDatabase() }

/** Default database name checked against the configured binding. */
export const productionDatabase = 'db-prod-marcodantonio'

/** Version of the read-only schema report. */
export const preflightFormat = 'marcodantonio-d1-preflight-v1'
