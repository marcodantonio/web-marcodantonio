import { resolveDatabase } from './cf.mjs'
import { preflight } from './cloudflare-release.mjs'
import { profile } from './site-profile.mjs'

/** Version of the read-only schema report. */
export const preflightFormat = profile.name + '-d1-preflight-v1'

/** Read each binding only when its target is used. @param {unknown} [config] */
function resolvers(config) {
  const { local, ...online } = Object.fromEntries(
    Object.keys(profile.targets).map((target) => [target, () => resolveDatabase(target, config)])
  )

  return { online, local }
}

/** D1 bindings available for releases and verified backups. The emulator is never one of them. */
export const targets = resolvers().online

/** The binding of the emulator. */
export const localDatabase = (/** @type {unknown} */ config) => resolvers(config).local()

/** Refuse an unknown target, and a production binding with another name. @param {string} target @param {unknown} [config] */
export function preflightDatabase(target, config) {
  const { online, local } = resolvers(config)
  const database = target === 'local' ? local() : preflight(online, target)

  if (target === 'production' && database.name !== profile.database) {
    throw new Error('D1 production binding mismatch')
  }

  return database
}
