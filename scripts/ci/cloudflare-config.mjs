import { workerDefaults } from '../../config/worker-defaults.ts'
import { isDeepStrictEqual } from 'node:util'
import { readFileSync } from 'node:fs'
import { checkedDatabase, previewsDisabled } from './cloudflare-release.mjs'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu
const localMail = ['MAIL_INBOX_DEV', 'SMTP_RELAY_URL', 'SMTP_RELAY_TOKEN', 'MAIL_INBOX_TOKEN']

/** @typedef {{ type?: unknown, name?: unknown, id?: unknown }} Binding */
/**
 * Check the resolved remote Worker without contacting Cloudflare. Sites own their routing and extra bindings.
 * @param {{ name?: unknown, entrypoint?: unknown, domains?: unknown, workersDev?: unknown, previewUrls?: unknown, env?: Record<string, Binding | undefined> }} worker
 * @param {{ name: string, domains: readonly string[], binding: string, entrypoint?: string }} policy
 */
export function releaseDatabase(worker, { name, domains, binding, entrypoint = './worker/index.ts' }) {
  const published = worker?.domains

  if (
    worker?.name !== name ||
    worker.entrypoint !== entrypoint ||
    !previewsDisabled(worker) ||
    !Array.isArray(published) ||
    !domains.length ||
    published.length !== domains.length ||
    new Set(domains).size !== domains.length ||
    !domains.every((domain) => published.includes(domain))
  ) {
    throw new Error('Invalid release Worker target, domains or preview settings')
  }

  const { env } = worker

  if (env?.ASSETS?.type !== 'assets' || localMail.some((key) => key in env)) {
    throw new Error('Invalid release Worker assets or local mail bindings')
  }

  return databaseBinding(env, binding)
}

/** @param {Record<string, Binding | undefined>} env @param {string} binding */
export function databaseBinding(env, binding) {
  const database = env[binding]

  if (
    database?.type !== 'd1' ||
    Object.entries(env).some(([key, value]) => key !== binding && value?.type === 'd1') ||
    typeof database.name !== 'string' ||
    typeof database.id !== 'string' ||
    !uuid.test(database.id)
  ) {
    throw new Error(`Invalid D1 binding ${binding}. Expected a name and a database UUID.`)
  }

  return { type: database.type, ...checkedDatabase({ name: database.name, id: database.id }) }
}

/**
 * A self binding and its SQLite export must belong to this exact deployment.
 * @param {{ name?: unknown, env?: Record<string, unknown>, exports?: Record<string, unknown> }} worker
 * @param {string} key
 * @param {string} name
 */
export function localObject(worker, key, name) {
  const binding = worker.env?.[key]
  const implementation = worker.exports?.[name]

  return (
    typeof worker.name === 'string' &&
    worker.name.length > 0 &&
    typeof binding === 'object' &&
    binding !== null &&
    'type' in binding &&
    binding.type === 'durable-object' &&
    'worker' in binding &&
    binding.worker === worker.name &&
    'exportName' in binding &&
    binding.exportName === name &&
    typeof implementation === 'object' &&
    implementation !== null &&
    'type' in implementation &&
    implementation.type === 'durable-object' &&
    'storage' in implementation &&
    implementation.storage === 'sqlite'
  )
}

/**
 * Require a single sender. Destination restrictions remain specific to the site.
 * @param {{ type?: unknown, allowedSenderAddresses?: unknown } | undefined} binding
 * @param {string} expected
 */
export function restrictedSender(binding, expected) {
  const senders = binding?.allowedSenderAddresses

  return (
    binding?.type === 'send-email' &&
    Array.isArray(senders) &&
    senders.length === 1 &&
    typeof expected === 'string' &&
    expected.length > 0 &&
    senders[0] === expected
  )
}

/**
 * Verify the exact namespace, window and quota independently of the Worker declaration.
 * @param {unknown} binding
 * @param {string} namespace
 * @param {number} limit
 */
export function rateQuota(binding, namespace, limit) {
  if (
    !binding ||
    typeof binding !== 'object' ||
    !('type' in binding) ||
    binding.type !== 'rate-limit' ||
    !('namespace' in binding) ||
    binding.namespace !== namespace ||
    !('simple' in binding)
  ) {
    return false
  }

  const window = binding.simple

  return (
    !!window &&
    typeof window === 'object' &&
    'limit' in window &&
    window.limit === limit &&
    'period' in window &&
    window.period === 60
  )
}

/** Validate the local toolchain independently of the selected Worker and deployment profile.
 * @param {{scripts?: {deploy?: string}, dependencies?: Record<string, string>, devDependencies?: Record<string, string>}} manifest
 * @param {string} node
 */
export function releaseErrors(manifest, node) {
  const failures = []

  if (manifest.scripts?.deploy !== 'node scripts/ci/deploy.mjs') {
    failures.push('npm run deploy must be the release script, because Workers Builds runs it.')
  }

  if (!/^\d+\.\d+\.\d+\n$/u.test(node) || Object.hasOwn(manifest, 'engines')) {
    failures.push('.nvmrc must pin the exact Node version and be its only source.')
  }

  for (const group of [manifest.dependencies, manifest.devDependencies]) {
    for (const [name, version] of Object.entries(group ?? {})) {
      if (!/^(?:npm:.+@)?\d+\.\d+\.\d+$/u.test(version)) {
        failures.push(name + ' must use an exact version.')
      }
    }
  }

  return failures
}

/** Report all release contract failures together, without reading any environment variables.
 * @param {string[]} [failures]
 */
export function assertReleaseConfiguration(failures = []) {
  const read = (/** @type {string} */ name) => readFileSync(new URL('../../' + name, import.meta.url), 'utf8')
  const problems = [...failures, ...releaseErrors(JSON.parse(read('package.json')), read('.nvmrc'))]

  if (problems.length) {
    throw new Error('Deployment readiness check failed:\n- ' + problems.join('\n- '))
  }
}

/** Compare the resolved policy, not the environment's private bindings.
 * @param {object} worker
 * @param {Parameters<typeof workerDefaults>[0]} profile
 */
export function matchesWorkerProfile(worker, profile) {
  const values = Object.getOwnPropertyDescriptors(worker)

  return Object.entries(workerDefaults(profile)).every(([name, expected]) =>
    isDeepStrictEqual(values[name]?.value, expected)
  )
}
