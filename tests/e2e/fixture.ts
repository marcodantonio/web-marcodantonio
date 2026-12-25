import { expect, test as base, type Page } from '@playwright/test'

export { expect }

/** Every test: the consent has an answer, and an error of the page makes the test fail. */
export const test = base.extend<{ pageErrors: string[] }>({
  pageErrors: [
    async ({ baseURL, context, page }, run) => {
      const errors: string[] = []
      await context.addCookies([{ name: 'consent', value: 'no', url: baseURL ?? '' }])
      page.on('pageerror', (error) => errors.push(String(error)))
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(`${message.text()} (${message.location().url})`)
      })
      await run(errors)
      expect(errors, 'errors of the page').toEqual([])
    },
    { auto: true },
  ],
})

export const readSidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
