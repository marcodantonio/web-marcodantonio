import { preflight, deployArgs } from './cloudflare-release.mjs'
import { targets } from './d1-bindings.mjs'
import { releaseOptions } from './web-options.mjs'

/** Prepare production inputs and migrations only for a real deployment. */
export async function publish(args, actions) {
  const { dryRun } = releaseOptions(args, false)

  preflight(targets, 'production')
  const env = (await actions.validate?.()) ?? actions.env

  if (!dryRun) {
    await actions.prepare?.()
    await actions.migrate('production')
  }

  await actions.verify?.()
  await actions.runCf(deployArgs(dryRun), {
    stdio: 'inherit',
    timeoutMs: 300_000,
    env,
  })

  if (!dryRun) {
    await actions.check()
  }
}
