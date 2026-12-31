/** Verify the resting state before handlers start and between native animations. */
import { expectAccessible } from './axe.ts'
import type { Locator, Page } from '@playwright/test'
import { getTranslations } from '../../src/i18n'
import { expect, test } from './fixture'

/** Measure the visible fill, independently of how the score is drawn. */
function scores(taste: Locator) {
  return taste.locator('ol li').evaluateAll((rows) =>
    rows.map((row) => {
      const bar = row.firstElementChild!.getBoundingClientRect()

      return Math.round((100 * bar.width) / row.getBoundingClientRect().width)
    })
  )
}

/** Freeze Chrome's document timeline before input so a slow round trip cannot miss the animation. */
async function sampleMotion(page: Page, sample: () => Promise<void>) {
  const session = await page.context().newCDPSession(page)

  try {
    const rate = await session.send('Animation.getPlaybackRate')
    await session.send('Animation.setPlaybackRate', { playbackRate: 0 })

    try {
      await sample()
    } finally {
      await session.send('Animation.setPlaybackRate', rate)
    }
  } finally {
    await session.detach()
  }
}

/** Hold the next animation at a known point, even on a slow rendering machine. */
async function pause(target: Locator, property: string, time = 0) {
  await expect
    .poll(
      () =>
        target.evaluate(
          (element, args) => {
            const active = element
              .getAnimations()
              .find(
                ({ effect }) =>
                  effect instanceof KeyframeEffect && effect.getKeyframes().some((frame) => args.property in frame)
              )

            if (!active) {
              return false
            }

            active.pause()
            active.currentTime = args.time

            return true
          },
          { property, time }
        ),
      { intervals: [20, 40, 60] }
    )
    .toBe(true)
}

/** Only the local preview is allowed to serve requests. */
async function open(page: Page, baseURL: string | undefined) {
  await page.context().route('**/*', (route) => {
    const url = new URL(route.request().url())

    return url.origin === baseURL && !url.pathname.startsWith('/api/') ? route.continue() : route.abort()
  })
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-site-ready', '')
  await page.evaluate(() => document.fonts.ready)
}

/** Count only animations that can still change the tested elements. */
function activeAnimations(target: Locator) {
  return target.evaluateAll((elements) => elements.flatMap((element) => element.getAnimations()).length)
}

test.describe('before hydration', () => {
  test.use({ javaScriptEnabled: false })

  test('the language, theme and five initial scores need no script or inline styles', async ({ page }) => {
    await page.goto('/en')
    const projects = page.locator('#projects [data-part="project"]')
    await expect(projects.locator('h3')).toHaveText(getTranslations('en').projects.items.map(({ title }) => title))
    await expect(projects.nth(3).locator('[data-part="taste"]')).toHaveAttribute('inert')
    await expect(page.locator('#projects [aria-current="step"]')).toHaveText(
      getTranslations('en').projects.items[0]!.short
    )
    await expect(page.locator('style').filter({ hasText: 'data-leaving' })).toHaveCount(0)
    await expect(page.locator('header [aria-pressed="true"] i')).toHaveCount(2)
    await expect(page.locator('header [lang="en"] i')).toBeVisible()
    const taste = page.locator('[data-part="taste"]')
    await expect(taste.locator('ol li')).toHaveCount(5)
    expect(await taste.locator('[style], [class]').count()).toBe(0)
    await expect(page.getByRole('log', { includeHidden: true })).toBeEmpty()

    if (await taste.locator('ol').isVisible()) {
      expect(await scores(taste)).toEqual([100, 60, 20, 0, 0])
    }
  })
})

