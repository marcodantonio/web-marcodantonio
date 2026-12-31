import process from 'node:process'
import { profile } from './site-profile.mjs'

/** Validate binding kinds without reading or returning any credential values. */
export function checkBindings(env, required, optional = []) {
  const permitted = new Set([...required, ...optional])
  const entries = Object.entries(env)
  const declared = entries.filter(([, binding]) => binding?.type === 'secret')
  const invalid = entries.some(([name, binding]) => {
    const privateName =
      /(?:^|_)(?:SECRET|SECRET_KEY|PRIVATE_KEY|ENCRYPTION_KEY(?:_B64)?|API_TOKEN|RELAY_TOKEN|MAIL_INBOX_TOKEN)$/u.test(
        name
      )

    return binding?.type === 'secret' ? !permitted.has(name) : permitted.has(name) || privateName
  })

  const names = new Set(declared.map(([name]) => name))

  if (invalid || required.some((name) => !names.has(name))) {
    throw new Error('Unexpected Worker secret configuration')
  }

  return declared.length
}

/** Inspect only local release declarations. Provider metadata and deployment checks remain separate. */
export async function checkWorkerSecrets() {
  const { optional = [], either = [], ...required } = profile.secrets
  const { default: config } = await import('../../cloudflare.config.ts')
  /** @type {Record<string, number>} */
  const counts = {}

  for (const [mode, names] of Object.entries(required)) {
    const { worker } = typeof config === 'function' ? config({ mode, isPreview: false }) : config
    const configured = either.filter((/** @type {string} */ key) => worker.env[key]?.type === 'secret')
    counts[mode] = checkBindings(worker.env, names, [...optional, ...configured])
  }

  return counts
}

if (import.meta.main) {
  try {
    if (process.argv.length !== 2) {
      throw new Error('No arguments expected')
    }

    await checkWorkerSecrets()
    console.log('Local Worker secret declarations passed.')
  } catch {
    console.error('Local Worker secret declarations failed. Check the release profile.')
    process.exitCode = 1
  }
}
