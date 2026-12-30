import { getTranslations, type Lang } from '../../src/i18n'
import { privacyPath } from '../../src/lib/locale'
import { expect, test } from './fixture'

for (const initial of ['it', 'en'] as const) {
  test(`privacy serves the ${initial} document and links both ways`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(privacyPath(initial) + '?view=work#content')
    await expect(page.locator('astro-island')).toHaveCount(0)
    const main = page.locator('body > main#content')
    const check = async (lang: Lang) => {
      const { title, sub, parts } = getTranslations(lang).privacy
      await expect(page).toHaveURL(privacyPath(lang) + '?view=work#content')
      await expect(page.getByRole('main')).toHaveCount(1)
      await expect(main.locator('h1')).toHaveText(title)
      await expect(main.locator('h2')).toHaveText(parts.map((part) => part.title))
      await expect(main.locator('p')).toHaveText([sub, ...parts.flatMap((part) => part.lines)])
    }

    await check(initial)
    const header = page.locator('header')
    await expect(header.locator('a[aria-current="page"]')).toHaveAttribute('lang', initial)

    for (const next of [initial === 'it' ? 'en' : 'it', initial] as const) {
      await header.locator(`a[lang="${next}"]`).press('Enter')
      await check(next)
      await expect(header.locator('a[aria-current="page"]')).toHaveAttribute('lang', next)
      expect(await page.context().cookies()).toContainEqual(expect.objectContaining({ name: 'lang', value: next }))
    }

    await page.emulateMedia({ media: 'print' })
    await expect(main.locator('h1')).toBeVisible()
  })
}

test.describe('native navigation', () => {
  test.use({ javaScriptEnabled: false })
  test('privacy language and home links work without hydration', async ({ page }) => {
    await page.goto('/it/privacy')
    await expect(page.locator('header a[lang="en"]')).toHaveAttribute('data-astro-prefetch', 'tap')
    await expect(
      page.locator('header a[aria-current][data-astro-prefetch], footer a[data-astro-prefetch]')
    ).toHaveCount(0)
    await page.locator('header a[lang="en"]').click()
    await expect(page).toHaveURL('/en/privacy')
    await expect(page.locator('main h1')).toHaveText(getTranslations('en').privacy.title)
    await expect(page.locator('header [data-part="mark"]')).toHaveAttribute('href', '/en#home')
  })
})

test('privacy follows theme changes across documents', async ({ page }) => {
  await page.goto('/it/privacy')
  await page.getByRole('button', { name: getTranslations('it').controls.themes.dark, exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.locator('header a[lang="en"]').click()
  await expect(
    page.getByRole('button', { name: getTranslations('en').controls.themes.dark, exact: true })
  ).toHaveAttribute('aria-pressed', 'true')
})

test('Lenis leaves cross-document language links with a matching fragment alone', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/it/privacy#content')
  const wheelHandled = () =>
    page.evaluate(
      () => !document.body.dispatchEvent(new WheelEvent('wheel', { deltaY: -1, bubbles: true, cancelable: true }))
    )
  await expect.poll(wheelHandled).toBe(true)
  await page.locator('header a[lang="en"]').click()
  await expect(page).toHaveURL('/en/privacy#content')
  await page.waitForLoadState('domcontentloaded')
  await expect.poll(wheelHandled).toBe(true)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(wheelHandled).toBe(false)
})
