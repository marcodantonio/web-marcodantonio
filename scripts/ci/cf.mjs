import cloudflareConfig from '../../cloudflare.config.ts'
import { runCf } from './cf-command.mjs'
import { databaseBinding } from './cloudflare-config.mjs'
import { d1MigrationArgs } from './d1-migrations.mjs'
import { profile } from './site-profile.mjs'

export { runCf }

/** @type {Record<string, string>} */
const modes = profile.targets

/**
 * Resolve the Worker of one explicit target.
 * @param {string} target
 * @param {unknown} [config]
 */
export function resolveWorker(target, config = cloudflareConfig) {
  if (!Object.hasOwn(modes, target)) {
    throw new Error('Worker target must be one of: ' + Object.keys(modes).join(', '))
  }

  const { worker } = (typeof config === 'function' ? config({ isPreview: false, mode: modes[target] }) : config) ?? {}

  if (!worker?.env || typeof worker.env !== 'object') {
    throw new Error('Worker configuration is missing for ' + target)
  }

  return worker
}

/**
 * Only `cf` arguments with this UUID identify a database.
 * @param {string} target
 * @param {unknown} [config]
 */
export function resolveDatabase(target, config = cloudflareConfig) {
  const { env } = resolveWorker(target, config)

  try {
    const { name, id } = databaseBinding(env, 'DB')

    return { name, id }
  } catch (cause) {
    throw new Error('Unable to resolve DB for ' + target, { cause })
  }
}

/** Name the database and its local folder. A remote target never gets the local flags.
 * @param {string} target
 * @param {string} [persistTo]
 */
export function localArguments(target, persistTo) {
  return target === 'local' ? ['--local', ...(persistTo ? ['--persist-to', persistTo] : [])] : []
}

/**
 * Apply the checked-in migrations to one explicit target.
 * @param {string} target
 * @param {{ database?: { id: string }, persistTo?: string, env?: NodeJS.ProcessEnv }} [options]
 */
export function applyMigrations(target, { database = resolveDatabase(target), persistTo, env } = {}) {
  runCf(d1MigrationArgs(database.id, target, persistTo), {
    env,
    label: 'D1 migrations for ' + target,
    stdio: ['ignore', 'inherit', 'inherit'],
  })
}
