import { expect, test } from './fixture'
test.use({ javaScriptEnabled: false })
test('Astro renders native decorative icons before script execution', async ({ page }) => {
  await page.goto('/')
  const icons = page.locator('svg[viewBox="0 0 24 24"]')
  expect(await icons.count()).toBeGreaterThan(5)

  for (const svg of await icons.all()) {
    await expect(svg).toHaveAttribute('stroke', 'currentColor')
    await expect(svg).toHaveJSProperty('tabIndex', -1)
    await expect(svg).toHaveAttribute('aria-hidden', 'true')
    await expect(svg.locator('path, circle, rect, line').first()).toBeAttached()
  }
})

test('theme symbols retain the header dimensions and line weight', async ({ page }) => {
  await page.goto('/')
  const glyphs = page.locator('header [data-theme-icon]')
  await expect(glyphs).toHaveCount(3)

  for (const glyph of await glyphs.all()) {
    await expect(glyph).toHaveCSS('width', '16px')
    await expect(glyph).toHaveCSS('height', '16px')
    await expect(glyph).toHaveCSS('stroke-width', '2px')
  }
})
