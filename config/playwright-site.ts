import { defineBrowserSite } from './playwright-base.ts'

/** Navigation and motion scenarios require both desktop and phone layouts. */
export const site = defineBrowserSite({
  desktop: { width: 1360, height: 850 },
  fullPhone: true,
  responsive: { path: '/it/privacy' },
  server: {
    kind: 'preview',
    ready: '/en',
    env: {
      CHAT: '0',
      TURNSTILE_SECRET_KEY: crypto.randomUUID(),
    },
  },
  // The language of the browser must not send the home page to /en.
  use: { locale: 'it-IT', colorScheme: 'light' },
})
