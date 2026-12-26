import { resolveDatabase } from './check-cloudflare-config.mjs'

/** D1 bindings available for verified backups. */
export const targets = { production: () => resolveDatabase() }
