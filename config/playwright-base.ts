import type { PlaywrightTestConfig } from '@playwright/test'
import { localChrome } from './local-chrome.ts'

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
  use: {
    browserName: 'chromium',
    channel: 'chrome',
    launchOptions: localChrome,
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
} satisfies PlaywrightTestConfig

/** Configure Chrome for sites served by a single loopback preview. */
export function localBrowser() {
  const port = Number(process.env['E2E_PORT'] ?? '8790')

  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error('Invalid E2E_PORT')
  }

  const baseURL = `http://127.0.0.1:${port}`
  const use = {
    ...playwrightBase.use,
    baseURL,
    launchOptions: { args: [...localChrome.args, '--use-angle=metal'] },
  } satisfies PlaywrightTestConfig['use']

  return { port, baseURL, use }
}

/** Allow the preview process to clean up its temporary state. */
export const localServer = {
  gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
  reuseExistingServer: false,
} as const

type Viewport = { width: number; height: number }

/** Site-specific preview, scheduling and public page for the responsive audit. */
export type BrowserSite = {
  desktop: Viewport
  fullPhone?: boolean
  responsive: { path: string; assets?: string }
  options: Pick<
    PlaywrightTestConfig,
    'globalSetup' | 'fullyParallel' | 'workers' | 'timeout' | 'expect' | 'use' | 'webServer'
  >
}

/** Keep viewport-only phone suites intact and scope new touch runs to the responsive spec. */
export function browserProjects({ desktop, fullPhone }: BrowserSite) {
  return [
    { name: 'desktop', use: { viewport: desktop } },
    {
      name: 'phone',
      ...(fullPhone ? {} : { testMatch: /[/\\]responsive\.spec\.ts$/u }),
      grepInvert: /@desktop-only\b/u,
      use: {
        viewport: { width: 390, height: 844 },
        ...(fullPhone ? {} : { isMobile: true, hasTouch: true }),
      },
    },
  ] satisfies PlaywrightTestConfig['projects']
}
