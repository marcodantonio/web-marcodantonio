import { defineConfig } from '@playwright/test'
import { localBrowser, localServer, playwrightBase } from './config/playwright-base.ts'

const { port, baseURL, use } = localBrowser()

export default defineConfig({
  ...playwrightBase,
  fullyParallel: true,
  workers: 4,
  timeout: 45_000,
  expect: { timeout: 20_000 },
  use: {
    ...use,
    // The language of the browser must not send "/" to "/en".
    locale: 'it-IT',
    colorScheme: 'light',
  },
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 844 } } },
    { name: 'desktop', use: { viewport: { width: 1360, height: 850 } } },
  ],
  webServer: {
    command: 'node scripts/ci/preview.mjs',
    url: `${baseURL}/en`,
    env: {
      E2E_PORT: String(port),
      ASTRO_TELEMETRY_DISABLED: '1',
      CHAT: '0',
      // Exercise the configured Worker without inheriting any developer credentials.
      RESEND_API_KEY: crypto.randomUUID(),
      TURNSTILE_SECRET_KEY: crypto.randomUUID(),
    },
    ...localServer,
  },
})
