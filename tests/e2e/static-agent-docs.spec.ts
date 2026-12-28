import { expect, test } from './fixture'

test('the API catalog is an English-only Astro document', async ({ page }) => {
  await page.goto('/docs/api')
  const main = page.locator('body > main#content')
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('API for AI agents')
  await expect(main.locator('dl')).toHaveCount(3)
  await expect(main.getByRole('link', { name: 'GET /cv/en' })).toHaveAttribute('href', '/cv/en')
  await expect(main.getByText('POST /api/personai', { exact: true })).toBeVisible()
  await expect(main.locator('a[href="/api/personai"]')).toHaveCount(0)
  await expect(main.locator('a[href="/.well-known/api-catalog"]')).toBeVisible()
  await expect(page.locator('astro-island, header [lang]')).toHaveCount(0)
  await expect(page.locator('main [data-astro-prefetch], [data-part="skip"][data-astro-prefetch]')).toHaveCount(0)
  await expect(page.locator('footer a')).toHaveAttribute('data-astro-prefetch', 'tap')
  await expect(page.locator('header [data-part="mark"]')).toHaveAttribute('data-astro-prefetch', 'tap')
  await page.locator('header [data-part="mark"]').click()
  await expect(page).toHaveURL(/\/en\/?(?:#home)?$/)
  await expect(main).toHaveCount(0)
})
