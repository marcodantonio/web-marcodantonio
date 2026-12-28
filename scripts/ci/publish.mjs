import { preflight } from './cloudflare-release.mjs'
import { targets } from './d1-bindings.mjs'
import { releaseSteps } from './release-steps.mjs'
import { releaseOptions } from './web-options.mjs'

/** Prepare production inputs and migrations only for a real deployment. */
export async function publish(args, actions) {
  const options = releaseOptions(args, false)

  preflight(targets, options.target)

  const env = (await actions.validate?.()) ?? actions.env

  for (const step of releaseSteps(options, { ...actions, env }, false)) {
    await step()
  }
}
