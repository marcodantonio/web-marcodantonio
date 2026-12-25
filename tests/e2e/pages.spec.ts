import type { Page } from '@playwright/test'
import { expect, readSidewaysScroll, test } from './fixture'

async function open(page: Page, path: string) {
  const response = await page.goto(path)
  expect(response?.status()).toBe(200)
  await waitForReact(page)
}

const waitForReact = (page: Page) => expect(page.locator('astro-island[ssr]')).toHaveCount(0)

for (const path of ['/', '/en']) {
  test(`${path} has no sideways scroll in any chapter`, async ({ page }) => {
    await open(page, path)
    const chapters = await page.locator('main [data-chapter]').all()
    expect(chapters.length).toBeGreaterThan(0)
    for (const [index, chapter] of chapters.entries()) {
      await chapter.evaluate((element) => element.scrollIntoView({ behavior: 'instant' }))
      await page.waitForTimeout(250)
      expect.soft(await readSidewaysScroll(page), `chapter ${index + 1}`).toBe(0)
    }
  })
}

for (const path of ['/esplora', '/en/explore']) {
  test(`${path} starts the map`, async ({ page }) => {
    await open(page, path)
    // "off" is the picture that stays when the map cannot start.
    await expect(page.locator('main[data-part="explore"]')).toHaveAttribute('data-state', 'on')
    await page.waitForTimeout(500)
    expect(await readSidewaysScroll(page)).toBe(0)
  })
}

test('the language and the theme change and stay', async ({ page }) => {
  const root = page.locator('html')
  await open(page, '/')

  await page.getByRole('button', { name: 'English', exact: true }).click()
  await page.waitForURL('**/en')
  await expect(root).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('link', { name: 'Skip' }).first()).toBeAttached()

  await page.getByRole('button', { name: 'Dark' }).click()
  await expect(root).toHaveAttribute('data-theme', 'dark')
  await page.reload()
  await expect(root).toHaveAttribute('data-theme', 'dark')
  await waitForReact(page)
  await page.getByRole('button', { name: 'Light' }).click()
  await expect(root).not.toHaveAttribute('data-theme', 'dark')

  await page.getByRole('button', { name: 'Italiano', exact: true }).click()
  await expect(root).toHaveAttribute('lang', 'it')
  await expect(page).toHaveURL('/')
})
