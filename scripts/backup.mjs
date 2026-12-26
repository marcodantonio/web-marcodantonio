import { resolveDatabase } from './ci/check-cloudflare-config.mjs'
import { runBackup } from './ci/d1-backup.mjs'

/** D1 bindings available for verified backups. */
export const targets = { production: () => resolveDatabase() }

if (import.meta.main) {
  await runBackup(targets)
}
