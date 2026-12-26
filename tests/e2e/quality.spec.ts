import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { CROWD_PATH } from '../../src/features/explore/lib/steps'
import { dictionary, type Lang } from '../../src/i18n'
import { explorePath, homePath, missingPath, privacyPath } from '../../src/lib/locale'
import { expect, readSidewaysScroll, test } from './fixture'

test.beforeEach(async ({ baseURL, context }) => {
  // Axe sees an empty map. The page tests exercise the real socket and validate its first frame.
  await context.routeWebSocket(CROWD_PATH, () => undefined)
  await context.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const read = request.method() === 'GET'

    if (read && url.origin === baseURL && !url.pathname.startsWith('/api/')) {
      return route.continue()
    }

    // Focusing a field preloads Turnstile. Keep it offline and never issue a token.
    if (read && url.origin === 'https://challenges.cloudflare.com' && url.pathname === '/turnstile/v0/api.js') {
      return route.fulfill({ contentType: 'application/javascript', body: '' })
    }

    await route.abort()
    throw new Error(`Unexpected ${request.method()} request to ${url.pathname}`)
  })
})

async function visit(page: Page, path: string, lang: Lang) {
  const response = await page.goto(path)
  expect(response?.status()).toBe(200)
  await expect(page.locator('html')).toHaveAttribute('lang', lang)
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0)
  await expect(page.getByRole('main')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

async function audit(page: Page) {
  // Keep the full default ruleset and add the opt-in WCAG 2.2 AA check.
  const results = await new AxeBuilder({ page }).options({ rules: { 'target-size': { enabled: true } } }).analyze()
  expect.soft(await readSidewaysScroll(page), 'horizontal overflow').toBe(0)
  expect(results.violations).toEqual([])
}

async function openForm(page: Page, lang: Lang, chapter: 'contact' | 'ask') {
  await visit(page, homePath(lang), lang)
  const { controls, nav } = dictionary[lang]
  const header = page.getByRole('banner')

  if (test.info().project.name === 'phone') {
    await header.getByRole('button', { name: controls.menu }).click()
  }

  await header.getByRole('link', { name: nav[chapter], exact: true }).click()
  await expect(page).toHaveURL(`${homePath(lang)}#${chapter}`)
  const section = page.locator(`#${chapter}`)
  const form = section.locator('form')
  await expect(section).toBeInViewport()
  await form.scrollIntoViewIfNeeded()
  await expect(form).toBeInViewport()
}

async function fillContact(page: Page, lang: Lang) {
  const { contact } = dictionary[lang]
  await openForm(page, lang, 'contact')
  const email = page.getByRole('textbox', { name: contact.email, exact: true })
  const message = page.getByRole('textbox', { name: contact.message, exact: true })
  const send = page.getByRole('button', { name: contact.send, exact: true })
  await email.fill('visitor@example.test')
  await email.press('Tab')
  await expect(message).toBeFocused()
  await message.fill(contact.sub)
  await expect(send).toBeEnabled()

  return { email, message, send }
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`axe ${colorScheme}`, () => {
    test.use({ colorScheme, contextOptions: { reducedMotion: 'reduce' } })

    for (const lang of ['it', 'en'] as const) {
      const t = dictionary[lang]

      test(`${lang} home`, async ({ page }) => {
        await visit(page, homePath(lang), lang)
        await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
        await expect(page.locator('html')).toHaveAttribute('data-stage', 'on')
        await audit(page)
      })

      test(`${lang} contact`, async ({ page }) => {
        await fillContact(page, lang)
        await audit(page)
      })

      test(`${lang} contact shows a Sonner alert and keeps the draft on timeout`, async ({ page }) => {
        await page.clock.install()
        const { email, message, send } = await fillContact(page, lang)
        const feedback = page.getByRole('region', { name: t.nav.contact })
        await expect(feedback).toHaveAttribute('aria-live', 'polite')
        await send.click()
        await expect(page.getByRole('button', { name: t.contact.sending, exact: true })).toBeDisabled()
        // Pass the guard's 15-second load limit without ever obtaining a token.
        await page.clock.fastForward(16_000)
        const toast = feedback.locator('[data-sonner-toast][data-type="error"]')
        await expect(feedback.getByRole('list')).toHaveAttribute('data-sonner-theme', colorScheme)
        await expect(toast).toBeVisible()
        await expect(toast).toHaveText(t.errors.security)
        await expect(toast).toBeInViewport()
        await expect(email).toHaveValue('visitor@example.test')
        await expect(message).toHaveValue(t.contact.sub)
        await expect(send).toBeEnabled()
        await audit(page)
      })

      test(`${lang} chat`, async ({ page }) => {
        await openForm(page, lang, 'ask')
        const question = page.getByRole('textbox', { name: t.ask.placeholder })
        const send = page.getByRole('button', { name: t.ask.send, exact: true })
        await expect(send).toBeDisabled()
        await question.fill(t.ask.title)
        await expect(send).toBeEnabled()
        await question.press('Tab')
        await expect(send).toBeFocused()
        await audit(page)
      })

      test(`${lang} explore loading`, async ({ page }) => {
        // Hold the real map download until axe has inspected the loading screen.
        const download = Promise.withResolvers<void>()
        await page.route('/explore/world.bin', async (route) => {
          await download.promise
          await route.fallback()
        })

        try {
          await visit(page, explorePath(lang), lang)
          const loading = page.getByRole('region', { name: t.explore.loading, exact: true })
          await expect(loading.getByRole('progressbar', { name: t.explore.loading, exact: true })).toBeVisible()
          await audit(page)
        } finally {
          download.resolve()
        }
      })

      test(`${lang} explore`, async ({ page }) => {
        await visit(page, explorePath(lang), lang)
        await expect(page.getByRole('main')).toHaveAttribute('data-state', 'on')
        await expect(page.getByRole('progressbar', { name: t.explore.loading })).toBeHidden()
        // The map follows its own day/night cycle until a theme is selected.
        await page.getByRole('button', { name: t.controls.themes[colorScheme], exact: true }).click()
        await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
        await audit(page)
      })

      for (const path of [privacyPath(lang), missingPath(lang)]) {
        test(`${lang} ${path}`, async ({ page }) => {
          await visit(page, path, lang)
          await audit(page)
        })
      }
    }

    test('en /docs/api', async ({ page }) => {
      await visit(page, '/docs/api', 'en')
      await audit(page)
    })
  })
}
