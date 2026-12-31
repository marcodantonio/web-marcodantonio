import { resolveDatabase } from './check-cloudflare-config.mjs'

/** The D1 binding of each target. */
export const databaseTargets = () => ({ production: () => resolveDatabase() })

/** Database name checked against the production binding. */
export const productionDatabase = 'db-prod-marcodantonio'

/** Version of the read-only schema report. */
export const preflightFormat = 'marcodantonio-d1-preflight-v1'
