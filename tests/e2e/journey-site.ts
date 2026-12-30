import type { Page } from '@playwright/test'

type Journey = {
  path: string
  panelSelector: string
  triggerSelector: string
  openingName: string
  hydration?: { selector: string; count: number }
  prepare?: (page: Page, baseURL: string) => Promise<void>
}

/** Open the consent panel on the hydrated privacy page. */
export const journey: Journey = {
  path: '/privacy',
  panelSelector: '#consent',
  triggerSelector: 'button[popovertarget="consent"]',
  openingName: '/privacy',
  hydration: { selector: 'astro-island[ssr]', count: 0 },
}
