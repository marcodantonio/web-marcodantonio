import { localBrowser, localServer, type BrowserSite } from './playwright-base.ts'

const { port, baseURL, use } = localBrowser()

/** Navigation and motion scenarios require both desktop and phone layouts. */
export const site: BrowserSite = {
  desktop: { width: 1360, height: 850 },
  fullPhone: true,
  responsive: { path: '/privacy' },
  options: {
    use: {
      ...use,
      // The language of the browser must not send "/" to "/en".
      locale: 'it-IT',
      colorScheme: 'light',
    },
    webServer: {
      command: 'node scripts/ci/preview.mjs',
      url: `${baseURL}/en`,
      env: {
        E2E_PORT: String(port),
        ASTRO_TELEMETRY_DISABLED: '1',
        CHAT: '0',
        TURNSTILE_SECRET_KEY: crypto.randomUUID(),
      },
      ...localServer,
    },
  },
}
