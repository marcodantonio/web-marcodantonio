import { execFileSync } from 'node:child_process'
import process from 'node:process'
import { parseArgs } from 'node:util'
import { migrate } from './cf.mjs'
import { runCf } from './ci/cf-command.mjs'

/** The dry run builds locally and never touches the production database or live routes. */
export async function publish(args, actions) {
  const { values } = parseArgs({ args, options: { 'dry-run': { type: 'boolean' } } })
  const dryRun = values['dry-run']

  if (!dryRun) {
    await actions.prepare()
    actions.migrate('production')
  }

  actions.runCf(['deploy', '--no-provision', ...(dryRun ? ['--dry-run'] : [])], {
    stdio: 'inherit',
    timeoutMs: 300_000,
  })

  if (!dryRun) {
    await actions.check()
  }
}

if (import.meta.main) {
  // npm consumes flags before the separator and passes them through the environment.
  const npmFlags = Object.keys(process.env).filter((key) => /^npm_config_dry_?run$/iu.test(key))

  if (npmFlags.some((key) => key.toLowerCase() !== 'npm_config_dry_run' || process.env[key] !== 'true')) {
    throw new Error('Invalid npm dry-run option. Use npm run deploy -- --dry-run.')
  }

  const args = process.argv.slice(2)
  await publish(npmFlags.length ? ['--dry-run', ...args] : args, {
    prepare: () =>
      execFileSync(process.execPath, ['scripts/sync-personai-knowledge.mjs'], { stdio: 'inherit', timeout: 120_000 }),
    migrate,
    runCf,
    check: () => import('./check-online.mjs'),
  })
}
