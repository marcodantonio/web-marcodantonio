import { localBrowser } from '../../config/playwright-base.ts'
import { site } from '../../config/playwright-site.ts'
import { expectAccessible } from './axe.ts'
import { expect, readSidewaysScroll, servePublicDocument, test } from './browser-fixtures.ts'

const { baseURL } = localBrowser()
test.use({ baseURL, contextOptions: { reducedMotion: 'reduce' } })

test('the public page fits the active profile and passes Axe', async ({ page, viewport }) => {
  const { path, assets } = site.responsive

  if (assets) {
    await servePublicDocument(page, baseURL, assets, path)
  }

  const response = await page.goto(path)
  expect(response?.status()).toBe(200)
  await expect(page.getByRole('main')).toBeVisible()
  expect(await page.evaluate(() => window.innerWidth)).toBe(viewport?.width)
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  expect(await readSidewaysScroll(page)).toBe(0)
  await expectAccessible(page, { targetSize: true })
})

test('the visits mock records local requests without sending analytics', async ({ page, visitMethods }) => {
  await page.route('/', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Visits</title><main><h1>Visits</h1></main></html>',
    })
  )
  await page.goto('/')
  expect(await page.evaluate(async () => (await fetch('/api/visits', { method: 'POST' })).status)).toBe(204)
  expect(visitMethods).toEqual(['POST'])

  const width = test.info().project.name === 'phone' ? 320 : 1360
  await page.setViewportSize({ width, height: 850 })
  expect(await readSidewaysScroll(page)).toBe(0)
  await expectAccessible(page)
})

test(
  'static DOM parses markup without running scripts or loading resources',
  { tag: '@desktop-only' },
  async ({ staticPage }) => {
    const resource = `${baseURL}/fixture.png`
    const [failed] = await Promise.all([
      staticPage.waitForEvent('requestfailed', (request) => request.url() === resource),
      staticPage.setContent(
        `<!doctype html><main><h1>A &amp; B</h1><img alt="" src="${resource}"></main>
       <script>document.querySelector('h1').remove()</script>`
      ),
    ])
    expect(failed.failure()?.errorText).toContain('ERR_BLOCKED_BY_CLIENT')
    await expect(staticPage.getByRole('heading', { name: 'A & B' })).toHaveCount(1)
  }
)