test('switches move from their current position and respect changes to reduced motion', async ({ page, baseURL }) => {
  await open(page, baseURL)
  const header = page.getByRole('banner')
  const theme = header.locator('fieldset').last()
  const marker = theme.locator('i')
  const x = () => marker.evaluate((node) => node.getBoundingClientRect().x)
  const start = await x()
  await sampleMotion(page, async () => {
    await theme.getByRole('button', { name: getTranslations('it').controls.themes.dark }).press('Enter')
    await pause(marker, 'transform', 60)
  })
  const moving = await x()
  expect(moving).toBeGreaterThan(start)
  await sampleMotion(page, async () => {
    await theme.getByRole('button', { name: getTranslations('it').controls.themes.system }).press('Enter')
    await pause(marker, 'transform')
  })
  expect(await x()).toBeCloseTo(moving, 0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(() => activeAnimations(marker)).toBe(0)
  expect(await x()).toBe(start)
  await header.getByRole('button', { name: 'EN, English' }).press('Enter')
  const language = header.locator('button[lang][aria-pressed="true"] i')
  await expect(header.locator('button[lang="en"] i')).toHaveCount(1)
  expect(await activeAnimations(language)).toBe(0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await sampleMotion(page, async () => {
    await header.getByRole('button', { name: 'IT, Italiano' }).press('Enter')
    await pause(language, 'transform')
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(() => activeAnimations(language)).toBe(0)
  await expect(header.locator('fieldset i')).toHaveCount(2)
  await expect(header.locator('i[style], i[class]')).toHaveCount(0)
})

test('reduced motion keeps the language switch still from the first frame', async ({ page, baseURL }) => {
  await open(page, baseURL)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const english = page.getByRole('banner').getByRole('button', { name: 'EN, English' })
  // The catalog loads asynchronously. Observe the commit before the first paint.
  const state = await english.evaluate((button: HTMLButtonElement) => {
    const animations = () => button.getAnimations({ subtree: true }).length

    return new Promise((resolve) => {
      const observer = new MutationObserver(() => {
        observer.disconnect()
        resolve({ selected: button.ariaPressed, animations: initial + animations() })
      })
      observer.observe(button, { attributeFilter: ['aria-pressed'] })
      button.click()
      const initial = animations()
    })
  })
  expect(state).toEqual({ selected: 'true', animations: 0 })
})

test('the chapter underline travels between links of different widths', async ({ page, baseURL }) => {
  await open(page, baseURL)
  const nav = page.locator('header nav:not([popover])')
  const mark = nav.locator('i')
  const visit = async (id: string) => {
    await page.locator('#' + id).evaluate((element) => element.scrollIntoView({ behavior: 'instant', block: 'center' }))
    await expect(nav.locator('a[aria-current]')).toHaveAttribute('href', '/it#' + id)
  }

  await visit('skills')
  const from = await mark.boundingBox()
  await visit('ask')

  if (from) {
    await pause(mark, 'transform')
    const first = await mark.boundingBox()
    expect(first?.x).toBeCloseTo(from.x, 0)
    expect(first?.width).toBeCloseTo(from.width, 0)
    await mark.evaluate((node) => node.getAnimations()[0]?.play())
    await expect.poll(() => activeAnimations(mark)).toBe(0)
    const to = await nav.locator('a[aria-current]').boundingBox()
    expect((await mark.boundingBox())?.width).toBeCloseTo(to!.width, 0)
  } else {
    await expect(nav).toBeHidden()
    expect(await activeAnimations(mark)).toBe(0)
  }
})

test('ranking animates from the old order and the latest scores survive rapid changes', async ({ page, baseURL }) => {
  await open(page, baseURL)
  await page.locator('[data-part="stops"] button').nth(3).press('Enter')
  const taste = page.locator('[data-part="taste"]')
  await expect(taste).not.toHaveAttribute('inert')
  await expect(page.locator('#projects [aria-current="step"]')).toHaveText(
    getTranslations('it').projects.items[3]!.short
  )
  await expect(page.locator('#projects [data-state="active"] h3')).toHaveText(
    getTranslations('it').projects.items[3]!.title
  )
  const rows = taste.locator('ol li')
  const tags = taste.locator('button')
  const sport = tags.nth(3)
  const hike = rows.filter({ hasText: getTranslations('it').taste.items[3]! })
  const offset = () =>
    hike.evaluate((item) => item.getBoundingClientRect().y - item.parentElement!.getBoundingClientRect().y)
  const before = await offset()
  await sampleMotion(page, async () => {
    await sport.press('Enter')
    await expect(rows.nth(1)).toHaveText(getTranslations('it').taste.items[3]!)

    if (await taste.locator('ol').isVisible()) {
      await Promise.all([pause(hike, 'transform'), pause(hike.locator(':scope > :first-child'), 'transform', 100)])
      expect(await offset()).toBeCloseTo(before, 0)
      const score = (await scores(taste))[1]!
      expect(score).toBeGreaterThan(0)
      expect(score).toBeLessThan(50)
    }
  })

  await sport.press('Enter')
  await sport.press('Enter')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(() => activeAnimations(taste.locator('ol *'))).toBe(0)
  const items = getTranslations('it').taste.items
  await expect(rows).toHaveText([items[0]!, items[3]!, items[4]!, items[1]!, items[2]!])

  await expect(taste.locator('ol')).toBeVisible()
  expect(await scores(taste)).toEqual([50, 50, 30, 10, 0])

  await page.locator('header button[lang="en"]').first().press('Enter')
  const translated = getTranslations('en').taste.items
  await expect(rows).toHaveText([translated[0]!, translated[3]!, translated[4]!, translated[1]!, translated[2]!])
  await expect(sport).toHaveAttribute('aria-pressed', 'true')
  await expect(taste.locator('[style], [class]')).toHaveCount(0)
})

/** Hold the local challenge until the test has inspected the loading indicator. */
async function holdChallenge(page: Page) {
  const script = Promise.withResolvers<void>()
  await page.route('https://challenges.cloudflare.com/**', async (route) => {
    await script.promise
    await route.fulfill({ contentType: 'application/javascript', body: '' })
  })

  return script.resolve
}

test('chat messages rise and the waiting dots fade out before removal', async ({ page, baseURL }) => {
  const release = await holdChallenge(page)
  await open(page, baseURL)
  const log = page.getByRole('log')
  const waiting = log.locator('[data-waiting]')
  const visitor = log.locator('[data-from="visitor"]')

  try {
    await sampleMotion(page, async () => {
      await page.locator('#ask [data-part="prompts"] button').first().press('Enter')
      await pause(visitor, 'transform')
    })
    await expect(visitor).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 24)')
    await expect(waiting.locator('i')).toHaveCount(3)
    await expect(waiting).toHaveCSS('opacity', '1')
    await sampleMotion(page, async () => {
      await page.locator('#cf-turnstile-script').dispatchEvent('error')
      await pause(waiting, 'opacity', 150)
    })
  } finally {
    release()
  }

  await expect(log).toContainText(getTranslations('it').errors.security)
  const opacity = await waiting.evaluate((node) => Number(getComputedStyle(node).opacity))
  expect(opacity).toBeGreaterThan(0)
  expect(opacity).toBeLessThan(1)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(waiting).toHaveCount(0)
  await expect(visitor).toHaveCSS('transform', 'none')
  await expect(log.locator('p')).toHaveCount(2)
  await expect(log.locator('[style], [class]')).toHaveCount(0)
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  // The text inherits the new color after the transition on the root has finished.
  await page.waitForFunction(() => !document.getAnimations().some((animation) => animation instanceof CSSTransition))
  await expectAccessible(page, { targetSize: true })
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'no-preference' })
  expect(await activeAnimations(log.locator('p'))).toBe(0)
})

test('a new question interrupts the exit without losing its own indicator', async ({ page, baseURL }) => {
  const release = await holdChallenge(page)
  await open(page, baseURL)
  const log = page.getByRole('log')
  const dots = log.locator('[data-waiting]')
  const question = page.getByRole('textbox', { name: getTranslations('it').ask.placeholder })
  const script = page.locator('#cf-turnstile-script')

  try {
    await question.fill('One')
    await question.press('Enter')
    await question.fill('Two')
    await expect(dots).toHaveCSS('opacity', '1')
    await sampleMotion(page, async () => {
      await script.dispatchEvent('error')
      await expect(log).toContainText(getTranslations('it').errors.security)
      await pause(dots, 'opacity', 150)
    })
    await question.press('Enter')
    await expect(log.locator('[data-from="visitor"]')).toHaveText(['One', 'Two'])
    await expect(dots).toHaveCount(1)
    await expect(dots).toHaveCSS('opacity', '1')
    await script.dispatchEvent('error')
    await expect(dots).toHaveCount(0)
    await expect(log.locator('p')).toHaveText([
      'One',
      getTranslations('it').errors.security,
      'Two',
      getTranslations('it').errors.security,
    ])
    await expect.poll(() => activeAnimations(log.locator('p'))).toBe(0)
  } finally {
    release()
  }
})

test('interrupting the dive releases the page', async ({ page, baseURL }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page, baseURL)
  const overlay = page.locator('[data-part="descent"]')
  await page.locator('[data-part="drop"]').press('Enter')
  await expect(overlay).toHaveAttribute('data-act', 'down')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(overlay).toHaveAttribute('data-act', 'off')
  await expect(page.locator('html')).not.toHaveAttribute('data-pull')
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--lift-page'))).toBe('')
})

test('Tab reaches the listed demo before its scene is selected', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, baseURL)
  const taste = page.locator('[data-part="taste"]')
  await expect(taste).not.toHaveAttribute('inert')
  await expect(taste.locator('ol')).toBeVisible()

  for (let step = 0; step < 100 && !(await taste.locator('button:focus').count()); step++) {
    await page.keyboard.press('Tab')
  }

  await expect(taste.locator('button').first()).toBeFocused()
  await page.keyboard.press('Space')
  await expect(taste.locator('button').first()).toHaveAttribute('aria-pressed', 'false')
  await expect(taste.locator('ol li')).toHaveText(getTranslations('it').taste.items)
  await expectAccessible(page, { include: ['[data-part="taste"]'] })
})
