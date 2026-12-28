import type { Browser } from '@playwright/test'

/** Parse inert HTML in a fresh context. The caller closes the context after each test. */
export async function createStaticPage(browser: Browser) {
  const context = await browser.newContext({ javaScriptEnabled: false, serviceWorkers: 'block' })

  try {
    await context.route('**/*', (route) => route.abort('blockedbyclient'))

    return await context.newPage()
  } catch (error) {
    await context.close()
    throw error
  }
}
