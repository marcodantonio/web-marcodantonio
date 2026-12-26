import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { dictionary, type Lang } from '../../src/i18n'
import { explorePath, homePath } from '../../src/lib/locale'
import type { ModelContextTool } from '../../src/lib/model-context'
import { expect, test } from './fixture'

declare global {
  interface Window {
    webMcpTools: { tool: ModelContextTool; signal: AbortSignal }[]
  }
}

const names = ['scroll_to_section', 'focus_contact_form', 'download_cv', 'copy_email'] as const
const active = names.map((name) => ({ name, aborted: false }))
const released = names.map((name) => ({ name, aborted: true }))

async function execute(page: Page, name: (typeof names)[number]) {
  await page.evaluate((name) => {
    const current = window.webMcpTools.find(({ tool, signal }) => tool.name === name && !signal.aborted)

    if (!current) {
      throw new Error(`Missing ${name}`)
    }

    return current.tool.execute({})
  }, name)
}

async function checkCv(page: Page, lang: Lang) {
  const [tab] = await Promise.all([page.context().waitForEvent('page'), execute(page, 'download_cv')])
  await expect(tab).toHaveURL(`/cv/${lang}`)
  await tab.close()
}

test('WebMCP follows the home language and releases the tools on the map', async ({ page, context, baseURL }) => {
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())

    if (url.origin === 'https://challenges.cloudflare.com' && url.pathname === '/turnstile/v0/api.js') {
      return route.fulfill({ contentType: 'application/javascript', body: '' })
    }

    if (url.origin !== baseURL || url.pathname.startsWith('/api/')) {
      return route.abort()
    }

    // Let the real popup open, without asking the Worker to fetch a PDF.
    if (url.pathname.startsWith('/cv/')) {
      return route.fulfill({ contentType: 'text/html', body: '<title>CV</title>' })
    }

    return route.continue()
  })
  await page.addInitScript(() => {
    window.webMcpTools = []
    Object.defineProperty(document, 'modelContext', {
      value: {
        registerTool(tool: ModelContextTool, { signal }: { signal: AbortSignal }) {
          window.webMcpTools.push({ tool, signal })
        },
      },
    })
  })
  // Keep the entire history in this document. A full reload would hide a missing cleanup.
  const registrations = () =>
    page.evaluate(() => window.webMcpTools.map(({ tool, signal }) => ({ name: tool.name, aborted: signal.aborted })))

  await page.goto(homePath('it'))
  await expect(page.locator('html')).toHaveAttribute('lang', 'it')
  await expect.poll(registrations).toEqual(active)
  await checkCv(page, 'it')

  await page.getByRole('button', { name: 'EN, English', exact: true }).click()
  await expect(page).toHaveURL(homePath('en'))
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect.poll(registrations).toEqual([...released, ...active])
  await checkCv(page, 'en')

  await page.getByRole('link', { name: dictionary.en.explore.enter, exact: true }).click()
  await expect(page).toHaveURL(explorePath('en'))
  const transition = page.locator('[data-part="descent"]')
  await expect(page.getByRole('main')).toHaveAttribute('data-state', 'on')
  await expect(transition).toHaveAttribute('data-act', 'off')
  expect(await registrations()).toEqual([...released, ...released])

  await page.getByRole('button', { name: 'IT, Italiano', exact: true }).click()
  await expect(page).toHaveURL(explorePath('it'))
  await expect(page.locator('html')).toHaveAttribute('lang', 'it')
  expect(await registrations()).toEqual([...released, ...released])

  await page.getByRole('link', { name: dictionary.it.explore.up, exact: true }).click()
  await expect(page).toHaveURL(`${homePath('it')}#contact`)
  await expect(transition).toHaveAttribute('data-act', 'off')
  await expect.poll(registrations).toEqual([...released, ...released, ...active])
  await checkCv(page, 'it')
  await execute(page, 'focus_contact_form')
  const email = page.getByRole('textbox', { name: dictionary.it.contact.email, exact: true })
  await expect(email).toBeFocused()
  await expect(email).toBeInViewport()
  const results = await new AxeBuilder({ page }).options({ rules: { 'target-size': { enabled: true } } }).analyze()
  expect(results.violations).toEqual([])
})
