import { execFileSync } from 'node:child_process'
import process from 'node:process'
import { migrate } from '../cf.mjs'
import { runCf } from './cf-command.mjs'

/** Production inputs, migration policy and public readiness checks for this site. */
export const releaseSite = {
  prepare: () =>
    execFileSync(process.execPath, ['scripts/sync-personai-knowledge.mjs'], { stdio: 'inherit', timeout: 120_000 }),
  migrate,
  runCf,
  check: () => import('../check-online.mjs'),
}
