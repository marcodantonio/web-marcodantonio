/** The portfolio must keep its responsive fallbacks across a change of scene. */
import type { Locator, Page } from '@playwright/test'
import { TRACKS } from '../../src/features/stage/lib/timeline'
import { dictionary } from '../../src/i18n'
import { explorePath, homePath } from '../../src/lib/locale'
import { expectAccessible } from './axe.ts'
import { expect, test } from './fixture'

test.use({ reducedMotion: 'no-preference' })

/** Require several locally compiled variants and a decodable browser selection. */
async function expectPicture(image: Locator, alt: string) {
  await expect(image).toHaveAttribute('alt', alt)
  await expect(image).toHaveAttribute('decoding', 'async')
  await expect(image).toHaveAttribute('sizes', /vw/)
  await expect(image).toHaveAttribute('srcset', /\/_astro\/[^,]+\.webp \d+w,\s*\/_astro\/[^,]+\.webp \d+w/)
  await image.scrollIntoViewIfNeeded()
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
}

/** Static fragments must survive hydration and the return from a different scene. */
async function expectHomeContent(page: Page, lang: 'it' | 'en') {
  const copy = dictionary[lang]
  const lines = page.locator('#home h1 astro-slot [data-part="line"]')
  await expect(lines).toHaveText(['Marco', 'D\u2019Antonio'])
  await expect(lines.locator('[data-part="glyph"]')).toHaveCount(14)
  const actions = page.locator('#home astro-slot [data-part="hero-foot"]')
  await expect(actions.locator('p')).toHaveText(copy.hero.roles.join(', ') + '.')
  await expect(actions.locator('a[href="#contact"]')).toHaveText(copy.hero.ctaWork)
  await expect(actions.locator('a[download]')).toHaveAttribute('href', '/cv/' + lang)
  const moments = page.locator('#experience astro-slot [data-part="moment"]')
  await expect(moments.locator('h3')).toHaveText(TRACKS.map(({ id }) => copy.path.items[id].title))
  await expect(moments.locator('[data-part="detail"]')).toHaveText(TRACKS.map(({ id }) => copy.path.items[id].text))
  const bio = page.locator('#about [data-part="copy"] astro-slot p')
  await expect(bio).toHaveCount(copy.about.bio.length)
  await expect(bio.nth(1)).toHaveText(copy.about.bio[1]!)
  const groups = page.locator('#skills astro-slot [data-group]')
  await expect(groups.locator('h3')).toHaveText(Object.values(copy.skills.categories))
  const ids = await groups
    .locator('[data-skill]')
    .evaluateAll((nodes) => nodes.map((node) => Number(node.getAttribute('data-skill'))))
  expect(ids.length).toBeGreaterThan(0)
  expect(ids).toEqual(ids.map((_, index) => index))
}

test.describe('prerendered portrait', () => {
  test.use({ javaScriptEnabled: false })

  for (const lang of ['it', 'en'] as const) {
    test(`${lang} includes the portrait without hydration`, async ({ page }) => {
      await page.goto(homePath(lang))
      await expectHomeContent(page, lang)
      const portrait = page.locator('#about img[data-part="portrait"]')
      await expect(portrait).toHaveAttribute('loading', 'lazy')
      await expect(portrait).toHaveAttribute('sizes', /^auto, /)
      await expectPicture(portrait, "Marco D'Antonio")
    })
  }
})

test('the fallback map follows the language and the same island can return to the portrait', async ({ page }) => {
  await page.route('**/_astro/three-core.*.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: 'export {}' })
  )
  await page.goto(explorePath('it'))
  const island = await page.locator('astro-island').elementHandle()
  const map = page.locator('main[data-state="off"] > img')
  await expectPicture(map, dictionary.it.explore.picture)
  await expect(map).toHaveAttribute('src', '/explore/map.webp')
  await expect(map).toHaveAttribute('srcset', /, \/explore\/map\.webp \d+w$/)
  await expect(page.locator('[data-part="descent"]')).toHaveAttribute('data-act', 'off')
  await page.locator('header button[lang="en"]').press('Enter')
  await expect(map).toHaveAttribute('alt', dictionary.en.explore.picture)
  await page.locator('header [data-part="mark"]').click()
  await expectPicture(page.locator('#about img[data-part="portrait"]'), "Marco D'Antonio")
  await expectHomeContent(page, 'en')
  await page.locator('header button[lang="it"]').press('Enter')
  await expectHomeContent(page, 'it')
  expect(await island.evaluate((element) => element.isConnected)).toBe(true)
})

test('the timeline retains its selected tracks across a language change', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(homePath('it'))
  const active = page.locator('#experience astro-slot [data-state="active"]')
  await expect
    .poll(async () => {
      await page.evaluate(() => {
        window.dispatchEvent(new CustomEvent('stage:time', { detail: { when: 2025.1, hold: 'anchor' } }))
      })

      return active.count()
    })
    .toBe(3)
  await expect(active.first()).toHaveAttribute('data-brief', '')
  await page.locator('header button[lang="en"]').press('Enter')
  const { bsc, thesis, netsons } = dictionary.en.path.items
  await expect(active.locator('h3')).toHaveText([bsc.title, thesis.title, netsons.title])
  await expect(active.first()).toHaveAttribute('data-brief', '')
  // Axe reads the blended text color while newly active moments fade in.
  await expect
    .poll(() => active.evaluateAll((items) => items.map((item) => getComputedStyle(item).opacity)))
    .toEqual(['1', '1', '1'])
  await expectAccessible(page, { include: ['#home', '#experience'] })
})
