import type { BrowserContext, Page } from '@playwright/test'

/** Allow local assets only. Record consent changes without writing visit data. */
export async function mockVisits(context: BrowserContext, baseURL: string | undefined) {
  const methods: string[] = []
  await context.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())

    if (url.origin === baseURL && url.pathname === '/api/visits') {
      methods.push(request.method())

      return route.fulfill({ status: 204 })
    }

    if (url.origin === baseURL && request.method() === 'GET' && !url.pathname.startsWith('/api/')) {
      return route.continue()
    }

    await route.abort()
    throw new Error(`Unexpected ${request.method()} request to ${url.pathname}`)
  })

  return methods
}

/** Measure horizontal overflow in CSS pixels at the current viewport. */
export const readSidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
