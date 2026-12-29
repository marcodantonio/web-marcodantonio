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
  const { env, observability } = worker

  return (
    observability?.enabled === false &&
    observability.redactQueryString === true &&
    observability.logs?.enabled === false &&
    observability.logs.invocationLogs === false &&
    observability.logs.persist === false &&
    observability.traces?.enabled === false &&
    observability.traces.persist === false &&
    env.AI?.type === 'ai' &&
    !('CONTACT_FROM_EMAIL' in env) &&
    !('RESEND_API_KEY' in env) &&
    env.EMAIL?.type === 'send-email' &&
    env.EMAIL.allowedSenderAddresses?.length === 1 &&
    env.EMAIL.allowedSenderAddresses[0] === 'contact@marcodantonio.it' &&
    env.EMAIL.destinationAddress === 'me@marcodantonio.it' &&
    env.MAIL_INBOX_DEV === undefined &&
    env.SMTP_RELAY_URL === undefined &&
    env.PUBLIC_RATE_LIMIT?.type === 'rate-limit' &&
    env.PUBLIC_RATE_LIMIT.namespace === '3101' &&
    env.PUBLIC_RATE_LIMIT.simple.limit === 120 &&
    env.PUBLIC_RATE_LIMIT.simple.period === 60 &&
    env.CONTACT_RATE_LIMIT?.type === 'rate-limit' &&
    env.CONTACT_RATE_LIMIT.namespace === '3102' &&
    env.CONTACT_RATE_LIMIT.simple.limit === 3 &&
    env.CONTACT_RATE_LIMIT.simple.period === 60 &&
    env.CROWD?.type === 'durable-object' &&
    env.CROWD.worker === workerName &&
    env.CROWD.exportName === 'Crowd' &&
    worker.exports?.Crowd?.storage === 'sqlite'
  )
}
