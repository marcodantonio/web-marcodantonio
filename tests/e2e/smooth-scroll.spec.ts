/** Exercise the built scroll module and the visible effects it drives. */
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
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
}

/** At the top an upward wheel tests who handles the gesture without moving the page. */
function handlesWheel(page: Page) {
  return page.evaluate(() => {
    const event = new WheelEvent('wheel', { deltaY: -1, bubbles: true, cancelable: true })

    return !document.body.dispatchEvent(event)
  })
}

test('reduced motion defers the scroll download and switching back restores wheel handling', async ({
  page,
  baseURL,
}) => {
  const downloads: string[] = []

  page.on('request', (request) => {
    const path = new URL(request.url()).pathname

    if (/\/scroll-engine\.[^/]+\.js$/.test(path)) {
      downloads.push(path)
    }
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, baseURL)
  // Let the idle scroll enhancement run independently of contact feedback.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        if ('requestIdleCallback' in window) {
          requestIdleCallback(() => resolve())
        } else {
          setTimeout(resolve, 1200)
        }
      })
  )
  expect(downloads).toHaveLength(0)
  expect(await handlesWheel(page)).toBe(false)

  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect.poll(() => handlesWheel(page)).toBe(true)
  expect(downloads).toHaveLength(1)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(() => handlesWheel(page)).toBe(false)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect.poll(() => handlesWheel(page)).toBe(true)
  expect(downloads).toHaveLength(1)
})

/** Start each timed gesture between frames, independent of how fast the machine renders the stage. */
async function pauseScroll(page: Page, baseURL: string | undefined) {
  await page.clock.install()
  await open(page, baseURL)
  await expect.poll(() => handlesWheel(page)).toBe(true)
  await page.clock.pauseAt(new Date(Date.now() + 60_000))
  await page.clock.fastForward(32)
}

test('a single wheel impulse moves the page over several frames', async ({ page, baseURL }) => {
  await pauseScroll(page, baseURL)
  await page.mouse.move(160, 240)
  await page.mouse.wheel(0, 400)
  const position = () => page.evaluate(() => window.scrollY)

  // The compositor may deliver the wheel after mouse.wheel has returned.
  await expect
    .poll(async () => {
      await page.clock.fastForward(80)

      return position()
    })
    .toBeGreaterThan(0)
  const first = await position()

  expect(first).toBeLessThan(400)
  await page.clock.fastForward(160)
  expect(await position()).toBeGreaterThan(first)
  await page.clock.fastForward(1100)
  expect(await position()).toBe(400)
})

test('an adjacent chapter glides for about two and a half seconds', async ({ page, baseURL }) => {
  await pauseScroll(page, baseURL)
  const menu = page.locator('[data-part="menu-open"]')

  if (await menu.isVisible()) {
    await menu.press('Enter')
  }

  const destination = await page.locator('#about').evaluate((node) => node.getBoundingClientRect().top)
  const progress = () => page.evaluate((distance) => window.scrollY / distance, destination)

  await page.locator('header a[href$="#about"]:visible').press('Enter')
  await expect(page).toHaveURL(/#about$/)
  await page.clock.fastForward(1200)
  const halfway = await progress()

  expect(halfway).toBeGreaterThan(0.25)
  expect(halfway).toBeLessThan(0.75)
  await page.clock.fastForward(1500)
  expect(await progress()).toBeCloseTo(1, 2)
})

test('the chapter title opens with the scroll, closes on return and stays open with reduced motion', async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL)
  await expect.poll(() => handlesWheel(page)).toBe(true)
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
