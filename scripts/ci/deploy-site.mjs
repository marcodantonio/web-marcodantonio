import { execFileSync } from 'node:child_process'
import process from 'node:process'
import { applyMigrations, runCf } from './cf.mjs'
import { verifiedDatabase } from './check-cloudflare-config.mjs'
import { checkOnline } from './check-online.mjs'
import { checkSchema, verifySchema } from './d1-preflight.mjs'

/** Production inputs, migration policy and public readiness checks for this site. */
export const releaseSite = {
  validate: () => void verifiedDatabase(),
  preflight: () => checkSchema('production'),
  prepare: () =>
    execFileSync(process.execPath, ['scripts/sync-personai-knowledge.mjs'], { stdio: 'inherit', timeout: 120_000 }),
  migrate: () => applyMigrations('production'),
  verify: () => verifySchema('production'),
  runCf,
  check: checkOnline,
}
