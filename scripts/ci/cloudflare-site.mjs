import { localObject, matchesWorkerProfile, rateQuota, restrictedSender } from './cloudflare-config.mjs'
import cloudflareConfig from '../../cloudflare.config.ts'
export { hosts as domains } from '../../worker/lib/hosts.ts'

/** D1 binding on the production Worker. */
export const binding = 'DB'
/** Expected production Worker. */
export const workerName = 'web-marcodantonio'

export { cloudflareConfig }

/** @typedef {typeof cloudflareConfig} SiteConfig */

/** Check the bindings specific to this site. @param {NonNullable<SiteConfig['worker']>} worker */
export function hasSiteBindings(worker) {
  const { env } = worker

  return (
    matchesWorkerProfile(worker, { node: false, operationalLogs: false }) &&
    env.AI?.type === 'ai' &&
    !('CONTACT_FROM_EMAIL' in env) &&
    !('RESEND_API_KEY' in env) &&
    restrictedSender(env.EMAIL, 'contact@marcodantonio.it') &&
    env.EMAIL.destinationAddress === 'me@marcodantonio.it' &&
    env.MAIL_INBOX_DEV === undefined &&
    env.SMTP_RELAY_URL === undefined &&
    rateQuota(env.PUBLIC_RATE_LIMIT, '3101', 120) &&
    rateQuota(env.CONTACT_RATE_LIMIT, '3102', 3) &&
    localObject(worker, 'CROWD', 'Crowd')
  )
}
