import { expectAccessible } from './axe.ts'
import type { Page } from '@playwright/test'
import { getTranslations } from '../../src/i18n'
import { homePath } from '../../src/lib/locale'
import { expect, test } from './fixture'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(async ({ baseURL, context }) => {
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())

    return url.origin === baseURL && !url.pathname.startsWith('/api/') ? route.continue() : route.abort()
  })
})

/** Wait for the stage to settle before looking at which renderer it chose. */
async function open(page: Page, path = '/') {
  await page.goto(path)
  await expect(page.locator('html')).toHaveAttribute('data-stage', /^(on|off)$/)
}

for (const lang of ['it', 'en'] as const) {
  test(`${lang} loads only the Anybody subset for the greeting`, async ({ page }) => {
    const fonts: string[] = []

    page.on('request', (request) => {
      const { pathname } = new URL(request.url())

      if (pathname.endsWith('.woff2')) {
        fonts.push(pathname)
      }
    })
    await open(page, homePath(lang))
    await expect(page.locator('html')).toHaveAttribute('data-stage', 'on')
    const preload = page.locator('link[rel="preload"][data-font="--site-display"]')
    const source = await preload.evaluate((element: HTMLLinkElement) => new URL(element.href).pathname)
    expect(fonts.filter((path) => path === source)).toHaveLength(1)
    const ready = await page.evaluate(async (word) => {
      const family = getComputedStyle(document.documentElement).getPropertyValue('--site-display').trim()
      const font = '900 100px ' + family
      const matches = await document.fonts.load(font, word)

      return family.includes('Anybody') && matches.length === 1 && document.fonts.check(font, word)
    }, getTranslations(lang).stage.word)

    expect(ready).toBe(true)
  })
}

test('a failed font load leaves WebGL running with the fallback font', async ({ page }) => {
  await page.addInitScript(() => {
    document.fonts.load = () => Promise.reject(new DOMException('Font unavailable', 'NetworkError'))
  })
  await open(page)
  expect(await page.locator('html').getAttribute('data-stage')).toBe('on')
  const stage = page.locator('canvas[data-part="stage"]')

  expect(await stage.evaluate((canvas: HTMLCanvasElement) => Boolean(canvas.getContext('webgl2')))).toBe(true)
})

test('WebGL starts downloading alongside the stage engine', async ({ page }) => {
  const release = Promise.withResolvers<void>()

  await page.route('**/_astro/engine.*.js', async (route) => {
    await release.promise
    await route.fallback()
  })

  try {
    await Promise.all([
      page.waitForRequest('**/_astro/engine.*.js', { timeout: 5000 }),
      page.waitForRequest('**/_astro/device.*.js', { timeout: 5000 }),
      page.goto('/', { waitUntil: 'domcontentloaded' }),
    ])
  } finally {
    release.resolve()
  }

  await expect(page.locator('html')).toHaveAttribute('data-stage', 'on')
})

/** A blank canvas or the static portrait cannot satisfy the 2D fallback contract. */
async function expectSketch(page: Page) {
  await expect(page.locator('html')).toHaveAttribute('data-stage', 'on')
  const stage = page.locator('canvas[data-part="stage"]')

  await expect
    .poll(() =>
      stage.evaluate((canvas: HTMLCanvasElement) => {
        const pixels = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data

        return pixels?.some((value, i) => i % 4 === 3 && value > 0) ?? false
      })
    )
    .toBe(true)
}

test('a browser without WebGL draws the sketch without downloading the renderer', async ({ page }) => {
  await page.addInitScript(() => {
    const canvas = HTMLCanvasElement.prototype

    canvas.getContext = new Proxy(canvas.getContext, {
      apply(target, element, args) {
        return args[0] === 'webgl2' ? null : Reflect.apply(target, element, args)
      },
    })
  })
  const requests: string[] = []

  page.on('request', (request) => {
    if (/\/_astro\/(three\.module|scenery)\./.test(request.url())) {
      requests.push(request.url())
    }
  })
  await open(page)
  await expectSketch(page)
  expect(requests).toEqual([])
})

for (const chunk of ['device', 'scenery']) {
  test(`an unavailable ${chunk} module falls back to the working sketch`, async ({ page }) => {
    let requested = false

    await page.route(`**/_astro/${chunk}.*.js`, (route) => {
      requested = true

      return route.fulfill({ contentType: 'text/javascript', body: 'throw new Error("Renderer unavailable")' })
    })
    await open(page, '/en')
    expect(requested).toBe(true)
    await expectSketch(page)
    await expectAccessible(page, { targetSize: true })
  })
}

test('the portrait remains visible when neither renderer can load the shared Three core', async ({ page }) => {
  await page.route('**/_astro/three-core.*.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: 'export {}' })
  )
  await open(page)
  await expect(page.locator('html')).toHaveAttribute('data-stage', 'off')
  const portrait = page.locator('[data-part="portrait"]')
  await portrait.scrollIntoViewIfNeeded()
  await expect(portrait).toHaveCSS('opacity', '1')
  await expect.poll(() => portrait.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
})
