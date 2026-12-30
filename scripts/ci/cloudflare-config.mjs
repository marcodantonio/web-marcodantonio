import { checkedDatabase, previewsDisabled } from './cloudflare-release.mjs'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu
const localMail = ['MAIL_INBOX_DEV', 'SMTP_RELAY_URL', 'SMTP_RELAY_TOKEN']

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
