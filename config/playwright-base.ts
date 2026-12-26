import type { PlaywrightTestConfig } from '@playwright/test'

/** Run the browser suites from the same directory and forbid focused tests. */
export const playwrightBase = {
  testDir: 'tests/e2e',
  outputDir: '.playwright',
  forbidOnly: true,
  fullyParallel: true,
  workers: 4,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 20_000 },
  reporter: 'list',
} satisfies PlaywrightTestConfig

/** Configure Chrome for sites served by a single loopback preview. */
export function localBrowser() {
  const port = Number(process.env['E2E_PORT'] ?? '8790')

  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error('Invalid E2E_PORT')
  }

  const baseURL = `http://127.0.0.1:${port}`
  const use = {
    baseURL,
    channel: 'chrome',
    launchOptions: { args: ['--use-angle=metal'] },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  } satisfies PlaywrightTestConfig['use']

  return { port, baseURL, use }
}

/** Allow the preview process to clean up its temporary state. */
export const localServer = {
  gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
  reuseExistingServer: false,
} as const
