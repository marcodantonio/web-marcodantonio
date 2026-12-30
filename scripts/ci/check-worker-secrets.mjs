import { readFileSync } from 'node:fs'
import process from 'node:process'

const requiredBySite = new Map([
  ['aircheck-saas', ['ENCRYPTION_KEY_B64', 'STRIPE_SECRET_KEY', 'TURNSTILE_SECRET_KEY']],
  ['ameliepetrillo', ['JWT_SECRET', 'ENCRYPTION_KEY']],
  ['web', ['TURNSTILE_SECRET_KEY', 'TOTP_ENCRYPTION_KEY', 'JWT_SECRET']],
  ['portfolio', ['TURNSTILE_SECRET_KEY']],
])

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
  const { name } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
  const required = requiredBySite.get(name)

  if (!required) {
    throw new Error('Unknown Worker profile')
  }

  const manifest =
    name === 'ameliepetrillo'
      ? JSON.parse(readFileSync(new URL('../../config/runtime-env.json', import.meta.url), 'utf8'))
      : null
  const optional = Object.values(manifest?.secrets ?? {}).flat()
  /** @type {string[]} */
  const flexible = manifest?.runtime.secretOrText ?? []
  const { default: config } = await import('../../cloudflare.config.ts')
  const modes = name === 'aircheck-saas' ? ['production', 'staging'] : ['production']
  const counts = {}

  for (const mode of modes) {
    const { worker } = typeof config === 'function' ? config({ mode, isPreview: false }) : config
    const configuredSecrets = flexible.filter((key) => worker.env[key]?.type === 'secret')
    const expected =
      mode === 'staging' ? required.map((key) => (key === 'STRIPE_SECRET_KEY' ? 'STRIPE_SANDBOX_KEY' : key)) : required
    counts[mode] = checkBindings(worker.env, expected, [...optional, ...configuredSecrets])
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
