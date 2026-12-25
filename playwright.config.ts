import { defineConfig } from '@playwright/test'

const port = process.env['E2E_PORT'] ?? '8790'
const baseURL = `http://localhost:${port}`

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
    command: `npx astro preview --port ${port} --ignore-lock`,
    url: `${baseURL}/en`,
    env: { ASTRO_TELEMETRY_DISABLED: '1' },
    reuseExistingServer: false,
  },
})
