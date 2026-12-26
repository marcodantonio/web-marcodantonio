import AxeBuilder from '@axe-core/playwright'
import { dictionary } from '../../src/i18n'
import { privacyPath } from '../../src/lib/locale'
import { expect, test } from './fixture'

test.use({ contextOptions: { reducedMotion: 'reduce' } })

for (const lang of ['it', 'en'] as const) {
  test(`${lang} an early footer refusal revokes a saved yes before tracking starts`, async ({
    page,
    context,
    baseURL,
  }) => {
    const { consent } = dictionary[lang]
    const methods: string[] = []

    await context.addCookies([{ name: 'consent', value: 'yes', url: baseURL ?? '' }])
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

    // Freeze before navigation so hydration and actionability checks cannot consume the delay.
    await page.clock.install()
    await page.clock.pauseAt(new Date(Date.now() + 60_000))
    await page.goto(privacyPath(lang))
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0)
    const panel = page.locator('#consent')
    const settings = page.getByRole('button', { name: consent.settings, exact: true })
    await expect(panel).toBeHidden()
    await settings.click()
    await panel.getByRole('button', { name: consent.no, exact: true }).click()
    await expect(panel).toBeHidden()
    await expect.poll(() => methods).toEqual(['DELETE'])
    await page.clock.fastForward(1500)
    await expect(panel).toBeHidden()
    await page.clock.resume()
    expect((await context.cookies()).find(({ name }) => name === 'consent')).toMatchObject({
      value: 'no',
      path: '/',
      sameSite: 'Lax',
    })

    await settings.click()
    await expect(panel).toHaveAccessibleName(consent.title)
    await expect(panel).toContainText(consent.now.no)
    const results = await new AxeBuilder({ page }).options({ rules: { 'target-size': { enabled: true } } }).analyze()
    expect(results.violations).toEqual([])
    expect(methods).toEqual(['DELETE'])

    await panel.getByRole('button', { name: consent.yes, exact: true }).click()
    await expect.poll(() => methods).toEqual(['DELETE', 'POST'])
    await settings.click()
    await expect(panel).toContainText(consent.now.yes)
    await panel.getByRole('button', { name: consent.no, exact: true }).click()
    await expect.poll(() => methods).toEqual(['DELETE', 'POST', 'DELETE'])
  })
}
