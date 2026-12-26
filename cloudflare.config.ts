import { bindings, defineConfig, exports } from 'cf/config'
import { hosts } from './worker/lib/hosts.ts'

const NAME = 'web-portfolio'

export default defineConfig({
  worker: {
    name: NAME,
    entrypoint: './worker/index.ts',
    compatibilityDate: '2026-12-01',
    compatibilityFlags: ['nodejs_compat', 'fetch_redirect_error'],
    domains: hosts,
    workersDev: false,
    previewUrls: false,
    observability: { enabled: false },
    assets: {
      notFoundHandling: '404-page',
      // The Worker chooses the language of the first page and answers the API. All the rest is static.
      runWorkerFirst: ['/', '/api/*', '/cv/*'],
    },
    exports: { Crowd: exports.durableObject({ storage: 'sqlite' }) },
    env: {
      ASSETS: bindings.assets(),
      // The chat.
      AI: bindings.ai(),
      // Statistics of the visits and scores of the games.
      VISITS: bindings.d1({ name: 'db-prod-marcodantonio', id: '9b5be4e6-4646-4caf-9866-edd6d8c27365' }),
      // The visitors who are on the map now. It saves nothing.
      CROWD: bindings.durableObject({ worker: NAME, exportName: 'Crowd' }),
      RESEND_API_KEY: bindings.secret(),
      TURNSTILE_SECRET_KEY: bindings.secret(),
    },
  },
})
