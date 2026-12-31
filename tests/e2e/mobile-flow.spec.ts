import { expectAccessible } from './axe.ts'
import { expect, readSidewaysScroll, test } from './fixture'

test.use({ hasTouch: true, reducedMotion: 'reduce' })

test('switching language by touch updates the CV and keeps the selected language after reload', async ({ page }) => {
  await page.goto('/it?view=work#home')
  await expect(page.locator('html')).toHaveAttribute('data-site-ready', '')
  await page.locator('header button[lang="en"]').tap()
  await expect(page).toHaveURL('/en?view=work#home')
  await expect(page.locator('a[download]')).toHaveAttribute('href', '/cv/en')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('header button[lang="en"]')).toHaveAttribute('aria-pressed', 'true')
  expect(await readSidewaysScroll(page)).toBe(0)
  await expectAccessible(page)
})
