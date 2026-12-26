import { defineConfig } from '@playwright/test'

const port = Number(process.env['E2E_PORT'] ?? '8790')

if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  throw new Error('Invalid E2E_PORT')
}

const baseURL = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: '.playwright',
  forbidOnly: true,
  fullyParallel: true,
  workers: 4,
  timeout: 45_000,
  expect: { timeout: 20_000 },
  reporter: 'list',
  use: {
    baseURL,
    channel: 'chrome',
    launchOptions: { args: ['--use-angle=metal'] },
    // The language of the browser must not send "/" to "/en".
    locale: 'it-IT',
    colorScheme: 'light',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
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
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
    reuseExistingServer: false,
  },
})
