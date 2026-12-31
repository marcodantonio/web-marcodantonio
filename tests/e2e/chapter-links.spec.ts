/** Exercise native scrolling, the chapter links and the title that follows the scroll. */
import { expectAccessible } from './axe.ts'
import type { Page } from '@playwright/test'
import { expect, test } from './fixture'

/** Only the local preview may serve the page. */
async function open(page: Page, baseURL: string | undefined) {
  await page.context().route('**/*', (route) => {
    const url = new URL(route.request().url())

    return url.origin === baseURL && !url.pathname.startsWith('/api/') ? route.continue() : route.abort()
  })
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-site-ready', '')
  await page.evaluate(() => document.fonts.ready)
}

/** Record every position, so a jump is different from a glide. */
async function follow(page: Page, link: string) {
  await page.evaluate(() => {
    const seen = new Set<number>()
    addEventListener('scroll', () => seen.add(Math.round(scrollY)))
    Object.assign(window, { seen })
  })
  const menu = page.locator('[data-part="menu-open"]')

  if (await menu.isVisible()) {
    await menu.press('Enter')
  }

  await page.locator(`header a[href$="${link}"]:visible`).press('Enter')
  await expect(page).toHaveURL(new RegExp(link + '$'))
  await expect
    .poll(() => page.locator(link).evaluate((node) => Math.abs(Math.round(node.getBoundingClientRect().top))))
    .toBeLessThanOrEqual(1)

  return page.evaluate(() => (window as unknown as { seen: Set<number> }).seen.size)
}

test('the browser owns the wheel and an adjacent chapter glides', async ({ page, baseURL }) => {
  await open(page, baseURL)
  const prevented = await page.evaluate(
    () => !document.body.dispatchEvent(new WheelEvent('wheel', { deltaY: -1, bubbles: true, cancelable: true }))
  )

  expect(prevented).toBe(false)
  expect(await follow(page, '#about')).toBeGreaterThan(3)
})

test('a far chapter fades the text and moves at once', async ({ page, baseURL }) => {
  await open(page, baseURL)
  await page.evaluate(() => {
    new MutationObserver(() => (document.body.dataset.faded = 'true')).observe(document.documentElement, {
      attributeFilter: ['data-warp'],
    })
  })
  expect(await follow(page, '#contact')).toBeLessThanOrEqual(2)
  await expect(page.locator('body')).toHaveAttribute('data-faded', 'true')
  await expect(page.locator('html')).not.toHaveAttribute('data-warp')
})

test('reduced motion keeps the native jump', async ({ page, baseURL }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, baseURL)
  expect(await follow(page, '#about')).toBeLessThanOrEqual(2)
})

test('the chapter title opens with the scroll, closes on return and stays open with reduced motion', async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL)
  const title = page.locator('#about-title')
  const glyph = title.locator('[data-part="glyph"]').first()
  const opened = await title.evaluate((node) => getComputedStyle(node).fontVariationSettings)

  await expect(glyph).not.toHaveCSS('font-variation-settings', opened)
  const closed = await glyph.evaluate((node) => getComputedStyle(node).fontVariationSettings)

  await title.evaluate((node) => node.scrollIntoView({ behavior: 'instant', block: 'start' }))
  await expect(glyph).toHaveCSS('font-variation-settings', opened)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await expect(glyph).toHaveCSS('font-variation-settings', closed)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(glyph).toHaveCSS('font-variation-settings', opened)
  await page.waitForFunction(() => !document.getAnimations().some((animation) => animation instanceof CSSTransition))
  await expectAccessible(page, { targetSize: true })
})

test('the detector frames the control under the pointer and leaves with it', async ({ page, baseURL }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 700, 'The phone header has no chapter links.')
  await open(page, baseURL)
  const link = page.locator('header nav:not([popover]) a').first()
  const frame = page.locator('[data-scene] > [data-part="detector"]')

  await link.hover()
  const target = (await link.boundingBox())!
  await expect
    .poll(async () => {
      const box = (await frame.boundingBox())!

      return [box.x - target.x, box.y - target.y, box.width - target.width, box.height - target.height].map(Math.round)
    })
    .toEqual([-7, -7, 14, 14])
  await expect(frame).toHaveCSS('opacity', '1')
  await page.mouse.move(2, 500)
  await expect(frame).toHaveCSS('opacity', '0')
})
