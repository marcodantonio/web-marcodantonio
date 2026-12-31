import type { PlaywrightTestConfig } from '@playwright/test'
import { browserHost, browserPort, defaultBrowserPort } from './browser-server.ts'
import { localChrome } from './local-chrome.ts'
import { browserOutput } from './playwright-startup.ts'

/** Run the browser suites from the same directory and forbid focused tests. */
export const playwrightBase = {
  testDir: 'tests/e2e',
  outputDir: browserOutput(browserPort(process.env['E2E_PORT'] ?? defaultBrowserPort), process.env),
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
  const port = browserPort(process.env['E2E_PORT'] ?? defaultBrowserPort)
  const baseURL = `http://${browserHost}:${port}`
  const use = {
    ...playwrightBase.use,
    baseURL,
    launchOptions: { args: [...localChrome.args, '--use-angle=metal'] },
  } satisfies PlaywrightTestConfig['use']

  return { port, baseURL, use }
}

type Layout = {
  desktop: { width: number; height: number }
  fullPhone: boolean
  responsive: { path: string; assets?: string }
}

type SerialSuite = {
  globalSetup: string
  expectTimeout: number
}

type Profile = Layout & {
  server:
    | (SerialSuite & { kind: 'fixture'; timeout: number; workers: number })
    | (SerialSuite & { kind: 'astro'; ready: string })
    | { kind: 'preview'; ready: string; env: { [name: string]: string } }
  use?: {
    locale?: string
    colorScheme?: 'light' | 'dark' | 'no-preference'
    actionTimeout?: number
    navigationTimeout?: number
  }
}

/** Site-specific scheduling and public page for the responsive audit. */
export type BrowserSite = Layout & {
  server: Profile['server']['kind']
  options: Pick<
    PlaywrightTestConfig,
    'globalSetup' | 'fullyParallel' | 'workers' | 'timeout' | 'expect' | 'use' | 'webServer'
  >
}

/** Keep site overrides separate from the Chrome launch policy and server lifecycle. */
export function defineBrowserSite({ server, use, ...profile }: Profile): BrowserSite {
  // Suites with a shared setup own their state, so each worker runs its files in order.
  const schedule =
    server.kind === 'preview'
      ? { globalSetup: './config/playwright-startup.ts' }
      : {
          globalSetup: server.globalSetup,
          fullyParallel: false,
          workers: server.kind === 'fixture' ? server.workers : 1,
          expect: { timeout: server.expectTimeout },
        }

  if (server.kind === 'fixture') {
    return {
      ...profile,
      server: server.kind,
      options: { ...schedule, timeout: server.timeout, use: { ...playwrightBase.use, ...use } },
    }
  }

  const browser = localBrowser()
  const astro = server.kind === 'astro'

  return {
    ...profile,
    server: server.kind,
    options: {
      ...schedule,
      use: { ...browser.use, ...use },
      webServer: {
        command: astro ? 'node scripts/e2e-server.mjs' : 'node scripts/ci/preview.mjs',
        url: browser.baseURL + server.ready,
        env: {
          ...(astro ? { PUBLIC_APP_URL: browser.baseURL } : server.env),
          E2E_PORT: String(browser.port),
          ASTRO_TELEMETRY_DISABLED: '1',
        },
        ...(astro ? { timeout: 120_000 } : {}),
        gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
        reuseExistingServer: false,
      },
    },
  }
}

/** Keep viewport-only phone suites intact and cover user journeys on touch devices. */
export function browserProjects({ desktop, fullPhone }: BrowserSite) {
  const journeys = /[/\\](?:responsive|web-journey|mobile-flow)\.spec\.(?:ts|mjs)$/u
  const desktopOnly = /@desktop-only\b/u

  return [
    { name: 'desktop', use: { viewport: desktop } },
    {
      name: 'phone',
      ...(fullPhone ? {} : { testMatch: journeys }),
      grepInvert: desktopOnly,
      use: {
        viewport: { width: 390, height: 844 },
        ...(fullPhone ? {} : { isMobile: true, hasTouch: true }),
      },
    },
    {
      name: 'tablet',
      testMatch: journeys,
      grepInvert: desktopOnly,
      use: { viewport: { width: 768, height: 1024 }, isMobile: true, hasTouch: true },
    },
  ] satisfies PlaywrightTestConfig['projects']
}
