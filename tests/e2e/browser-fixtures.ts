import { join } from 'node:path'
import { expect, test as base, type BrowserContext, type Page } from '@playwright/test'
import { createStaticPage } from './static-dom.ts'

export { expect }

/** Keep static markup isolated from the interactive page and its optional visits mock. */
export const test = base.extend<{ staticPage: Page; visitMethods: string[] }>({
  // A blocked style or script can leave a page that still passes its own checks.
  page: async ({ page }, run) => {
    const blocked: string[] = []
    page.on('console', (message) => {
      if (/violates the following Content Security Policy/u.test(message.text())) blocked.push(message.text())
    })
    await run(page)
    expect(blocked).toEqual([])
  },
  staticPage: async ({ browser }, run) => {
    const page = await createStaticPage(browser)

    try {
      await run(page)
    } finally {
      await page.context().close()
    }
  },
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

/** Serve prerendered Astro markup and its CSS when the suite has no shared preview server. */
export async function servePublicDocument(page: Page, baseURL: string, assets: string, path: string) {
  const documentURL = new URL(path, baseURL)
  const file = documentURL.pathname === '/' ? 'index' : documentURL.pathname.slice(1)

  await page.route('**/*', (route) => {
    const request = route.request()
    const url = new URL(request.url())

    if (request.isNavigationRequest() && request.url() === documentURL.href) {
      return route.fulfill({ path: join(assets, file + '.html'), contentType: 'text/html' })
    }

    if (url.origin === baseURL && /^\/_astro\/[\w.-]+\.css$/u.test(url.pathname)) {
      return route.fulfill({ path: join(assets, url.pathname), contentType: 'text/css' })
    }

    return route.abort('blockedbyclient')
  })
}
