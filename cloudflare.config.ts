import { workerDefaults } from './config/worker-defaults.ts'
import process from 'node:process'
import { bindings, defineConfig, exports, triggers } from 'cf/config'
import { contactSender, hosts, siteEmail } from './src/site-identity.ts'
import { nativeRateLimit } from './config/rate-limit.ts'

const NAME = 'web-marcodantonio'

export default defineConfig({
  worker: {
    name: NAME,
    entrypoint: './worker/index.ts',
    ...workerDefaults({ node: false, operationalLogs: false }),
    domains: hosts,
    triggers: [triggers.scheduled({ schedule: '17 3 * * *' })],
    assets: {
      notFoundHandling: '404-page',
      // The Worker chooses the language of the first page and answers the API. All the rest is static.
      runWorkerFirst: ['/', '/api', '/api/*', '/cv/*'],
    },
    exports: { Crowd: exports.durableObject({ storage: 'sqlite' }) },
    env: {
      ...(process.env.DEV_INBOX_LAUNCH === '1' && {
        MAIL_INBOX_DEV: bindings.text('1'),
        ...(process.env.MAIL_INBOX_TOKEN && { MAIL_INBOX_TOKEN: bindings.text(process.env.MAIL_INBOX_TOKEN) }),
      }),
      ASSETS: bindings.assets(),
      // The chat.
      AI: bindings.ai(),
      // Statistics of the visits and scores of the games.
      DB: bindings.d1({ name: 'db-prod-marcodantonio', id: '9b5be4e6-4646-4caf-9866-edd6d8c27365' }),
      // The visitors who are on the map now. It saves nothing.
      CROWD: bindings.durableObject({ worker: NAME, exportName: 'Crowd' }),
      EMAIL: bindings.sendEmail({
        allowedSenderAddresses: [contactSender.email],
        destinationAddress: siteEmail,
      }),
      PUBLIC_RATE_LIMIT: bindings.rateLimit(nativeRateLimit('3101', 120)),
      CONTACT_RATE_LIMIT: bindings.rateLimit(nativeRateLimit('3102', 3)),
      TURNSTILE_SECRET_KEY: bindings.secret(),
    },
  },
})
