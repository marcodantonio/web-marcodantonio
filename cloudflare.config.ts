import process from 'node:process'
import { bindings, defineConfig, exports, triggers } from 'cf/config'
import { hosts } from './worker/lib/hosts.ts'
import { nativeRateLimit } from './config/rate-limit.ts'

const NAME = 'web-marcodantonio'
const contactSender = 'contact@marcodantonio.it'

export default defineConfig({
  worker: {
    name: NAME,
    entrypoint: './worker/index.ts',
    compatibilityDate: '2026-12-01',
    compatibilityFlags: ['nodejs_compat', 'fetch_redirect_error'],
    domains: hosts,
    triggers: [triggers.scheduled({ schedule: '17 3 * * *' })],
    workersDev: false,
    previewUrls: false,
    observability: {
      enabled: false,
      redactQueryString: true,
      logs: { enabled: false, invocationLogs: false, persist: false },
      traces: { enabled: false, persist: false },
    },
    assets: {
      notFoundHandling: '404-page',
      // The Worker chooses the language of the first page and answers the API. All the rest is static.
      runWorkerFirst: ['/', '/api/*', '/cv/*'],
    },
    exports: { Crowd: exports.durableObject({ storage: 'sqlite' }) },
    env: {
      ...(process.env.DEV_INBOX_LAUNCH === '1' && {
        MAIL_INBOX_DEV: bindings.text('1'),
        SMTP_RELAY_URL: bindings.text('http://127.0.0.1:8027/send-email'),
        ...(process.env.RELAY_TOKEN && { SMTP_RELAY_TOKEN: bindings.text(process.env.RELAY_TOKEN) }),
      }),
      ASSETS: bindings.assets(),
      // The chat.
      AI: bindings.ai(),
      // Statistics of the visits and scores of the games.
      DB: bindings.d1({ name: 'db-prod-marcodantonio', id: '9b5be4e6-4646-4caf-9866-edd6d8c27365' }),
      // The visitors who are on the map now. It saves nothing.
      CROWD: bindings.durableObject({ worker: NAME, exportName: 'Crowd' }),
      CONTACT_FROM_EMAIL: bindings.text(contactSender),
      EMAIL: bindings.sendEmail({
        allowedSenderAddresses: [contactSender],
        destinationAddress: 'me@marcodantonio.it',
      }),
      PUBLIC_RATE_LIMIT: bindings.rateLimit(nativeRateLimit('3101', 120)),
      CONTACT_RATE_LIMIT: bindings.rateLimit(nativeRateLimit('3102', 3)),
      TURNSTILE_SECRET_KEY: bindings.secret(),
    },
  },
})
