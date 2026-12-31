import { preflight } from './cloudflare-release.mjs'
import { databaseTargets, productionDatabase } from './d1-site.mjs'

export { preflightFormat } from './d1-site.mjs'

/** Without a binding of its own, the emulator uses the production identifier with local-only storage. */
function resolvers(config) {
  const { local, ...online } = databaseTargets(config)

  return { online, local: local ?? online.production }
}

/** D1 bindings available for verified backups. The emulator is never one of them. */
export const targets = resolvers().online

/** The binding of the emulator. */
export const localDatabase = (config) => resolvers(config).local()

/** Refuse an unknown target, and a production binding with another name. */
export function preflightDatabase(target, config) {
  const configured = databaseTargets(config)
  const database = target === 'local' && configured.local ? configured.local() : preflight(configured, target)
  if (target === 'production' && database.name !== productionDatabase) {
    throw new Error('D1 production binding mismatch')
  }

  return database
}
