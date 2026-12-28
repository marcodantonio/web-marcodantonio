import { deployArgs } from './cloudflare-release.mjs'

/** Validate the whole plan before any provisioning, D1 mutation or publication. */
export function releaseSteps({ target, dryRun, mode, tree, stripeImportTree }, actions, stagedSite) {
  if (
    typeof stagedSite !== 'boolean' ||
    typeof dryRun !== 'boolean' ||
    (target !== 'production' && !(stagedSite && target === 'staging'))
  ) {
    throw new Error('Invalid release target or dry-run option')
  }

  if (stagedSite) {
    const importing = stripeImportTree !== undefined
    const expectedMode = importing ? 'production-stripe-migration' : target

    if (
      dryRun ||
      mode !== expectedMode ||
      typeof tree !== 'string' ||
      !/^[a-f0-9]{40}$/u.test(tree) ||
      (importing && (target !== 'production' || stripeImportTree !== tree))
    ) {
      throw new Error('Tagged releases require the exact target mode and tree without dry-run')
    }
  } else if (mode !== undefined || tree !== undefined || stripeImportTree !== undefined) {
    throw new Error('Production-only releases cannot use a tagged mode')
  }

  const timeoutMs = actions.timeoutMs === undefined ? 300_000 : actions.timeoutMs

  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 300_000 || timeoutMs > 2_147_483_647) {
    throw new Error('Invalid deployment timeout')
  }

  const required = ['runCf']

  for (const name of ['validate', 'preflight', 'prepare', 'verify']) {
    if (actions[name] !== undefined && typeof actions[name] !== 'function') {
      throw new Error('Invalid release action: ' + name)
    }
  }

  if (!dryRun) {
    required.push('migrate', 'check')
  }

  if (stagedSite) {
    required.push('preflight', 'prepare', 'verify')
  }

  for (const name of required) {
    if (typeof actions[name] !== 'function') {
      throw new Error(`Missing release action: ${name}`)
    }
  }

  const args = deployArgs(dryRun, mode, tree)
  const steps = []

  if (!dryRun) {
    if (actions.preflight) {
      steps.push(() => actions.preflight())
    }

    if (actions.prepare) {
      steps.push(() => actions.prepare())
    }

    steps.push(() => actions.migrate(target))
  }

  if (actions.verify) {
    steps.push(() => actions.verify())
  }

  steps.push(() => actions.runCf(args, { stdio: 'inherit', timeoutMs, env: actions.env }))

  if (!dryRun) {
    steps.push(() => actions.check())
  }

  return steps
}
