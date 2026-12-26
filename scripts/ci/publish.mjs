import { releaseOptions } from './web-options.mjs'

/** Prepare production inputs and migrations only for a real deployment. */
export async function publish(args, actions) {
  const { dryRun } = releaseOptions(args, false)

  if (!dryRun) {
    await actions.prepare()
    await actions.migrate('production')
  }

  await actions.runCf(['deploy', '--no-provision', ...(dryRun ? ['--dry-run'] : [])], {
    stdio: 'inherit',
    timeoutMs: 300_000,
    env: actions.env,
  })

  if (!dryRun) {
    await actions.check()
  }
}
