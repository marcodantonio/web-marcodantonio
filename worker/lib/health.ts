import { json } from './http-response'
import { logFailure } from './safe-log'

/** Report the current probe result without exposing bindings or request data. */
export function healthCheck(ok = true) {
  return { ok, timestamp: new Date().toISOString() }
}

/** Probe the database and, where the site has one, the file bucket. A failed probe answers 503. */
export async function readinessReply(database: D1Database, files?: R2Bucket) {
  const probes = {
    d1: async () => database.prepare('SELECT 1').first(),
    ...(files && { r2: async () => files.head('healthcheck') }),
  }
  const results = await Promise.all(
    Object.entries(probes).map(async ([name, probe]) => {
      try {
        await probe()
        return [name, true] as const
      } catch {
        logFailure('Readiness probe', name + '_failed')
        return [name, false] as const
      }
    })
  )
  const health = healthCheck(results.every(([, ok]) => ok))

  return json({ ...health, checks: Object.fromEntries(results) }, health.ok ? 200 : 503)
}
