import { execFileSync } from 'node:child_process'
import process from 'node:process'
import { releaseOptions } from './ci/web-options.mjs'
import { migrate } from './cf.mjs'
import { runCf } from './ci/cf-command.mjs'

/** The dry run builds locally and never touches the production database or live routes. */
export async function publish(args, actions) {
  const { dryRun } = releaseOptions(args, false)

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
  await publish(process.argv.slice(2), {
    prepare: () =>
      execFileSync(process.execPath, ['scripts/sync-personai-knowledge.mjs'], { stdio: 'inherit', timeout: 120_000 }),
    migrate,
    runCf,
    check: () => import('./check-online.mjs'),
  })
}
