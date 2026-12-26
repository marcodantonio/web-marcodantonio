import { expect, test as base, type BrowserContext, type Page } from '@playwright/test'

export { expect }

/** Only tests requesting visitMethods intercept traffic. Each context gets its own log. */
export const test = base.extend<{ visitMethods: string[] }>({
  visitMethods: async ({ context, baseURL }, run) => {
    if (!baseURL) {
      throw new Error('The visits fixture requires a local baseURL')
    }

    await run(await mockVisits(context, baseURL))
  },
})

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
