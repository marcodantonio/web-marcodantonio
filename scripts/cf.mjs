import process from 'node:process'
import { runCf } from './ci/cf-command.mjs'
import { resolveDatabase } from './ci/check-cloudflare-config.mjs'

/** Use the same validated binding in reports and migrations. */
export const database = resolveDatabase().id

/** Only a release selects production explicitly. */
export function migrationArgs(target) {
  if (target !== 'local' && target !== 'production') {
    throw new Error('D1 target must be local or production')
  }

  return ['d1', 'migrations', 'apply', database, '--dir', 'migrations', ...(target === 'local' ? ['--local'] : [])]
}

/** Apply the checked-in migrations to one explicit target. */
export function migrate(target) {
  runCf(migrationArgs(target), { stdio: 'inherit' })
}

if (import.meta.main) {
  if (process.argv.length !== 2) {
    throw new Error('The local database command takes no arguments')
  }

  migrate('local')
}
