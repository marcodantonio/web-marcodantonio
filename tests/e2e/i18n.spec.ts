import AxeBuilder from '@axe-core/playwright'
import { en, homeSeo as enSeo } from '../../src/i18n/en'
import { it, homeSeo as itSeo } from '../../src/i18n/it'
import { explorePath, homePath, missingPath, privacyPath } from '../../src/lib/locale'
import { expect, test } from './fixture'

test.beforeEach(async ({ baseURL, context }) => {
  await context.route('**/*', (route) =>
    new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort()
  )
})

test.describe('prerendered translations', () => {
  test.use({ javaScriptEnabled: false })

  for (const lang of ['it', 'en'] as const) {
    test(`${lang} pages have localized content before hydration`, async ({ page }) => {
      const copy = { it, en }[lang]
      const seo = { it: itSeo, en: enSeo }[lang]
      await page.goto(homePath(lang))
      await expect(page.locator('html')).toHaveAttribute('lang', lang)
      await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', seo.description)
      await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute('content', seo.imageText)
      await expect(page.locator('a[download]')).toHaveText(copy.hero.ctaCV)
      await expect(page.locator('header [data-part="skip"]')).toHaveText(copy.controls.skip)
      await expect(page.locator('#about strong')).toHaveText('Software Developer')

      for (const [path, title] of [
        [explorePath(lang), copy.explore.title],
        [privacyPath(lang), copy.privacy.title],
        [missingPath(lang), copy.missing.title],
      ] as const) {
        await page.goto(path)
        await expect(page.locator('html')).toHaveAttribute('lang', lang)
        await expect(page.locator('main h1')).toHaveText(title)
        await expect(page).toHaveTitle(`${title} - Marco D'Antonio`)
      }
    })
  }
})

test('switching languages updates the same stage and preserves the address and language cookie', async ({ page }) => {
  await page.goto('/?view=work#home')
  const root = page.locator('html')
  await expect(root).toHaveAttribute('data-stage', 'on')
  const stage = await page.locator('canvas[data-part="stage"]').elementHandle()

  for (const lang of ['en', 'it'] as const) {
    const copy = { it, en }[lang]
    const button = page.locator(`header button[lang="${lang}"]`)
    await button.press('Enter')
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(root).toHaveAttribute('lang', lang)
    await expect(root).not.toHaveAttribute('data-decoding')
    await expect(page).toHaveURL(`${homePath(lang)}?view=work#home`)
    await expect(page.locator('header [data-part="skip"]')).toHaveText(copy.controls.skip)
    await expect(page.locator('a[download]')).toHaveText(copy.hero.ctaCV)
    await expect(page.locator('a[download]')).toHaveAttribute('href', `/cv/${lang}`)
    expect(await stage.evaluate((canvas) => canvas.isConnected)).toBe(true)
    expect(await page.context().cookies()).toContainEqual(expect.objectContaining({ name: 'lang', value: lang }))
    const metadata = { it: itSeo, en: enSeo }[lang]
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', metadata.description)
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute('content', metadata.imageText)
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute(
      'content',
      lang === 'en' ? 'en_US' : 'it_IT'
    )
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://marcodantonio.it' + homePath(lang)
    )
    const facts = await page.locator('script[type="application/ld+json"]').textContent()
    expect(JSON.parse(facts!)['@graph']).toContainEqual(
      expect.objectContaining({ '@type': 'ProfilePage', description: metadata.description, inLanguage: lang })
    )
    const results = await new AxeBuilder({ page }).options({ rules: { 'target-size': { enabled: true } } }).analyze()
    expect(results.violations).toEqual([])
  }
})

test('switching languages updates privacy and 404 titles and preserves the 404 address', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/privacy?example=1')
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0)
  await page.locator('header button[lang="en"]').press('Enter')
  await expect(page).toHaveURL('/en/privacy?example=1')
  await expect(page).toHaveTitle(en.privacy.title + " - Marco D'Antonio")
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', en.privacy.sub)
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://marcodantonio.it/en/privacy')
  const missing = await page.request.get('/en/missing-page?example=1')
  expect(missing.status()).toBe(404)
  expect(await missing.text()).toContain(en.missing.title)
  const address = missingPath('en') + '?example=1'
  await page.goto(address)
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.locator('header button[lang="it"]').press('Enter')
  await expect(page).toHaveTitle(it.missing.title + " - Marco D'Antonio")
  await expect(page).toHaveURL(address)
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex')
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0)
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations).toEqual([])
})
