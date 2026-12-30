import { assertReleaseConfiguration } from './cloudflare-config.mjs'
import { preflight } from './cloudflare-release.mjs'
import { targets } from './d1-bindings.mjs'
import { releaseSteps } from './release-steps.mjs'
import { releaseOptions } from './web-options.mjs'

const staged = Object.hasOwn(targets, 'staging')

/** Stay synchronous until an action returns a promise. Never start the next step early. */
export function executeSteps(steps) {
  let pending

  for (const step of steps) {
    if (pending) {
      pending = pending.then(() => step())
    } else {
      const result = step()

      if (typeof result?.then === 'function') {
        pending = Promise.resolve(result)
      }
    }
  }

  return pending
}

/** Resolve the same database as backup and preflight before running any release action. */
export function executeRelease(options, site) {
  const { target } = options

  if (target !== 'production' && !(staged && target === 'staging')) {
    throw new Error(staged ? '--target must be staging or production' : '--target must be production')
  }

  if (options.mode !== undefined || options.tree !== undefined) {
    throw new Error('Only the site may supply deployment tags')
  }

  assertReleaseConfiguration()
  const database = preflight(targets, target)
  const { mode, tree, actions } = staged ? site(options, database) : { actions: site }
  const plan = { ...actions }
  const steps = releaseSteps({ ...options, mode, tree }, plan, staged)

  if (plan.validate) {
    steps.unshift(async () => {
      plan.env = (await plan.validate()) ?? plan.env
    })
  }

  return executeSteps(steps)
}

/** The CLI and injected production callers use the same target and dry-run policy. */
export async function publish(args, site) {
  const options = releaseOptions(args, staged)
  await executeRelease(options, site)
}
