import { expectAccessible } from './axe.ts'
import { dictionary } from '../../src/i18n'
import { privacyPath } from '../../src/lib/locale'
import { expect, test } from './fixture'

test.use({ contextOptions: { reducedMotion: 'reduce' } })

for (const lang of ['it', 'en'] as const) {
  test(`${lang} an early footer refusal revokes a saved yes before tracking starts`, async ({
    page,
    context,
    baseURL,
    visitMethods,
  }) => {
    const { consent } = dictionary[lang]

    await context.addCookies([{ name: 'consent', value: 'yes', url: baseURL ?? '' }])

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
    await expect.poll(() => visitMethods).toEqual(['DELETE'])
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
    await expectAccessible(page, { targetSize: true })
    expect(visitMethods).toEqual(['DELETE'])

    await panel.getByRole('button', { name: consent.yes, exact: true }).click()
    await expect.poll(() => visitMethods).toEqual(['DELETE', 'POST'])
    await settings.click()
    await expect(panel).toContainText(consent.now.yes)
    await panel.getByRole('button', { name: consent.no, exact: true }).click()
    await expect.poll(() => visitMethods).toEqual(['DELETE', 'POST', 'DELETE'])
  })
}
