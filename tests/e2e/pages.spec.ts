import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { CROWD_PATH, readStep } from '../../src/features/explore/lib/steps'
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
    const frames: unknown[] = []
    page.on('websocket', (socket) => {
      if (new URL(socket.url()).pathname === CROWD_PATH) {
        socket.on('framesent', ({ payload }) => frames.push(payload))
      }
    })
    await open(page, path)
    // "off" is the picture that stays when the map cannot start.
    await expect(page.locator('main[data-part="explore"]')).toHaveAttribute('data-state', 'on')
    await expect.poll(() => readStep(frames[0])).not.toBeNull()
    expect(await readSidewaysScroll(page)).toBe(0)
  })
}

test('the language and the theme change and stay', async ({ page }) => {
  const root = page.locator('html')
  await open(page, '/')

  await expect(page.getByRole('link', { name: "MD, Marco D'Antonio, home", exact: true })).toHaveText('MD')
  await page.getByRole('button', { name: 'EN, English', exact: true }).click()
  await page.waitForURL('**/en')
  await expect(root).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('link', { name: 'Skip' }).first()).toBeAttached()

  await page.getByRole('button', { name: 'Dark' }).click()
  await expect(root).toHaveAttribute('data-theme', 'dark')
  await page.reload()
  await expect(root).toHaveAttribute('data-theme', 'dark')
  await waitForReact(page)
  await expect(root).toHaveAttribute('data-stage', 'on')
  // Hydration changes the active timeline entries. Measure contrast once the fades end.
  await page.evaluate(async () => {
    await document.fonts.ready
    const transitions = document.getAnimations().filter((animation) => animation instanceof CSSTransition)
    await Promise.all(transitions.map((transition) => transition.finished))
  })

  const results = await new AxeBuilder({ page }).options({ rules: { 'target-size': { enabled: true } } }).analyze()
  expect(results.violations).toEqual([])

  await page.getByRole('button', { name: 'Light' }).click()
  await expect(root).not.toHaveAttribute('data-theme', 'dark')

  await page.getByRole('button', { name: 'IT, Italiano', exact: true }).click()
  await expect(root).toHaveAttribute('lang', 'it')
  await expect(page).toHaveURL('/')
})
